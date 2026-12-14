const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface ProcessedMemoryImage {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  exifStripped: true;
}

/**
 * Validates file type (JPG/PNG/WebP) and size (<= 5 MB), then re-encodes via
 * an HTML Canvas to WebP. Re-encoding on canvas strips all EXIF metadata
 * (including GPS location, device model, and camera timestamps).
 */
export async function processMemoryPhotograph(
  file: File,
  onProgress?: (percent: number) => void
): Promise<ProcessedMemoryImage> {
  onProgress?.(15);

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Please choose a JPG, PNG, or WebP photograph, drawing, or scanned letter.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('That file is over 5 MB. Please choose a smaller photograph.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not open that image file.'));
      el.src = objectUrl;
    });

    onProgress?.(45);

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is unavailable in this browser.');
    }

    ctx.drawImage(img, 0, 0, width, height);
    onProgress?.(75);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Unable to compress image.'))),
        'image/webp',
        0.82
      );
    });

    const dataUrl = canvas.toDataURL('image/webp', 0.82);
    onProgress?.(100);

    return {
      blob,
      dataUrl,
      width,
      height,
      exifStripped: true,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
