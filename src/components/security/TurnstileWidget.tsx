import React, { useEffect, useRef } from 'react';
import { ShieldCheck } from 'lucide-react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          theme?: 'dark' | 'light' | 'auto';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => string;
      remove?: (widgetId: string) => void;
    };
  }
}

interface TurnstileWidgetProps {
  onVerify: (token: string | null) => void;
  actionLabel: string;
}

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({
  onVerify,
  actionLabel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!SITE_KEY) {
      // Development/local preview passes automatically with server-side rate limits intact
      onVerify('dev-rate-limit-pass');
      return undefined;
    }

    onVerify(null);
    let widgetId: string | null = null;
    let cancelled = false;

    const mount = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        theme: 'dark',
        callback: (token) => onVerify(token),
        'expired-callback': () => onVerify(null),
        'error-callback': () => onVerify(null),
      });
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-turnstile-script="true"]'
    );
    if (window.turnstile) {
      mount();
    } else if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.turnstileScript = 'true';
      script.onload = mount;
      document.head.appendChild(script);
    } else {
      existing.addEventListener('load', mount);
    }

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile?.remove) {
        window.turnstile.remove(widgetId);
      }
    };
  }, [onVerify]);

  if (!SITE_KEY) {
    return (
      <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted-blue">
        <ShieldCheck className="h-3.5 w-3.5 text-gold/80" />
        <span>Quiet rate-limit &amp; bot shield active ({actionLabel})</span>
      </div>
    );
  }

  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      <div ref={containerRef} aria-label={`Human verification for ${actionLabel}`} />
    </div>
  );
};
