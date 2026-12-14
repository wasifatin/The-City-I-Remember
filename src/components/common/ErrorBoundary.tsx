import React from 'react';
import { RotateCcw, Home } from 'lucide-react';
import { reportClientError } from '@/lib/observability';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: string;
  onFallbackHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    reportClientError(error, { scope: this.props.scope ?? 'app' });
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="flex min-h-screen w-full items-center justify-center bg-midnight px-6 py-12 text-cream"
      >
        <div className="diary-panel paper-grain max-w-md rounded-2xl p-8 text-center">
          <p className="font-ui-label text-[11px] uppercase tracking-[0.2em] text-gold">
            Restoring harbor lights
          </p>
          <h1 className="mt-3 font-serif-editorial text-3xl text-cream">
            The city lost its way for a moment.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-blue">
            No memories were lost. Refresh this view to step back onto the water.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-gold/55 bg-gold/15 px-5 py-2.5 font-ui-label text-xs text-cream transition hover:bg-gold/25"
            >
              <RotateCcw className="h-3.5 w-3.5 text-gold" />
              Reload the city
            </button>
            {this.props.onFallbackHome && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false });
                  this.props.onFallbackHome?.();
                }}
                className="diary-card inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 font-ui-label text-xs text-cream/85 hover:border-gold/45"
              >
                <Home className="h-3.5 w-3.5 text-gold" />
                Return to harbor
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}

export const CityErrorPage: React.FC<{
  code: '404' | '500';
  onGoHome: () => void;
}> = ({ code, onGoHome }) => {
  const is404 = code === '404';
  return (
    <section
      aria-labelledby="city-status-heading"
      className="fixed inset-0 z-35 flex flex-col items-center justify-center bg-midnight/95 px-6 text-center text-cream"
    >
      <div className="diary-panel paper-grain max-w-lg rounded-2xl p-8 sm:p-10">
        <p className="font-ui-label text-xs uppercase tracking-[0.24em] text-gold">
          {is404 ? '404 — Uncharted street' : '500 — Harbor fog'}
        </p>
        <h1
          id="city-status-heading"
          className="mt-3 font-serif-editorial text-4xl font-normal text-cream sm:text-5xl"
        >
          {is404
            ? 'This corner of the city has not been built yet.'
            : 'The city lost its way for a moment.'}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-blue">
          {is404
            ? 'Perhaps the memory you are looking for returned to its owner, or the path wandered off the seawall.'
            : 'Something unexpected interrupted the night air. Your stories remain safe.'}
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-gold/60 bg-gold/18 px-6 py-2.5 font-ui-label text-xs text-cream transition hover:bg-gold/28"
          >
            <Home className="h-3.5 w-3.5 text-gold" />
            Return to the city
          </button>
          {!is404 && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="diary-card inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 font-ui-label text-xs text-cream/85 hover:border-gold/45"
            >
              <RotateCcw className="h-3.5 w-3.5 text-gold" />
              Reload page
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
