import * as THREE from 'three';

export interface CityTextureSet {
  cobbleMap: THREE.CanvasTexture;
  masonryMap: THREE.CanvasTexture;
  plasterMap: THREE.CanvasTexture;
  clapboardMap: THREE.CanvasTexture;
  awningStripeMap: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  waterRipplesMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvasTexture(
  size: number,
  repeatX: number,
  repeatY: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-contrast neutral architectural surface textures in-memory.
 * Base values stay in the 140-235 luminance band so Three.js material color
 * multiplication (`color * map`) preserves stone, mortar, shingle, and plaster detail.
 */
export function createCityTextureSet(): CityTextureSet | null {
  if (typeof document === 'undefined') return null;

  try {
    const probe = document.createElement('canvas');
    if (!probe.getContext || !probe.getContext('2d')) return null;
  } catch {
    return null;
  }

  const cobbleMap = makeCanvasTexture(256, 10, 10, (ctx, s) => {
    // Clean mortar joints
    ctx.fillStyle = '#6A7682';
    ctx.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 8;
    const cw = s / cols;
    const ch = s / rows;
    for (let r = 0; r < rows; r += 1) {
      const offset = r % 2 === 0 ? 0 : cw * 0.5;
      for (let c = -1; c <= cols; c += 1) {
        const shade = ((r * 7 + (c + 2) * 13) % 5) * 11;
        ctx.fillStyle = `rgb(${150 + shade}, ${160 + shade}, ${170 + shade})`;
        ctx.fillRect(c * cw + offset + 2, r * ch + 2, cw - 4, ch - 4);
        ctx.fillStyle = 'rgba(255, 240, 210, 0.16)';
        ctx.fillRect(c * cw + offset + 3, r * ch + 3, cw - 6, 3);
      }
    }
  });

  const masonryMap = makeCanvasTexture(256, 12, 2, (ctx, s) => {
    ctx.fillStyle = '#5D6872';
    ctx.fillRect(0, 0, s, s);
    const rows = 4;
    const cols = 6;
    const bw = s / cols;
    const bh = s / rows;
    for (let r = 0; r < rows; r += 1) {
      const shift = r % 2 === 0 ? 0 : bw * 0.5;
      for (let c = -1; c <= cols; c += 1) {
        const v = ((r * 11 + (c + 3) * 17) % 4) * 14;
        ctx.fillStyle = `rgb(${145 + v}, ${156 + v}, ${166 + v})`;
        ctx.fillRect(c * bw + shift + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
  });

  const plasterMap = makeCanvasTexture(256, 2, 2, (ctx, s) => {
    // Clean fine-grain architectural stucco & dressed limestone texture
    ctx.fillStyle = '#F7F4EE';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i += 1) {
      const x = (i * 73) % s;
      const y = (i * 139) % s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(140, 128, 108, 0.065)' : 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(x, y, 2, 2);
    }
    // Subtle dressed ashlar masonry horizontal courses
    ctx.fillStyle = 'rgba(130, 120, 104, 0.08)';
    for (let y = 32; y < s; y += 64) {
      ctx.fillRect(0, y, s, 1.5);
    }
  });

  const clapboardMap = makeCanvasTexture(256, 2, 3, (ctx, s) => {
    ctx.fillStyle = '#F6F4EF';
    ctx.fillRect(0, 0, s, s);
    const slats = 14;
    const h = s / slats;
    for (let i = 0; i < slats; i += 1) {
      const y = i * h;
      ctx.fillStyle = 'rgba(120, 128, 138, 0.22)';
      ctx.fillRect(0, y + h - 2.2, s, 2.2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(0, y, s, 1.5);
    }
  });

  const awningStripeMap = makeCanvasTexture(256, 4, 1, (ctx, s) => {
    const stripes = 8;
    const sw = s / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#EE879E' : '#FAF7F2';
      ctx.fillRect(i * sw, 0, sw, s);
    }
  });

  const roofTileMap = makeCanvasTexture(256, 4, 4, (ctx, s) => {
    ctx.fillStyle = '#B8C4D4';
    ctx.fillRect(0, 0, s, s);
    const rows = 10;
    const cols = 10;
    const tw = s / cols;
    const th = s / rows;
    for (let r = 0; r < rows; r += 1) {
      const off = r % 2 === 0 ? 0 : tw * 0.5;
      for (let c = -1; c <= cols; c += 1) {
        const lum = ((r * 5 + (c + 2) * 9) % 4) * 10;
        ctx.fillStyle = `rgb(${194 + lum}, ${204 + lum}, ${216 + lum})`;
        ctx.fillRect(c * tw + off + 1, r * th + 1, tw - 2, th - 2);
        ctx.fillStyle = 'rgba(255, 252, 246, 0.25)';
        ctx.fillRect(c * tw + off + 1, r * th + th - 2.5, tw - 2, 1.8);
      }
    }
  });

  const waterRipplesMap = makeCanvasTexture(256, 3, 3, (ctx, s) => {
    ctx.fillStyle = '#2B7D9E';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(180, 232, 248, 0.38)';
    ctx.lineWidth = 2;
    for (let y = 16; y < s; y += 28) {
      ctx.beginPath();
      for (let x = 0; x <= s; x += 16) {
        const dy = Math.sin((x / s) * Math.PI * 4 + y) * 3.5;
        if (x === 0) ctx.moveTo(x, y + dy);
        else ctx.lineTo(x, y + dy);
      }
      ctx.stroke();
    }
  });

  return {
    cobbleMap,
    masonryMap,
    plasterMap,
    clapboardMap,
    awningStripeMap,
    roofTileMap,
    waterRipplesMap,
    dispose: () => {
      cobbleMap.dispose();
      masonryMap.dispose();
      plasterMap.dispose();
      clapboardMap.dispose();
      awningStripeMap.dispose();
      roofTileMap.dispose();
      waterRipplesMap.dispose();
    },
  };
}

let sharedCityTextureSet: CityTextureSet | null = null;
let sharedCityTextureRefs = 0;

/**
 * Ref-counted shared city procedural texture cache so scene layers never generate
 * duplicate 256px CanvasTexture sets and only dispose when the last consumer unmounts.
 */
export function acquireSharedCityTextureSet(): {
  textures: CityTextureSet | null;
  release: () => void;
} {
  if (!sharedCityTextureSet) {
    sharedCityTextureSet = createCityTextureSet();
  }
  sharedCityTextureRefs += 1;
  let released = false;
  return {
    textures: sharedCityTextureSet,
    release: () => {
      if (released) return;
      released = true;
      sharedCityTextureRefs = Math.max(0, sharedCityTextureRefs - 1);
      if (sharedCityTextureRefs === 0 && sharedCityTextureSet) {
        sharedCityTextureSet.dispose();
        sharedCityTextureSet = null;
      }
    },
  };
}
