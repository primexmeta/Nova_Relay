'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import QRCodeSVG from 'react-qr-code';
import { AlertTriangle, Check, Loader2, Smartphone } from 'lucide-react';
import {
  getWhatsAppConnectionRecord,
  getWhatsAppStreamAuth,
  startWhatsAppConnection,
  type WhatsAppConnectionRecord,
} from '@/app/whatsapp-auth-actions';
import { cn } from '@/lib/utils';

// The Connect page: one live view of the WhatsApp link, from "waiting for a scan" to "connected".
// Live state comes from the server's event stream (/v1/qr/stream); the saved record (number, last connected,
// first linked) is re-read whenever the state changes.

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
  authenticated: 'Linking device',
  loading: 'Loading chats',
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

function absolute(iso: string | null | undefined): string | undefined {
  return iso ? new Date(iso).toLocaleString() : undefined;
}

const STEPS = ['Scan the QR code', 'Linking your phone', 'Connected'];

export function WhatsAppQRConnector() {
  const [status, setStatus] = useState<LiveStatus>('initializing');
  const [detail, setDetail] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [streamUp, setStreamUp] = useState(false);
  const [record, setRecord] = useState<WhatsAppConnectionRecord | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const sourceRef = useRef<EventSource | null>(null);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshRecord = useCallback(async () => {
    try {
      const r = await getWhatsAppConnectionRecord();
      setRecord(r);
      setUpdatedAt(Date.now());
    } catch { /* keep the last one */ }
  }, []);

  const connect = useCallback(async () => {
    sourceRef.current?.close();
    const auth = await getWhatsAppStreamAuth().catch(() => null);
    if (!auth) {
      setStatus('error');
      setDetail('Could not reach the WhatsApp service.');
      return;
    }
    await startWhatsAppConnection().catch(() => undefined);

    const source = new EventSource(`/v1/qr/stream?token=${encodeURIComponent(auth.token)}`);
    sourceRef.current = source;
    source.onopen = () => setStreamUp(true);
    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as { type: LiveStatus; message?: string; qr?: string; code?: string; progress?: number };
        setStatus(data.type);
        setDetail(data.message ?? '');
        setUpdatedAt(Date.now());
        // The server sends the QR, then a "waiting" status without it: keep the code on screen until a new one
        // arrives or the state moves on.
        const code = data.qr ?? data.code;
        if (data.type === 'qr' || data.type === 'waiting') {
          if (code) setQr(code);
        } else {
          setQr(null);
        }
        if (data.type === 'loading' && typeof data.progress === 'number') setProgress(data.progress);
      } catch {
        /* ignore a malformed event */
      }
    };
    source.onerror = () => {
      setStreamUp(false);
      source.close();
      retryRef.current = setTimeout(() => void connect(), 5000);
    };
  }, []);

  useEffect(() => {
    void connect();
    void refreshRecord();
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      sourceRef.current?.close();
      if (retryRef.current) clearTimeout(retryRef.current);
      clearInterval(tick);
    };
  }, [connect, refreshRecord]);

  // the saved record changes when the state does (number appears on connect, last connected moves)
  useEffect(() => {
    void refreshRecord();
  }, [status, refreshRecord]);

  const stage = stageOf(status);
  const problem = isProblem(status);
  const phone = formatPhone(record?.phone_number);
  const connected = status === 'ready';

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Left: what to do right now */}
      <section className="rounded-xl border border-border bg-card" aria-live="polite">
        <div className="flex min-h-[22rem] flex-col items-center justify-center gap-4 p-6 text-center">
          {connected ? (
            <>
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15">
                <Check className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-lg font-semibold">Connected</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{phone ?? 'Number not reported yet'}</p>
                <p className="mt-2 text-sm text-muted-foreground">Campaigns, the inbox and automations use this number.</p>
              </div>
            </>
          ) : qr ? (
            <>
              <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
                <QRCodeSVG value={qr} size={208} />
              </div>
              <div>
                <p className="font-semibold">Scan with WhatsApp on your phone</p>
                <p className="mt-1 text-sm text-muted-foreground">Settings → Linked devices → Link a device</p>
                <p className="mt-1 text-xs text-muted-foreground">The code refreshes by itself every 20 seconds.</p>
              </div>
            </>
          ) : problem ? (
            <>
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/15">
                <AlertTriangle className="h-8 w-8 text-destructive" />
              </div>
              <div>
                <p className="text-lg font-semibold">{LABEL[status]}</p>
                <p className="mt-1 text-sm text-muted-foreground">{detail || record?.status_detail || 'Trying again shortly.'}</p>
              </div>
            </>
          ) : (
            <>
              <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />
              <div>
                <p className="text-lg font-semibold">{LABEL[status]}{status === 'loading' ? ` ${progress}%` : ''}</p>
                <p className="mt-1 text-sm text-muted-foreground">{detail || 'One moment…'}</p>
              </div>
              {status === 'loading' && (
                <div className="h-1.5 w-48 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Right: status, steps and the saved record */}
      <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Connection status</h2>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
              connected && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
              problem && 'bg-destructive/15 text-destructive',
              !connected && !problem && 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', connected ? 'bg-emerald-500' : problem ? 'bg-destructive' : 'bg-amber-500 animate-pulse')} />
            {LABEL[status]}
          </span>
        </div>

        <ol className="space-y-3">
          {STEPS.map((label, i) => {
            const done = connected ? true : i < stage;
            const current = !connected && i === stage;
            return (
              <li key={label} className="flex items-center gap-3">
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                    done && 'border-emerald-500 bg-emerald-500 text-white',
                    current && !problem && 'border-amber-500 text-amber-600 dark:text-amber-400',
                    current && problem && 'border-destructive text-destructive',
                    !done && !current && 'border-border text-muted-foreground',
                  )}
                  aria-hidden="true"
                >
                  {done ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span className={cn('text-sm', done || current ? 'font-medium' : 'text-muted-foreground')}>
                  {label}
                  {current && <span className="sr-only"> (current step)</span>}
                </span>
              </li>
            );
          })}
        </ol>

        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 border-t border-border pt-4 text-sm">
          <dt className="text-muted-foreground">Phone number</dt>
          <dd className="flex items-center gap-1.5 font-medium tabular-nums">
            <Smartphone className="h-3.5 w-3.5 text-muted-foreground" />
            {phone ?? <span className="font-normal text-muted-foreground">Not linked yet</span>}
          </dd>

          <dt className="text-muted-foreground">Status</dt>
          <dd>{detail || record?.status_detail || LABEL[status]}</dd>

          <dt className="text-muted-foreground">Last connected</dt>
          <dd title={absolute(record?.last_ready_at)}>
            {relative(record?.last_ready_at, now) ?? <span className="text-muted-foreground">Never</span>}
          </dd>

          <dt className="text-muted-foreground">First set up</dt>
          <dd title={absolute(record?.created_at)}>
            {record?.created_at ? new Date(record.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
          </dd>
        </dl>

        <p className="mt-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className={cn('h-1.5 w-1.5 rounded-full', streamUp ? 'bg-emerald-500' : 'bg-muted-foreground animate-pulse')} />
          {streamUp ? 'Live' : 'Reconnecting to the server…'}
          {updatedAt ? ` · updated ${relative(new Date(updatedAt).toISOString(), now)}` : ''}
        </p>
      </section>
    </div>
  );
}
