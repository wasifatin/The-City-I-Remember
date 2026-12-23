import React, { useCallback, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Music,
  Pause,
  Play,
  Repeat,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { usePopoverAnchor } from '@/hooks/usePopoverAnchor';

interface MusicPlayerControlProps {
  compact?: boolean;
}

export const MusicPlayerControl: React.FC<MusicPlayerControlProps> = ({
  compact = false,
}) => {
  const {
    soundEnabled,
    toggleSound,
    musicTracks,
    activeMusicTrackId,
    musicVolume,
    musicError,
    uploadMusicSongs,
    selectMusicTrack,
    nextMusicTrack,
    removeMusicTrack,
    setMusicVolume,
  } = useCity();

  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();

  const handleClose = useCallback(() => setOpen(false), []);
  const coords = usePopoverAnchor(open, containerRef, popoverRef, handleClose, {
    preferredWidth: 320,
    align: 'right',
    gap: 8,
  });

  const activeTrack =
    musicTracks.find((t) => t.id === activeMusicTrackId) ?? musicTracks[0] ?? null;

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    await uploadMusicSongs(files);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        accept=".mp3,audio/mpeg,audio/mp3,audio/*"
        multiple
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          void handleFiles(picked);
        }}
        className="sr-only"
      />

      {activeTrack ? (
        <div
          className={`diary-card inline-flex shrink-0 items-center rounded-full p-0.5 pr-0.5 ${
            compact ? 'h-10 max-w-[116px] sm:max-w-[136px] xl:max-w-[164px]' : 'min-h-10 max-w-[200px]'
          }`}
        >
          <button
            type="button"
            onClick={toggleSound}
            aria-label={
              soundEnabled
                ? `Pause ${activeTrack.name}`
                : `Play ${activeTrack.name} on loop`
            }
            className="inline-flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-full px-2.5 font-ui-label text-xs text-cream transition hover:bg-gold/10"
          >
            {soundEnabled ? (
              <Pause className="h-3.5 w-3.5 shrink-0 text-gold" />
            ) : (
              <Play className="h-3.5 w-3.5 shrink-0 text-gold" />
            )}
            <span className="min-w-0 flex-1 truncate">{activeTrack.name}</span>
            {soundEnabled && (
              <Repeat
                className="hidden h-3 w-3 shrink-0 text-gold sm:inline"
                aria-label="Looping continuously"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label="Open uploaded MP3 playlist"
            title="Manage uploaded MP3 songs"
            className="inline-flex h-9 w-7 shrink-0 items-center justify-center rounded-full text-muted-blue transition hover:text-cream"
          >
            <ChevronDown className={`h-3.5 w-3.5 transition ${open ? 'rotate-180 text-gold' : ''}`} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Upload MP3 music to play while browsing"
          title="Upload MP3 music"
          className={`diary-card inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-ui-label text-xs text-cream/90 transition hover:border-gold/50 hover:text-cream ${
            compact ? 'h-10 px-2.5 sm:px-3' : 'min-h-10 px-3.5 py-2'
          }`}
        >
          <Music className="h-3.5 w-3.5 shrink-0 text-gold" />
          <span className={compact ? 'hidden sm:inline' : ''}>Upload MP3</span>
        </button>
      )}

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="City music player"
            style={{
              top: coords.top,
              right: coords.right,
              ...(coords.left !== undefined ? { left: coords.left } : {}),
              maxHeight: coords.maxHeight,
            }}
            className="diary-panel paper-grain diary-scroll fixed z-50 w-auto overflow-y-auto rounded-2xl p-4 text-left shadow-2xl sm:w-80"
          >
            <div className="flex items-start justify-between gap-2 border-b border-gold/15 pb-3">
              <div>
                <p className="font-ui-label text-[11px] uppercase tracking-[0.16em] text-gold">
                  Your City Soundtrack
                </p>
                <p className="mt-0.5 text-xs text-muted-blue">
                  Built-in sound is turned off. Uploaded MP3s loop continuously across every page.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 font-ui-label text-[10px] text-gold">
                  <Repeat className="h-2.5 w-2.5" />
                  Loop on
                </span>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close music player"
                  className="rounded-full p-1 text-muted-blue hover:text-cream"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Drag & Drop or Pick MP3 Upload Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleFiles(e.dataTransfer.files);
              }}
              className={`mt-3 rounded-xl border border-dashed p-3 text-center transition ${
                dragging
                  ? 'border-gold bg-gold/15'
                  : 'border-gold/30 bg-midnight/40 hover:border-gold/55'
              }`}
            >
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-gold/15 px-3 py-2 font-ui-label text-xs font-medium text-cream transition hover:bg-gold/25"
              >
                <Upload className="h-3.5 w-3.5 text-gold" />
                <span>{musicTracks.length > 0 ? 'Add more MP3 songs' : 'Choose MP3 songs'}</span>
              </button>
              <p className="mt-1.5 text-[11px] text-muted-blue">
                Stays saved locally in your browser · plays continuously
              </p>
            </div>

            {musicError && (
              <p role="alert" className="mt-2.5 text-xs text-muted-red">
                {musicError}
              </p>
            )}

            {/* Uploaded Playlist */}
            {musicTracks.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-ui-label text-[11px] uppercase tracking-[0.14em] text-muted-blue">
                    Uploaded songs ({musicTracks.length})
                  </span>
                  {musicTracks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void nextMusicTrack()}
                      className="inline-flex items-center gap-1 font-ui-label text-[11px] text-gold hover:underline"
                    >
                      <span>Next</span>
                      <SkipForward className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <ul className="diary-scroll max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {musicTracks.map((track) => {
                    const isActive = activeTrack?.id === track.id;
                    return (
                      <li
                        key={track.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition ${
                          isActive
                            ? 'border-gold/55 bg-gold/12'
                            : 'border-muted-blue/20 bg-midnight/40 hover:border-gold/35'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (isActive) {
                              toggleSound();
                            } else {
                              void selectMusicTrack(track.id);
                            }
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          {isActive && soundEnabled ? (
                            <Pause className="h-3.5 w-3.5 shrink-0 text-gold" />
                          ) : (
                            <Play className="h-3.5 w-3.5 shrink-0 text-gold" />
                          )}
                          <span className="truncate font-ui-label text-xs text-cream">
                            {track.name}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void removeMusicTrack(track.id)}
                          aria-label={`Remove ${track.name}`}
                          className="rounded-lg p-1.5 text-muted-blue transition hover:text-muted-red"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {/* Volume Control */}
                <div className="flex items-center gap-2.5 border-t border-gold/15 pt-2.5">
                  <Volume2 className="h-3.5 w-3.5 shrink-0 text-gold" />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={musicVolume}
                    onChange={(e) => setMusicVolume(Number(e.target.value))}
                    aria-label="Music volume"
                    className="city-slider w-full"
                  />
                  <span className="w-8 text-right font-ui-label text-[11px] text-muted-blue">
                    {Math.round(musicVolume * 100)}%
                  </span>
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
