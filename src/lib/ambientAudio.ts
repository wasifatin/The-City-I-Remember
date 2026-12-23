/**
 * Custom user-uploaded MP3 music player with continuous looping & IndexedDB persistence.
 * Built-in procedural Web Audio synthesis has been intentionally disabled.
 */

export interface MusicTrack {
  id: string;
  name: string;
  size: number;
  addedAt: number;
}

export interface MusicPlayerSnapshot {
  tracks: MusicTrack[];
  activeTrackId: string | null;
  isPlaying: boolean;
  volume: number;
  error: string | null;
}

interface StoredSongRecord {
  id: string;
  name: string;
  size: number;
  addedAt: number;
  blob: Blob;
}

const DB_NAME = 'city_remember_music_v1';
const STORE_NAME = 'songs';
const VOLUME_STORAGE_KEY = 'city_music_volume';
const ACTIVE_TRACK_STORAGE_KEY = 'city_music_active_track';
const MAX_SONG_BYTES = 50 * 1024 * 1024; // 50 MB per audio file

function openMusicDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readAllSongsFromDb(): Promise<StoredSongRecord[]> {
  const db = await openMusicDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredSongRecord[] | undefined) ?? [];
        rows.sort((a, b) => a.addedAt - b.addedAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function saveSongToDb(record: StoredSongRecord): Promise<void> {
  const db = await openMusicDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function deleteSongFromDb(id: string): Promise<void> {
  const db = await openMusicDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function isSupportedAudioFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.mp3') || lower.endsWith('.wav') || lower.endsWith('.m4a') || lower.endsWith('.ogg')) {
    return true;
  }
  return file.type.startsWith('audio/');
}

class AmbientCityAudio {
  private audio: HTMLAudioElement | null = null;
  private tracks: MusicTrack[] = [];
  private urlsById = new Map<string, string>();
  private activeTrackId: string | null = null;
  private isPlaying = false;
  private volume = 0.65;
  private error: string | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private advancingPlaylist = false;
  private listeners = new Set<() => void>();
  private snapshot: MusicPlayerSnapshot = {
    tracks: [],
    activeTrackId: null,
    isPlaying: false,
    volume: 0.65,
    error: null,
  };

  constructor() {
    if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
      const rawVol = window.localStorage.getItem(VOLUME_STORAGE_KEY);
      if (rawVol !== null) {
        const savedVol = Number(rawVol);
        if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) {
          this.volume = savedVol;
        }
      }
      this.snapshot = {
        ...this.snapshot,
        volume: this.volume,
      };
    }
  }

  private emit() {
    this.snapshot = {
      tracks: [...this.tracks],
      activeTrackId: this.activeTrackId,
      isPlaying: this.isPlaying,
      volume: this.volume,
      error: this.error,
    };
    this.listeners.forEach((fn) => fn());
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): MusicPlayerSnapshot {
    return this.snapshot;
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (this.audio) return this.audio;

    const el = new Audio();
    el.preload = 'auto';
    el.volume = this.volume;
    el.loop = true;

    el.addEventListener('ended', () => {
      // Single track relies on native el.loop = true; multi-track cycles endlessly
      if (this.tracks.length > 1) {
        this.advancingPlaylist = true;
        void this.nextTrack().finally(() => {
          this.advancingPlaylist = false;
        });
      } else if (el.loop && this.isPlaying) {
        el.currentTime = 0;
        void el.play().catch(() => undefined);
      }
    });

    el.addEventListener('play', () => {
      this.isPlaying = true;
      this.emit();
    });

    el.addEventListener('pause', () => {
      if (this.advancingPlaylist) return;
      this.isPlaying = false;
      this.emit();
    });

    el.addEventListener('error', () => {
      if (!el.getAttribute('src')) return;
      this.isPlaying = false;
      this.error = 'Unable to decode this audio file. Please try another MP3.';
      this.emit();
    });

    this.audio = el;
    return el;
  }

  public init(): Promise<void> {
    if (this.initialized) return Promise.resolve();
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const stored = await readAllSongsFromDb();
      this.initialized = true;
      if (stored.length === 0) return;

      const savedActiveId =
        typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function'
          ? window.localStorage.getItem(ACTIVE_TRACK_STORAGE_KEY)
          : null;

      stored.forEach((rec) => {
        if (!this.urlsById.has(rec.id)) {
          const url = URL.createObjectURL(rec.blob);
          this.urlsById.set(rec.id, url);
          this.tracks.push({
            id: rec.id,
            name: rec.name,
            size: rec.size,
            addedAt: rec.addedAt,
          });
        }
      });

      const preferred =
        this.activeTrackId ??
        this.tracks.find((t) => t.id === savedActiveId)?.id ??
        this.tracks[0]?.id ??
        null;
      this.activeTrackId = preferred;

      const el = this.ensureAudio();
      if (el && preferred && !el.getAttribute('src')) {
        el.src = this.urlsById.get(preferred) ?? '';
        el.loop = this.tracks.length <= 1;
      }
      this.emit();
    })().finally(() => {
      this.initPromise = null;
    });

    return this.initPromise;
  }

  public async uploadSongs(files: FileList | File[]): Promise<void> {
    const fileList = Array.from(files);
    if (fileList.length === 0) return;
    await this.init();

    this.error = null;
    let firstAddedId: string | null = null;

    for (const file of fileList) {
      if (!isSupportedAudioFile(file)) {
        this.error = `"${file.name}" is not a supported audio file. Please upload .mp3 songs.`;
        continue;
      }
      if (file.size <= 0 || file.size > MAX_SONG_BYTES) {
        this.error = `"${file.name}" exceeds the 50 MB file limit.`;
        continue;
      }

      const id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `song-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const cleanName = file.name.replace(/\.[^.]+$/, '') || file.name;
      const record: StoredSongRecord = {
        id,
        name: cleanName,
        size: file.size,
        addedAt: Date.now(),
        blob: file,
      };

      const url = URL.createObjectURL(file);
      this.urlsById.set(id, url);
      this.tracks.push({
        id,
        name: cleanName,
        size: file.size,
        addedAt: record.addedAt,
      });

      await saveSongToDb(record);
      if (!firstAddedId) firstAddedId = id;
    }

    if (firstAddedId) {
      await this.selectTrack(firstAddedId, true);
    } else {
      this.emit();
    }
  }

  public async selectTrack(id: string, autoPlay = true): Promise<void> {
    const targetUrl = this.urlsById.get(id);
    if (!targetUrl) return;

    this.activeTrackId = id;
    this.error = null;
    if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem(ACTIVE_TRACK_STORAGE_KEY, id);
    }

    const el = this.ensureAudio();
    if (!el) {
      this.isPlaying = autoPlay;
      this.emit();
      return;
    }

    el.src = targetUrl;
    el.currentTime = 0;
    el.loop = this.tracks.length <= 1;
    el.volume = this.volume;

    if (autoPlay) {
      try {
        await el.play();
        this.isPlaying = true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        this.isPlaying = false;
        this.error = 'Press play to start listening to your uploaded song.';
      }
    }
    this.emit();
  }

  public async nextTrack(): Promise<void> {
    if (this.tracks.length === 0) return;
    const idx = this.tracks.findIndex((t) => t.id === this.activeTrackId);
    const nextIdx = idx < 0 ? 0 : (idx + 1) % this.tracks.length;
    await this.selectTrack(this.tracks[nextIdx].id, true);
  }

  public async removeTrack(id: string): Promise<void> {
    const idx = this.tracks.findIndex((t) => t.id === id);
    if (idx < 0) return;

    const wasActive = this.activeTrackId === id;
    const wasPlaying = this.isPlaying;

    this.tracks = this.tracks.filter((t) => t.id !== id);
    const oldUrl = this.urlsById.get(id);
    if (oldUrl) {
      URL.revokeObjectURL(oldUrl);
      this.urlsById.delete(id);
    }
    await deleteSongFromDb(id);

    const el = this.audio;
    if (this.tracks.length === 0) {
      this.activeTrackId = null;
      this.isPlaying = false;
      if (el) {
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
      if (typeof window !== 'undefined' && typeof window.localStorage?.removeItem === 'function') {
        window.localStorage.removeItem(ACTIVE_TRACK_STORAGE_KEY);
      }
      this.emit();
      return;
    }

    if (el) {
      el.loop = this.tracks.length <= 1;
    }

    if (wasActive) {
      const replacement = this.tracks[Math.min(idx, this.tracks.length - 1)];
      await this.selectTrack(replacement.id, wasPlaying);
    } else {
      this.emit();
    }
  }

  public setVolume(next: number): void {
    const clamped = Math.max(0, Math.min(1, next));
    this.volume = clamped;
    if (this.audio) {
      this.audio.volume = clamped;
    }
    if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    }
    this.emit();
  }

  public async start(): Promise<void> {
    if (this.tracks.length === 0) {
      this.isPlaying = false;
      this.emit();
      return;
    }

    const el = this.ensureAudio();
    const targetId = this.activeTrackId ?? this.tracks[0]?.id ?? null;
    if (!targetId) return;

    if (!el) {
      this.activeTrackId = targetId;
      this.isPlaying = true;
      this.emit();
      return;
    }

    if (!el.src || this.activeTrackId !== targetId) {
      await this.selectTrack(targetId, true);
      return;
    }

    el.loop = this.tracks.length <= 1;
    try {
      await el.play();
      this.isPlaying = true;
      this.error = null;
    } catch {
      this.isPlaying = false;
      this.error = 'Press play to resume your uploaded song.';
    }
    this.emit();
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.audio) {
      this.audio.pause();
    }
    this.emit();
  }

  public toggle(): boolean {
    if (this.tracks.length === 0) {
      this.isPlaying = false;
      this.emit();
      return false;
    }
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    void this.start();
    return true;
  }

  public getPlaying(): boolean {
    return this.isPlaying;
  }

  // Built-in procedural rain synth disabled cleanly.
  public setRainLevel(_amount: number): void {
    void _amount;
  }
}

export const ambientAudio = new AmbientCityAudio();
