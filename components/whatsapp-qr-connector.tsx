'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import QRCodeSVG from 'react-qr-code';
import {
  Activity, AlertTriangle, CalendarDays, Check, CheckCircle2, Clock, Link2, Loader2, QrCode, Radio,
  ScanLine, Settings, Smartphone,
} from 'lucide-react';
import {
  getWhatsAppConnectionRecord,
  getWhatsAppStreamAuth,
  startWhatsAppConnection,
  type WhatsAppConnectionRecord,
} from '@/app/whatsapp-auth-actions';
import { cn } from '@/lib/utils';

// The Connect page: one live view of the WhatsApp link, from "waiting for a scan" through "linking your phone" to
// "connected". Live state comes from the server's event stream (/v1/qr/stream); the saved record (number, last
// connected, first linked) is re-read whenever the state changes.

type LiveStatus =
  | 'initializing' | 'loading' | 'waiting' | 'qr' | 'authenticated' | 'ready'
  | 'disconnected' | 'restarting' | 'auth_failure' | 'error';

type Stage = 0 | 1 | 2; // 0 scan, 1 linking, 2 connected

function stageOf(status: LiveStatus): Stage {
  if (status === 'ready') return 2;
  if (status === 'authenticated' || status === 'loading') return 1;
  return 0;
}

const isProblem = (s: LiveStatus) => s === 'disconnected' || s === 'auth_failure' || s === 'error';

const LABEL: Record<LiveStatus, string> = {
  initializing: 'Starting',
  restarting: 'Restarting',
  waiting: 'Waiting for scan',
  qr: 'Waiting for scan',
  authenticated: 'Linking your phone',
  loading: 'Linking your phone',
  ready: 'Connected',
  disconnected: 'Disconnected',
  auth_failure: 'Link failed',
  error: 'Error',
};

function formatPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  return digits ? `+${digits}` : raw;
}

function relative(iso: string | null | undefined, now: number): string | null {
  if (!iso) return null;
  const diff = Math.round((now - new Date(iso).getTime()) / 1000);
  if (diff < 45) return 'just now';
  const units: [number, string][] = [[60, 'minute'], [3600, 'hour'], [86400, 'day'], [2592000, 'month']];
  let value = diff / 60, unit = 'minute';
  for (let i = units.length - 1; i >= 0; i--) {
    if (diff >= units[i][0]) { value = diff / units[i][0]; unit = units[i][1]; break; }
  }
  const n = Math.max(1, Math.floor(value));
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
}

const absolute = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString() : undefined);

const STEPS = [
  { label: 'Scan the QR code', hint: 'Open WhatsApp on your phone', icon: QrCode },
  { label: 'Linking your phone', hint: 'WhatsApp pairs and syncs', icon: Smartphone },
  { label: 'Connected', hint: 'Ready to send and receive', icon: CheckCircle2 },
];

const HOW_TO = [
  { icon: Smartphone, text: 'Open WhatsApp on your phone' },
  { icon: Settings, text: 'Go to Settings → Linked devices' },
  { icon: Link2, text: 'Tap “Link a device”' },
  { icon: ScanLine, text: 'Point your phone at this code' },
];

type ConnectorProps = {
  initialRecord?: WhatsAppConnectionRecord | null;
  /** "page": the Connect page (header, QR and status). "embedded": only the QR panel, for the first-run welcome flow. */
  variant?: 'page' | 'embedded';
  /** Called once each time the number becomes connected, with the linked number when WhatsApp has reported it. */
  onConnected?: (phone: string | null) => void;
};

export function WhatsAppQRConnector({ initialRecord = null, variant = 'page', onConnected }: ConnectorProps) {
  const [status, setStatus] = useState<LiveStatus>(initialRecord?.status === 'ready' ? 'ready' : 'initializing');
  const [detail, setDetail] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [streamUp, setStreamUp] = useState(false);
  const [record, setRecord] = useState<WhatsAppConnectionRecord | null>(initialRecord);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const sourceRef = useRef<EventSource | null>(null);
  const gotLive = useRef(false);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // false once the component unmounts: connect() awaits server actions, and a stream it opens after that must close
  const alive = useRef(true);

  const refreshRecord = useCallback(async () => {
    try {
      const r = await getWhatsAppConnectionRecord();
      setRecord(r);
      setUpdatedAt(Date.now());
      // Until the live stream speaks, start from the last saved state so a connected number does not flash "Starting".
      if (!gotLive.current && r?.status === 'ready') setStatus('ready');
    } catch { /* keep the last one */ }
  }, []);

  const connect = useCallback(async () => {
    sourceRef.current?.close();
    const auth = await getWhatsAppStreamAuth().catch(() => null);
    if (!alive.current) return;
    if (!auth) {
      setStatus('error');
      setDetail('Could not reach the WhatsApp service. Trying again…');
      // the server may still be starting: try again on its own
      // eslint-disable-next-line react-hooks/immutability -- connect retries itself later, after it has been declared
      retryRef.current = setTimeout(() => void connect(), 5000);
      return;
    }
    await startWhatsAppConnection().catch(() => undefined);
    if (!alive.current) return;

    const source = new EventSource(`/v1/qr/stream?ticket=${encodeURIComponent(auth.ticket)}`);
    sourceRef.current = source;
    source.onopen = () => setStreamUp(true);
    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as { type: LiveStatus; message?: string; qr?: string; code?: string; progress?: number };
        gotLive.current = true;
        setStatus(data.type);
        setDetail(data.message ?? '');
        setUpdatedAt(Date.now());
        // The server sends the QR, then a "waiting" status without it: keep the code until a new one arrives or the
        // state moves on.
        const code = data.qr ?? data.code;
        if (data.type === 'qr' || data.type === 'waiting') {
          if (code) setQr(code);
        } else {
          setQr(null);
        }
        if (typeof data.progress === 'number') setProgress(data.progress);
      } catch {
        /* ignore a malformed event */
      }
    };
    source.onerror = () => {
      setStreamUp(false);
      source.close();
      if (!alive.current) return;
      retryRef.current = setTimeout(() => void connect(), 5000);
    };
  }, []);

  useEffect(() => {
    alive.current = true;
    void connect();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opens the status stream on mount
    void refreshRecord();
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      alive.current = false;
      sourceRef.current?.close();
      if (retryRef.current) clearTimeout(retryRef.current);
      clearInterval(tick);
    };
  }, [connect, refreshRecord]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reloads the saved session after each status change
    void refreshRecord();
  }, [status, refreshRecord]);

  const stage = stageOf(status);
  const problem = isProblem(status);
  const connected = status === 'ready';
  const linking = stage === 1;
  const phone = formatPhone(record?.phone_number);

  // tell the parent once per connection, after the saved record has had a chance to report the number
  const reported = useRef(false);
  useEffect(() => {
    if (!connected) {
      reported.current = false;
      return;
    }
    if (reported.current || !onConnected) return;
    reported.current = true;
    onConnected(phone);
  }, [connected, phone, onConnected]);

  const panel = (
    <ConnectPanel
      connected={connected} phone={phone} qr={qr} linking={linking} problem={problem}
      status={status} detail={detail || record?.status_detail || ''} progress={progress} compact={variant === 'embedded'}
    />
  );

  if (variant === 'embedded') {
    return (
      <div className="space-y-3">
        <ol className="flex items-center justify-center gap-2 text-xs" aria-label="Linking progress">
          {STEPS.map(({ label }, i) => {
            const done = connected || i < stage;
            const current = !connected && i === stage;
            return (
              <li key={label} className="flex items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium',
                    done && 'border-transparent bg-[#25D366]/15 text-[#0B6E5F]',
                    current && !problem && 'border-[#25D366]/50 text-foreground',
                    current && problem && 'border-destructive/50 text-destructive',
                    !done && !current && 'border-border text-muted-foreground',
                  )}
                >
                  {done ? <Check className="h-3 w-3" strokeWidth={3} /> : <span className="tabular-nums">{i + 1}</span>}
                  {label}
                </span>
                {i < STEPS.length - 1 && <span aria-hidden="true" className="h-px w-4 bg-border" />}
              </li>
            );
          })}
        </ol>
        <section className="rounded-2xl border border-border bg-card shadow-sm" aria-live="polite">{panel}</section>
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Radio className={cn('h-3.5 w-3.5', streamUp ? 'text-[#25D366]' : 'animate-pulse')} />
          {streamUp ? 'Live: this updates by itself' : 'Connecting to live updates…'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="relative overflow-hidden rounded-2xl nova-hero p-5 text-white shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-16 right-24 h-36 w-36 rounded-full bg-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
              <Link2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Connect WhatsApp</h1>
              <p className="text-sm text-white/85">Link the phone number this app sends and receives messages from.</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1.5 text-sm font-medium backdrop-blur-sm">
            <span className="relative flex h-2 w-2">
              {!connected && !problem && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />}
              <span className={cn('relative inline-flex h-2 w-2 rounded-full', problem ? 'bg-red-200' : 'bg-white')} />
            </span>
            {LABEL[status]}
          </span>
          {problem && (
            <button type="button" onClick={() => { if (retryRef.current) clearTimeout(retryRef.current); void connect(); }}
              className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-[#075E54] shadow-sm hover:bg-white/90">
              Try again
            </button>
          )}
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Left: what to do right now */}
        <section className="rounded-2xl border border-border bg-card shadow-sm" aria-live="polite">
          {panel}
        </section>

        {/* Right: steps and the saved record */}
        <section className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#25D366]/15 text-[#128C7E] dark:text-[#25D366]">
              <Activity className="h-5 w-5" />
            </span>
            <h2 className="text-base font-semibold">Connection status</h2>
          </div>

          <ol className="relative">
            {STEPS.map(({ label, hint, icon: Icon }, i) => {
              const done = connected || i < stage;
              const current = !connected && i === stage;
              const last = i === STEPS.length - 1;
              return (
                <li key={label} className="relative flex gap-4 pb-6 last:pb-0">
                  {!last && (
                    <span
                      aria-hidden="true"
                      className={cn('absolute left-5 top-11 h-[calc(100%-2.75rem)] w-0.5 -translate-x-1/2 rounded', done ? 'bg-[#25D366]' : 'bg-border')}
                    />
                  )}
                  <span
                    className={cn(
                      'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                      done && 'border-transparent nova-tile text-white shadow',
                      current && !problem && 'border-[#25D366] bg-[#25D366]/10 text-[#128C7E] dark:text-[#25D366]',
                      current && problem && 'border-destructive bg-destructive/10 text-destructive',
                      !done && !current && 'border-border bg-muted text-muted-foreground',
                    )}
                    aria-hidden="true"
                  >
                    {current && !problem && <span className="absolute inset-0 animate-ping rounded-full border-2 border-[#25D366]/40" />}
                    {done ? <Check className="h-5 w-5" strokeWidth={3} /> : <Icon className="h-5 w-5" />}
                  </span>
                  <div className="pt-1.5">
                    <p className={cn('text-sm font-semibold', !done && !current && 'text-muted-foreground')}>
                      {label}
                      {current && <span className="sr-only"> (current step)</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">{current && detail ? detail : hint}</p>
                  </div>
                </li>
              );
            })}
          </ol>

          <dl className="grid gap-3 border-t border-border pt-5 sm:grid-cols-2">
            <DetailTile icon={Smartphone} label="Phone number" value={phone} empty="Not linked yet" mono />
            <DetailTile icon={Activity} label="Status" value={detail || record?.status_detail || LABEL[status]} />
            <DetailTile icon={Clock} label="Last connected" value={relative(record?.last_ready_at, now)} empty="Never" title={absolute(record?.last_ready_at)} />
            <DetailTile
              icon={CalendarDays}
              label="First set up"
              value={record?.created_at ? new Date(record.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null}
              empty="—"
              title={absolute(record?.created_at)}
            />
          </dl>

          <p className="mt-auto flex items-center gap-1.5 text-xs text-muted-foreground">
            <Radio className={cn('h-3.5 w-3.5', streamUp ? 'text-[#25D366]' : 'animate-pulse')} />
            {streamUp ? 'Live' : 'Connecting to live updates…'}
            {updatedAt ? ` · updated ${relative(new Date(updatedAt).toISOString(), now)}` : ''}
          </p>
        </section>
      </div>
    </div>
  );
}

function DetailTile({
  icon: Icon, label, value, empty, title, mono,
}: { icon: typeof Clock; label: string; value: string | null | undefined; empty?: string; title?: string; mono?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-secondary/50 p-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-[#128C7E] ring-1 ring-border dark:text-[#25D366]">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd suppressHydrationWarning className={cn('truncate text-sm font-medium', mono && 'tabular-nums', !value && 'font-normal text-muted-foreground')} title={title}>
          {value || empty || '—'}
        </dd>
      </div>
    </div>
  );
}

/** What to do right now: the QR code, the linking progress, the connected number or the problem. */
function ConnectPanel({
  connected, phone, qr, linking, problem, status, detail, progress, compact,
}: {
  connected: boolean; phone: string | null; qr: string | null; linking: boolean; problem: boolean;
  status: LiveStatus; detail: string; progress: number; compact: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-5 p-6 text-center', compact ? 'min-h-[22rem]' : 'min-h-[26rem]')}>
      {connected ? (
        <>
          <div className="relative">
            <div className="absolute inset-0 rounded-full bg-[#25D366]/20 blur-xl" />
            <div className="relative flex h-20 w-20 items-center justify-center rounded-full nova-tile text-white shadow-lg">
              <Check className="h-10 w-10" strokeWidth={3} />
            </div>
          </div>
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-[#128C7E] dark:text-[#25D366]">Connected</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">{phone ?? 'Number not reported yet'}</p>
            <p className="mt-2 text-sm text-muted-foreground">Campaigns, the inbox and automations use this number.</p>
          </div>
        </>
      ) : qr ? (
        <>
          <div className="relative rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5">
            <QRCodeSVG value={qr} size={216} />
            <span className="absolute -right-3 -top-3 flex h-9 w-9 items-center justify-center rounded-full nova-tile text-white shadow">
              <QrCode className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="font-semibold">Scan with WhatsApp on your phone</p>
            <p className="mt-1 text-xs text-muted-foreground">The code refreshes by itself every 20 seconds.</p>
          </div>
          <ol className="grid w-full max-w-sm gap-2 text-left">
            {HOW_TO.map(({ icon: Icon, text }, i) => (
              <li key={text} className="flex items-center gap-3 rounded-lg border border-border bg-secondary/60 px-3 py-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#25D366]/15 text-[#128C7E] dark:text-[#25D366]">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-sm"><span className="mr-1 font-semibold text-muted-foreground">{i + 1}.</span>{text}</span>
              </li>
            ))}
          </ol>
        </>
      ) : linking ? (
        <>
          <div className="relative flex h-24 w-24 items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#25D366]/25" />
            <span className="absolute inline-flex h-16 w-16 rounded-full bg-[#25D366]/20" />
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full nova-tile text-white shadow-lg">
              <Smartphone className="h-7 w-7" />
            </span>
          </div>
          <div>
            <p className="text-lg font-semibold">Linking your phone…</p>
            <p className="mt-1 text-sm text-muted-foreground">Keep WhatsApp open on your phone until this finishes.</p>
          </div>
          <div className="w-full max-w-xs">
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={cn('h-full rounded-full bg-gradient-to-r from-[#25D366] to-[#4395F9] transition-all duration-500', progress <= 0 && 'w-1/3 animate-pulse')}
                style={progress > 0 ? { width: `${Math.min(progress, 100)}%` } : undefined}
              />
            </div>
            {progress > 0 && <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">{progress}%</p>}
          </div>
        </>
      ) : problem ? (
        <>
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-destructive/15">
            <AlertTriangle className="h-10 w-10 text-destructive" />
          </div>
          <div>
            <p className="text-lg font-semibold">{LABEL[status]}</p>
            <p className="mt-1 text-sm text-muted-foreground">{detail || 'Trying again shortly.'}</p>
          </div>
        </>
      ) : (
        <>
          <Loader2 className="h-10 w-10 animate-spin text-[#25D366]" />
          <div>
            <p className="text-lg font-semibold">{LABEL[status]}</p>
            <p className="mt-1 text-sm text-muted-foreground">{(status === 'initializing' || status === 'restarting') && detail ? detail : 'Preparing the QR code… this takes about 30 seconds.'}</p>
          </div>
        </>
      )}
    </div>
  );
}
