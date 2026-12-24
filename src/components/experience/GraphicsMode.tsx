import { qualityTier, useQualityTier } from '@/lib/qualityTier';

export function GraphicsMode() {
  const { tier } = useQualityTier();
  return (
    <div role="group" aria-label="3D graphics mode"
      className="diary-card mx-auto flex w-fit items-center gap-1 rounded-full p-1">
      {(['standard', 'realistic'] as const).map(mode => (
        <button key={mode} type="button" aria-pressed={tier === mode}
          className={`min-h-10 rounded-full px-4 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-gold ${tier === mode ? 'bg-gold/20 text-gold' : 'text-cream/85 hover:bg-gold/10'}`}
          onClick={() => { if (tier !== mode) qualityTier.setTier(mode); }}>
          {mode === 'standard' ? 'Normal' : 'Realistic'}
        </button>
      ))}
    </div>
  );
}
