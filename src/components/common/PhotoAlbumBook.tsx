import React, { useEffect, useState } from 'react';
import { BookOpen, Camera, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import type { MemoryMedia } from '@/lib/api/types';

interface PhotoAlbumBookProps {
  title: string;
  media: MemoryMedia[];
  canRemove?: (item: MemoryMedia) => boolean;
  onRemove?: (mediaId: string) => Promise<void> | void;
  onUploadFiles?: (files: FileList | File[]) => Promise<void> | void;
  uploading?: boolean;
  uploadNotice?: string | null;
  compact?: boolean;
}

export const PhotoAlbumBook: React.FC<PhotoAlbumBookProps> = ({
  title,
  media,
  canRemove,
  onRemove,
  onUploadFiles,
  uploading = false,
  uploadNotice,
  compact = false,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const [pageIdx, setPageIdx] = useState(0);
  const [turnDir, setTurnDir] = useState<'next' | 'prev' | null>(null);
  const [hoverSide, setHoverSide] = useState<'left' | 'right' | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const turnTimerRef = React.useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (turnTimerRef.current !== null) {
        window.clearTimeout(turnTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (pageIdx >= media.length) {
      setPageIdx(Math.max(0, media.length - 1));
    }
  }, [media.length, pageIdx]);

  const total = media.length;
  const current = total > 0 ? media[Math.min(pageIdx, total - 1)] : null;
  const nextPreview = total > 1 ? media[(pageIdx + 1) % total] : null;
  const prevPreview = total > 1 ? media[(pageIdx - 1 + total) % total] : null;

  const scheduleClearTurn = (ms: number) => {
    if (turnTimerRef.current !== null) window.clearTimeout(turnTimerRef.current);
    turnTimerRef.current = window.setTimeout(() => {
      setTurnDir(null);
      turnTimerRef.current = null;
    }, ms);
  };

  const flipPage = (dir: 'next' | 'prev') => {
    if (total <= 1) return;
    setTurnDir(dir);
    setPageIdx((curr) => (dir === 'next' ? (curr + 1) % total : (curr - 1 + total) % total));
    scheduleClearTurn(540);
  };

  return (
    <div className="rounded-2xl border border-gold/25 bg-midnight/60 p-3.5 shadow-lg space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-3.5 w-3.5 text-gold" />
          <span className="font-ui-label text-[11px] tracking-[0.14em] uppercase text-gold">
            Photo Album {total > 0 ? `· ${pageIdx + 1} / ${total}` : '· Empty'}
          </span>
        </div>

        {onUploadFiles && (
          <>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void onUploadFiles(e.target.files);
                }
                e.target.value = '';
              }}
              className="hidden"
              aria-label="Upload photographs to album"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-gold/45 bg-gold/15 px-3 py-1 font-ui-label text-[11px] text-cream transition hover:bg-gold/25 disabled:opacity-50"
            >
              <Camera className="h-3 w-3 text-gold" />
              <span>{uploading ? 'Adding to album…' : 'Upload photos'}</span>
            </button>
          </>
        )}
      </div>

      {uploadNotice && (
        <p role="status" className="text-[11px] text-gold">
          {uploadNotice}
        </p>
      )}

      {current ? (
        <div
          className="album-book-stage relative select-none"
          onMouseLeave={() => setHoverSide(null)}
        >
          {/* Underlying paper stack edges so the album feels physical and thick */}
          {total > 1 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-xl border border-gold/20 bg-cream/10"
            />
          )}
          {total > 2 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 translate-x-2.5 translate-y-2.5 rounded-xl border border-gold/15 bg-cream/5"
            />
          )}

          {/* Subtle peek of next/previous page beneath when hovering edge */}
          {!reducedMotion && total > 1 && hoverSide && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl border border-gold/25 bg-[#19232C] p-2"
            >
              <img
                src={(hoverSide === 'right' ? nextPreview : prevPreview)?.mediaUrl}
                alt=""
                className={`${compact ? 'h-36' : 'h-52'} w-full rounded-lg object-cover opacity-80`}
              />
            </div>
          )}

          {/* Active Turning Album Leaf */}
          <figure
            key={`${current.id}-${turnDir ?? 'idle'}`}
            data-hover-curl={!reducedMotion && total > 1 && hoverSide === 'right' ? 'true' : 'false'}
            className={`album-page-sheet relative overflow-hidden rounded-xl border border-gold/30 bg-[#18232D] p-2.5 shadow-xl ${
              !reducedMotion && turnDir === 'next'
                ? 'album-page-turning-next'
                : !reducedMotion && turnDir === 'prev'
                  ? 'album-page-turning-prev'
                  : ''
            }`}
          >
            {/* Spine binding shadow on left edge */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-black/45 to-transparent z-10"
            />

            <div className="relative overflow-hidden rounded-lg">
              <img
                src={current.mediaUrl}
                alt={`Album page ${pageIdx + 1} of ${total} for ${title}`}
                className={`${compact ? 'h-36' : 'h-52'} w-full object-cover transition-transform duration-500 ${
                  hoverSide && !reducedMotion ? 'scale-[1.015]' : ''
                }`}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ boxShadow: 'inset 0 0 36px rgba(16, 24, 32, 0.65)' }}
              />

              {/* Hoverable page-turn edges left & right */}
              {total > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Turn to previous album page"
                    onMouseEnter={() => setHoverSide('left')}
                    onFocus={() => setHoverSide('left')}
                    onBlur={() => setHoverSide(null)}
                    onClick={() => flipPage('prev')}
                    className="group absolute inset-y-0 left-0 flex w-1/3 items-center justify-start pl-2 focus:outline-none"
                  >
                    <span className="rounded-full border border-gold/40 bg-midnight/75 p-1.5 text-cream opacity-0 backdrop-blur-sm transition group-hover:opacity-100 group-focus-visible:opacity-100">
                      <ChevronLeft className="h-4 w-4 text-gold" />
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Turn to next album page"
                    onMouseEnter={() => setHoverSide('right')}
                    onFocus={() => setHoverSide('right')}
                    onBlur={() => setHoverSide(null)}
                    onClick={() => flipPage('next')}
                    className="group absolute inset-y-0 right-0 flex w-1/2 items-center justify-end pr-2 focus:outline-none"
                  >
                    <span className="rounded-full border border-gold/40 bg-midnight/75 p-1.5 text-cream opacity-0 backdrop-blur-sm transition group-hover:opacity-100 group-focus-visible:opacity-100">
                      <ChevronRight className="h-4 w-4 text-gold" />
                    </span>
                  </button>
                </>
              )}

              {/* Subtle page corner peel visual cue on hover */}
              {total > 1 && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-0 right-0 h-7 w-7 transition-all duration-300 ${
                    hoverSide === 'right' ? 'scale-125 opacity-95' : 'opacity-55'
                  }`}
                  style={{
                    background:
                      'linear-gradient(135deg, transparent 48%, rgba(241,231,208,0.85) 50%, rgba(214,181,116,0.9) 100%)',
                    borderTopLeftRadius: '6px',
                  }}
                />
              )}
            </div>

            <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 px-0.5 text-[11px] text-muted-blue">
              <span className="font-serif-editorial italic text-cream/85">
                Page {pageIdx + 1} ·{' '}
                {current.mediaType === 'letter' ? 'Scanned letter' : 'Keepsake photograph'}
                {total > 1 ? ' (hover edge or click to turn)' : ''}
              </span>

              <div className="flex items-center gap-2">
                {total > 1 && (
                  <div className="flex items-center gap-1">
                    {media.map((m, idx) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setTurnDir(idx > pageIdx ? 'next' : 'prev');
                          setPageIdx(idx);
                          scheduleClearTurn(500);
                        }}
                        aria-label={`Open album page ${idx + 1}`}
                        className={`h-1.5 rounded-full transition-all ${
                          idx === pageIdx ? 'w-4 bg-gold' : 'w-1.5 bg-muted-blue/45 hover:bg-gold/65'
                        }`}
                      />
                    ))}
                  </div>
                )}

                {canRemove?.(current) && onRemove && (
                  <button
                    type="button"
                    onClick={() => void onRemove(current.id)}
                    aria-label="Remove current album photograph"
                    className="inline-flex items-center gap-1 font-ui-label text-[11px] text-muted-blue hover:text-gold"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                )}
              </div>
            </figcaption>
          </figure>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-gold/20 bg-midnight/35 px-3 py-4 text-center font-serif-editorial text-sm italic text-muted-blue">
          No photographs inside this keepsake album yet. Add one or several pictures to begin flipping pages.
        </p>
      )}
    </div>
  );
};
