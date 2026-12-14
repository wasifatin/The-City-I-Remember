import React, { useRef, useState } from 'react';
import { Camera, Check } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { attachPhotoToMemory } from '@/lib/api/cityApi';
import { processMemoryPhotograph } from '@/lib/imageProcessor';

interface QuickPlacePhotoButtonProps {
  memoryId: string;
  onUploaded?: () => Promise<unknown> | unknown;
  className?: string;
}

export const QuickPlacePhotoButton: React.FC<QuickPlacePhotoButtonProps> = ({
  memoryId,
  onUploaded,
  className = '',
}) => {
  const { user, openAuthModal, invalidateCityData } = useCity();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [addedCount, setAddedCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0 || !user) return;
    setBusy(true);
    setErrorMsg(null);
    setAddedCount(0);
    let uploaded = 0;
    try {
      for (const file of files) {
        const processed = await processMemoryPhotograph(file);
        await attachPhotoToMemory(memoryId, user, {
          blob: processed.blob,
          dataUrl: processed.dataUrl,
        });
        uploaded += 1;
      }
      await invalidateCityData(memoryId);
      await onUploaded?.();
      setAddedCount(uploaded);
      window.setTimeout(() => setAddedCount(0), 2600);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Upload photos for memory album"
      />
      <button
        type="button"
        disabled={busy}
        onClick={(e) => {
          e.stopPropagation();
          if (!user) {
            openAuthModal({ type: 'photo', memoryId });
            return;
          }
          inputRef.current?.click();
        }}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-gold/35 bg-midnight/50 px-3 py-1 font-ui-label text-[11px] text-cream/90 transition hover:border-gold hover:bg-gold/15 disabled:opacity-50"
      >
        {addedCount > 0 ? (
          <>
            <Check className="h-3 w-3 text-gold" />
            <span>{addedCount === 1 ? 'Photo added' : `${addedCount} photos added`}</span>
          </>
        ) : (
          <>
            <Camera className="h-3 w-3 text-gold" />
            <span>{busy ? 'Uploading…' : 'Upload photos'}</span>
          </>
        )}
      </button>
      {errorMsg && (
        <span role="alert" className="text-[10px] text-gold">
          {errorMsg}
        </span>
      )}
    </span>
  );
};
