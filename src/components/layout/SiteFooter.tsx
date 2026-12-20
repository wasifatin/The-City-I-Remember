import React from 'react';
import { useCity } from '@/context/CityContext';

export const SiteFooter: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { navigate } = useCity();

  const links: {
    label: string;
    shortLabel: string;
    to: '/about' | '/privacy' | '/terms' | '/guidelines' | '/contact' | '/support' | '/credits';
  }[] = [
    { label: 'About', shortLabel: 'About', to: '/about' },
    { label: 'Privacy Policy', shortLabel: 'Privacy', to: '/privacy' },
    { label: 'Terms of Use', shortLabel: 'Terms', to: '/terms' },
    { label: 'Community Guidelines', shortLabel: 'Guidelines', to: '/guidelines' },
    { label: 'Remove Content / Contact', shortLabel: 'Contact', to: '/contact' },
    { label: 'Support Resources', shortLabel: 'Support', to: '/support' },
    { label: 'Asset Credits', shortLabel: 'Credits', to: '/credits' },
  ];

  if (compact) {
    return (
      <footer aria-label="Legal, safety, and stewardship links">
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-1.5">
          {links.map((item) => (
            <button
              key={item.to}
              type="button"
              onClick={() => navigate(item.to)}
              className="min-h-9 rounded-md px-1.5 py-1 font-ui-label text-[11px] text-muted-blue underline decoration-gold/30 underline-offset-4 transition hover:text-gold"
            >
              {item.shortLabel}
            </button>
          ))}
        </nav>
      </footer>
    );
  }

  return (
    <footer
      aria-label="Legal, safety, and stewardship links"
      className="mt-12 border-t border-gold/15 pt-6 pb-8 text-xs text-muted-blue"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="font-serif-editorial text-base text-cream/90">
            The City I Remember — Every memory deserves a place to live.
          </p>
          <p className="text-[11px] text-muted-blue">
            No advertising trackers or third-party behavioral cookies are used. Essential auth storage only when signed in.
          </p>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-3">
          {links.map((item) => (
            <button
              key={item.to}
              type="button"
              onClick={() => navigate(item.to)}
              className="min-h-11 rounded-md px-2 py-1 font-ui-label text-xs text-muted-blue underline decoration-gold/30 underline-offset-4 transition hover:text-gold"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
    </footer>
  );
};
