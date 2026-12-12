'use client';

import { useEffect, useState, useRef } from 'react';
import QRCodeSVG from 'react-qr-code';
import { CheckCircle2, AlertCircle, Loader2, Smartphone, WifiOff, RefreshCw, AlertTriangle, QrCode, Wifi } from 'lucide-react';
import { getWhatsAppStreamAuth, startWhatsAppConnection } from '@/app/whatsapp-auth-actions';

type WhatsAppStatus =
  | 'initializing'
  | 'loading'
  | 'waiting'
  | 'qr'
  | 'authenticated'
  | 'ready'
  | 'disconnected'
  | 'restarting'
  | 'auth_failure'
  | 'error';

export function WhatsAppQRConnector() {
  const [qrData, setQrData] = useState<string | null>(null);
  const [status, setStatus] = useState<WhatsAppStatus>('initializing');
  const [message, setMessage] = useState<string>('');
  const [loadingProgress, setLoadingProgress] = useState<number>(0);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const connectToSSE = async () => {
    // Clean up existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    // Every connection is this workspace's own: the worker needs a token that says which workspace and who
    const auth = await getWhatsAppStreamAuth();
    if (!auth) {
      setStatus('error');
      setMessage('Could not authenticate with the WhatsApp service. Check the worker connection.');
      return;
    }
    const { apiUrl, token } = auth;

    // Make sure this workspace's WhatsApp session is running (a new workspace has none yet), then listen for the QR code
    await startWhatsAppConnection();

    // Check initial status
    fetch(`${apiUrl}/v1/qr/status`, { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => {
        if (data.authenticated) {
          setStatus('ready');
          setMessage('Already connected');
        }
        // Always continue to connect SSE for live updates
      })
      .catch(err => console.error('Status check failed:', err));

    // Connect to SSE endpoint
    const eventSource = new EventSource(`${apiUrl}/v1/qr/stream?token=${encodeURIComponent(token)}`);
    eventSourceRef.current = eventSource;

    eventSource.onopen = () => {
      setSseConnected(true);
      console.log('SSE connection established');
    };

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log('SSE event received:', data);

        // Update status
        setStatus(data.type as WhatsAppStatus);
        setMessage(data.message || '');

        // Handle specific status types
        switch (data.type) {
          case 'qr':
          case 'waiting':
            setQrData(data.qr || data.code);
            break;
          case 'loading':
            if (data.progress !== undefined) {
              setLoadingProgress(data.progress);
            }
            break;
          case 'authenticated':
          case 'ready':
            setQrData(null);
            break;
          case 'disconnected':
          case 'auth_failure':
          case 'error':
            setQrData(null);
            break;
        }
      } catch (error) {
        console.error('Error parsing SSE data:', error);
        setStatus('error');
        setMessage('Failed to parse server data');
      }
    };

    eventSource.onerror = (error) => {
      console.error('SSE error:', error);
      setSseConnected(false);
      eventSource.close();

      // Auto-reconnect after 5 seconds
      setStatus('disconnected');
      setMessage('Connection lost. Reconnecting...');

      reconnectTimeoutRef.current = setTimeout(() => {
        console.log('Attempting to reconnect...');
        void connectToSSE();
      }, 5000);
    };
  };

  useEffect(() => {
    void connectToSSE();

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, []);

  // Get status configuration
  const getStatusConfig = () => {
    switch (status) {
      case 'initializing':
        return {
          icon: RefreshCw,
          iconClass: 'text-blue-500 animate-spin',
          bgClass: 'bg-blue-50 border-blue-100',
          title: 'Initializing',
          subtitle: message || 'Setting up connection...',
        };
      case 'loading':
        return {
          icon: Loader2,
          iconClass: 'text-blue-500 animate-spin',
          bgClass: 'bg-blue-50 border-blue-100',
          title: `Loading ${loadingProgress}%`,
          subtitle: message || 'Please wait...',
          showProgress: true,
        };
      case 'waiting':
      case 'qr':
        return {
          icon: qrData ? QrCode : Loader2,
          iconClass: qrData ? 'text-[#25D366]' : 'text-amber-500 animate-spin',
          bgClass: qrData ? 'bg-[#25D366]/5 border-[#25D366]/20' : 'bg-amber-50 border-amber-100',
          title: qrData ? 'Scan to Connect' : 'Generating QR...',
          subtitle: qrData ? 'Open WhatsApp → Linked Devices → Scan' : 'Preparing QR code...',
          showQR: !!qrData,
        };
      case 'authenticated':
      case 'ready':
        return {
          icon: CheckCircle2,
          iconClass: 'text-emerald-500',
          bgClass: 'bg-emerald-50 border-emerald-100',
          title: 'Connected',
          subtitle: message || 'WhatsApp is ready to use',
        };
      case 'auth_failure':
        return {
          icon: AlertCircle,
          iconClass: 'text-red-500',
          bgClass: 'bg-red-50 border-red-100',
          title: 'Auth Failed',
          subtitle: message || 'Please try again',
        };
      case 'disconnected':
        return {
          icon: WifiOff,
          iconClass: 'text-orange-500',
          bgClass: 'bg-orange-50 border-orange-100',
          title: 'Disconnected',
          subtitle: 'Reconnecting...',
        };
      case 'restarting':
        return {
          icon: RefreshCw,
          iconClass: 'text-blue-500 animate-spin',
          bgClass: 'bg-blue-50 border-blue-100',
          title: 'Restarting',
          subtitle: message || 'Please wait...',
        };
      default:
        return {
          icon: AlertTriangle,
          iconClass: 'text-red-500',
          bgClass: 'bg-red-50 border-red-100',
          title: 'Error',
          subtitle: message || 'Something went wrong',
        };
    }
  };

  const config = getStatusConfig();
  const StatusIcon = config.icon;

  return (
    <div className="w-full">
      {/* Connection Status Indicator */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className={`h-2 w-2 rounded-full ${sseConnected ? 'bg-emerald-500' : 'bg-red-500'} ${sseConnected ? '' : 'animate-pulse'}`} />
          <span className="text-xs font-medium text-muted-foreground">
            {sseConnected ? 'Server Connected' : 'Connecting...'}
          </span>
        </div>
        <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-medium border ${config.bgClass}`}>
          <StatusIcon className={`h-3 w-3 ${config.iconClass}`} />
          <span className="capitalize">{config.title}</span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className={`rounded-xl border p-6 transition-colors ${config.bgClass}`}>
        {config.showQR && qrData ? (
          // QR Code Display
          <div className="flex flex-col items-center">
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-4">
              <QRCodeSVG value={qrData} size={200} />
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-foreground mb-1">{config.title}</p>
              <p className="text-xs text-muted-foreground">{config.subtitle}</p>
            </div>
          </div>
        ) : (
          // Status Display
          <div className="flex flex-col items-center py-6">
            <div className={`h-14 w-14 rounded-full flex items-center justify-center mb-4 ${config.bgClass.replace('border', 'bg').replace('/20', '/10')}`}>
              <StatusIcon className={`h-7 w-7 ${config.iconClass}`} />
            </div>
            <p className="text-sm font-semibold text-foreground mb-1">{config.title}</p>
            <p className="text-xs text-muted-foreground text-center">{config.subtitle}</p>

            {/* Progress Bar */}
            {config.showProgress && (
              <div className="w-full max-w-50 mt-4">
                <div className="h-1.5 bg-white/50 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-300"
                    style={{ width: `${loadingProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quick Status Summary */}
      {(status === 'ready' || status === 'authenticated') && (
        <div className="mt-4 flex items-center justify-center gap-4">
          <div className="flex items-center gap-1.5 text-xs text-emerald-600">
            <Wifi className="h-3.5 w-3.5" />
            <span>Online</span>
          </div>
          <div className="h-3 w-px bg-border" />
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Smartphone className="h-3.5 w-3.5" />
            <span>Device Linked</span>
          </div>
        </div>
      )}
    </div>
  );
}
