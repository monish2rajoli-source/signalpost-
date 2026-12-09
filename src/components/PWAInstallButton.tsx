import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, ExternalLink, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide completely when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install SignalPost App"
        className={`inline-flex items-center gap-1.5 rounded-xl border border-indigo-300/70 dark:border-indigo-500/40 bg-indigo-50/80 dark:bg-indigo-950/50 text-xs font-semibold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-950/80 transition-colors whitespace-nowrap ${
          compact ? 'px-2.5 py-2' : 'px-3 py-2'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/pwa-192x192.png"
                    alt="SignalPost icon"
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-xl object-cover shrink-0"
                  />
                  <div>
                    <h3
                      id="pwa-install-guide-title"
                      className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white"
                    >
                      Install SignalPost App
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Runs standalone on Desktop, Android &amp; iOS
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isIOS ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1124] p-3.5 text-xs text-slate-700 dark:text-slate-300 space-y-2 leading-relaxed">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                    <Smartphone className="h-3.5 w-3.5 text-indigo-500" />
                    <span>Install on iPhone / iPad (Safari)</span>
                  </div>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>
                      Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                    </li>
                    <li>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong>Add</strong> to launch SignalPost like a native app.
                    </li>
                  </ol>
                </div>
              ) : isInIframe ? (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5 text-xs text-indigo-950 dark:text-indigo-200 space-y-2.5 leading-relaxed">
                  <p>
                    Browsers only show the one-click <strong>Install App</strong> dialog when opened directly in its own browser tab (outside an embedded preview frame).
                  </p>
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    Open in Full Tab to Install
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1124] p-3.5 text-xs text-slate-700 dark:text-slate-300 space-y-1.5 leading-relaxed">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Install from your browser address bar:
                  </p>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>
                      In Chrome or Edge, click the <strong>Install SignalPost</strong> icon on the right side of the address bar (or open menu <strong>⋮ → Cast, save, and share → Install page as app</strong>).
                    </li>
                    <li>
                      On Android Chrome, tap menu <strong>⋮ → Install app</strong>.
                    </li>
                  </ol>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A264A]"
              >
                Done
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Offline Mode — Cached data is being used.</span>
    </div>
  );
}
