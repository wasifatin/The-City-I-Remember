import { useEffect, useMemo, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getAssetEntry } from '@/config/assetManifest';
import { hasGeneratedAsset } from '@/config/generatedAssets';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import { getSharedKtx2Loader } from '@/components/city/gltfLoader';

export type PbrTextureAssetId =
  | 'tex-brick'
  | 'tex-plaster'
  | 'tex-roof-tiles'
  | 'tex-cobblestone'
  | 'tex-grass'
  | 'tex-asphalt'
  | 'tex-sand'
  | 'tex-wood'
  | 'tex-metal'
  | 'tex-rock'
  | 'tex-water-normal';

export interface LoadedPbrMapSet {
  color: THREE.Texture | null;
  normal: THREE.Texture | null;
  roughness: THREE.Texture | null;
  ao: THREE.Texture | null;
  displacement: THREE.Texture | null;
}

export interface UsePbrMaterialOptions {
  /** Use MeshPhysicalMaterial (for wet cobblestone, glass, car paint). */
  physical?: boolean;
  /** Base tint color multiplied against the albedo texture. */
  color?: string;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  repeat?: [number, number];
  /** Override UV mapping with world-space XZ tiling (ideal for ground decks & lawns). */
  worldSpaceUv?: boolean;
  /** Scale factor applied to world XZ coordinates when worldSpaceUv is enabled. */
  worldUvScale?: number;
  /** Add low-frequency value noise variation to break visible tiling repetition. */
  macroNoise?: boolean;
  /** Macro variation strength (0.04–0.15). */
  macroStrength?: number;
  normalScale?: number;
  aoMapIntensity?: number;
  envMapIntensity?: number;
  polygonOffset?: boolean;
  polygonOffsetFactor?: number;
  polygonOffsetUnits?: number;
  /** Skip attaching roughnessMap when a matte surface asset carries overly glossy values. */
  skipRoughnessMap?: boolean;
  /** Skip loading when disabled dynamically (e.g. mobile/low-end override). */
  enabled?: boolean;
}

const MAX_ANISOTROPY = 8;

const warnedTextureIds = new Set<string>();
const probeCache = new Map<string, boolean>();
const probeInFlight = new Map<string, Promise<boolean>>();
const mapSetCache = new Map<string, LoadedPbrMapSet | null>();
const mapSetInFlight = new Map<string, Promise<LoadedPbrMapSet | null>>();

let sharedTextureLoader: THREE.TextureLoader | null = null;

function warnTextureOnce(assetId: string, message: string) {
  if (warnedTextureIds.has(assetId)) return;
  warnedTextureIds.add(assetId);
  console.warn(`[pbrMaterials:${assetId}] ${message}`);
}

function getTextureLoader(): THREE.TextureLoader {
  if (!sharedTextureLoader) {
    sharedTextureLoader = new THREE.TextureLoader();
  }
  return sharedTextureLoader;
}

export function configurePbrTexture(
  tex: THREE.Texture,
  opts: { isColor: boolean; repeat?: [number, number]; maxAnisotropy?: number }
): THREE.Texture {
  tex.colorSpace = opts.isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const [rx, ry] = opts.repeat ?? [2, 2];
  tex.repeat.set(rx, ry);
  const supported = opts.maxAnisotropy ?? MAX_ANISOTROPY;
  tex.anisotropy = Math.max(1, Math.min(MAX_ANISOTROPY, supported));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Probes a texture URL to reject 404s and Vite/Vercel HTML SPA fallback responses
 * before invoking TextureLoader/KTX2Loader. Cached per URL.
 */
export async function probeTextureUrl(
  url: string,
  assetId: string,
  opts: { quiet?: boolean } = {}
): Promise<boolean> {
  if (probeCache.has(url)) return probeCache.get(url) ?? false;
  if (probeInFlight.has(url)) return probeInFlight.get(url)!;

  const task = (async () => {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-15' },
      });
      if (!res.ok) {
        probeCache.set(url, false);
        if (!opts.quiet) {
          warnTextureOnce(assetId, `Texture missing (${res.status}) at ${url}; using bump fallback.`);
        }
        return false;
      }
      const ct = (res.headers.get('content-type') ?? '').toLowerCase();
      if (ct.includes('text/html')) {
        probeCache.set(url, false);
        if (!opts.quiet) {
          warnTextureOnce(assetId, `No texture file at ${url} (HTML fallback); using bump fallback.`);
        }
        return false;
      }
      const buf = await res.arrayBuffer();
      const valid = buf.byteLength >= 4;
      probeCache.set(url, valid);
      if (!valid && !opts.quiet) {
        warnTextureOnce(assetId, `Empty texture at ${url}; using bump fallback.`);
      }
      return valid;
    } catch {
      probeCache.set(url, false);
      if (!opts.quiet) {
        warnTextureOnce(assetId, `Unable to fetch ${url}; using bump fallback.`);
      }
      return false;
    } finally {
      probeInFlight.delete(url);
    }
  })();

  probeInFlight.set(url, task);
  return task;
}

async function loadTextureFile(
  gl: THREE.WebGLRenderer,
  url: string,
  isColor: boolean,
  repeat: [number, number]
): Promise<THREE.Texture | null> {
  const maxAniso = gl.capabilities?.getMaxAnisotropy?.() ?? MAX_ANISOTROPY;
  if (url.toLowerCase().endsWith('.ktx2')) {
    const ktx2 = getSharedKtx2Loader(gl);
    if (!ktx2) return null;
    try {
      const tex = await ktx2.loadAsync(url);
      return configurePbrTexture(tex, { isColor, repeat, maxAnisotropy: maxAniso });
    } catch {
      return null;
    }
  }
  try {
    const tex = await getTextureLoader().loadAsync(url);
    return configurePbrTexture(tex, { isColor, repeat, maxAnisotropy: maxAniso });
  } catch {
    return null;
  }
}

async function resolveChannel(
  gl: THREE.WebGLRenderer,
  assetId: string,
  ktx2Url: string | undefined,
  fallbackExt: 'webp' | 'png' | 'jpg',
  isColor: boolean,
  repeat: [number, number]
): Promise<THREE.Texture | null> {
  if (!ktx2Url) return null;
  const isTestEnv = import.meta.env.MODE === 'test';
  const fallbackUrl = ktx2Url.replace(/\.ktx2$/i, `.${fallbackExt}`);

  // In production browser runtime, check our build-time asset manifest first so we never
  // fire doomed .ktx2 HTTP requests against SPA catch-all rewrites when .webp exists.
  if (!isTestEnv && !hasGeneratedAsset(ktx2Url)) {
    if (fallbackUrl !== ktx2Url && hasGeneratedAsset(fallbackUrl)) {
      return loadTextureFile(gl, fallbackUrl, isColor, repeat);
    }
    return null;
  }

  if (await probeTextureUrl(ktx2Url, assetId, { quiet: true })) {
    const loaded = await loadTextureFile(gl, ktx2Url, isColor, repeat);
    if (loaded) return loaded;
  }
  if (fallbackUrl !== ktx2Url && (await probeTextureUrl(fallbackUrl, assetId, { quiet: true }))) {
    return loadTextureFile(gl, fallbackUrl, isColor, repeat);
  }
  return null;
}

export async function loadPbrMapSet(
  gl: THREE.WebGLRenderer,
  id: PbrTextureAssetId,
  repeatOverride?: [number, number],
  opts: { prefer1k?: boolean } = {}
): Promise<LoadedPbrMapSet | null> {
  const entry = getAssetEntry(id);
  const repeat: [number, number] = repeatOverride ?? entry.repeat ?? [2, 2];
  const resTag = opts.prefer1k ? '1k' : '2k';
  const key = `${id}:${repeat[0]}x${repeat[1]}:${resTag}`;
  if (mapSetCache.has(key)) return mapSetCache.get(key) ?? null;
  if (mapSetInFlight.has(key)) return mapSetInFlight.get(key)!;

  const task = (async () => {
    const maps = entry.maps ?? { color: entry.path };
    const ext = maps.fallbackExtension ?? 'webp';
    const isTestEnv = import.meta.env.MODE === 'test';
    const pickPath = (url?: string) =>
      opts.prefer1k && url ? url.replace(/\.ktx2$/i, '-1k.ktx2') : url;

    const loadMaybe1k = async (url: string | undefined, isColor: boolean) => {
      if (!url) return null;
      if (opts.prefer1k && url.toLowerCase().endsWith('.ktx2')) {
        const ktx1k = pickPath(url);
        const webp1k = ktx1k?.replace(/\.ktx2$/i, `.${ext}`);
        if (isTestEnv || hasGeneratedAsset(ktx1k) || hasGeneratedAsset(webp1k)) {
          const res1k = await resolveChannel(gl, id, ktx1k, ext, isColor, repeat);
          if (res1k) return res1k;
        }
      }
      return resolveChannel(gl, id, url, ext, isColor, repeat);
    };

    const [color, normal, roughness, ao, displacement] = await Promise.all([
      loadMaybe1k(maps.color, true),
      loadMaybe1k(maps.normal, false),
      loadMaybe1k(maps.roughness, false),
      loadMaybe1k(maps.ao, false),
      loadMaybe1k(maps.displacement, false),
    ]);

    if (!color && !normal && !roughness && !ao && !displacement) {
      warnTextureOnce(
        id,
        `No PBR maps found in /assets/textures/${id.replace(/^tex-/, '')}/; keeping procedural bump fallback.`
      );
      mapSetCache.set(key, null);
      return null;
    }

    const set: LoadedPbrMapSet = { color, normal, roughness, ao, displacement };
    mapSetCache.set(key, set);
    return set;
  })().finally(() => {
    mapSetInFlight.delete(key);
  });

  mapSetInFlight.set(key, task);
  return task;
}

function applySurfaceDetailShader(
  material: THREE.MeshStandardMaterial,
  opts: { worldSpaceUv: boolean; worldUvScale: number; macroNoise: boolean; macroStrength: number }
) {
  if (!opts.worldSpaceUv && !opts.macroNoise) return;
  const cacheKey = `pbr-detail:${opts.worldSpaceUv ? opts.worldUvScale.toFixed(3) : 'uv'}:${opts.macroNoise ? opts.macroStrength.toFixed(3) : 'flat'}`;
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWorldUvScale = { value: opts.worldUvScale };
    shader.uniforms.uMacroStrength = { value: opts.macroStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPbrWorldPos;${opts.worldSpaceUv ? '\nuniform float uWorldUvScale;' : ''}`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 pbrWp = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  pbrWp = batchingMatrix * pbrWp;
#endif
#ifdef USE_INSTANCING
  pbrWp = instanceMatrix * pbrWp;
#endif
pbrWp = modelMatrix * pbrWp;
vPbrWorldPos = pbrWp.xyz;${
          opts.worldSpaceUv
            ? `
vec2 pbrWorldUv = vPbrWorldPos.xz * uWorldUvScale;
#ifdef USE_MAP
  vMapUv = pbrWorldUv;
#endif
#ifdef USE_NORMALMAP
  vNormalMapUv = pbrWorldUv;
#endif
#ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv = pbrWorldUv;
#endif
#ifdef USE_AOMAP
  vAoMapUv = pbrWorldUv;
#endif`
            : ''
        }`
      );

    if (opts.macroNoise) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vPbrWorldPos;
uniform float uMacroStrength;
float pbrHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float pbrNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(pbrHash(i), pbrHash(i + vec2(1.0, 0.0)), f.x),
    mix(pbrHash(i + vec2(0.0, 1.0)), pbrHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
float pbrMacro = pbrNoise(vPbrWorldPos.xz * 0.14) * 0.65 + pbrNoise(vPbrWorldPos.xz * 0.43) * 0.35;
diffuseColor.rgb *= mix(1.0 - uMacroStrength, 1.0 + uMacroStrength, pbrMacro);`
        );
    }
  };
}

/**
 * Loads a PBR material set from public/assets/textures/<name>/ when quality tier
 * is "realistic". Returns null when tier is "standard" or textures are absent
 * so callers keep their existing procedural/bump-map material with zero errors.
 */
export function usePbrMaterial(
  id: PbrTextureAssetId,
  opts: UsePbrMaterialOptions = {}
): THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null {
  const { gl } = useThree();
  const perf = usePerformanceProfile();
  const active = perf.spec.enablePbrTextures && (opts.enabled ?? true);
  const prefer1k = perf.spec.prefer1kTextures;
  const maxAniso = perf.spec.maxTextureAnisotropy;
  const [maps, setMaps] = useState<LoadedPbrMapSet | null>(null);
  const repeatKey = `${opts.repeat?.[0] ?? ''}:${opts.repeat?.[1] ?? ''}`;

  useEffect(() => {
    if (!active) {
      setMaps(null);
      return;
    }
    let alive = true;
    void loadPbrMapSet(gl, id, opts.repeat, { prefer1k }).then((loaded) => {
      if (!alive || !loaded) {
        if (alive) setMaps(loaded);
        return;
      }
      // Adjust anisotropy dynamically for the active performance tier without re-fetching textures.
      const clampAniso = (t: THREE.Texture | null) => {
        if (!t) return;
        const nextAniso = Math.min(t.anisotropy || maxAniso, maxAniso);
        if (t.anisotropy !== nextAniso) {
          t.anisotropy = nextAniso;
          t.needsUpdate = true;
        }
      };
      clampAniso(loaded.color);
      clampAniso(loaded.normal);
      clampAniso(loaded.roughness);
      clampAniso(loaded.ao);
      clampAniso(loaded.displacement);
      setMaps(loaded);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, gl, id, repeatKey, prefer1k, maxAniso]);

  const material = useMemo(() => {
    if (!active || !maps) return null;
    const mat = opts.physical
      ? new THREE.MeshPhysicalMaterial({
          clearcoat: opts.clearcoat ?? 0.65,
          clearcoatRoughness: opts.clearcoatRoughness ?? 0.16,
        })
      : new THREE.MeshStandardMaterial();

    if (maps.color) mat.map = maps.color;
    if (maps.normal) {
      mat.normalMap = maps.normal;
      const ns = opts.normalScale ?? 1;
      mat.normalScale.set(ns, ns);
    }
    if (maps.roughness && !opts.skipRoughnessMap) mat.roughnessMap = maps.roughness;
    if (maps.ao) {
      mat.aoMap = maps.ao;
      mat.aoMapIntensity = opts.aoMapIntensity ?? 0.75;
    }
    if (opts.color) mat.color.set(opts.color);
    mat.roughness =
      maps.roughness && !opts.skipRoughnessMap ? (opts.roughness ?? 1) : (opts.roughness ?? 0.85);
    mat.metalness = opts.metalness ?? 0.05;
    mat.envMapIntensity = opts.envMapIntensity ?? 1;
    if (opts.polygonOffset) {
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = opts.polygonOffsetFactor ?? -1;
      mat.polygonOffsetUnits = opts.polygonOffsetUnits ?? -1;
    }

    applySurfaceDetailShader(mat, {
      worldSpaceUv: opts.worldSpaceUv ?? false,
      worldUvScale: opts.worldUvScale ?? 0.28,
      macroNoise: opts.macroNoise ?? false,
      macroStrength: opts.macroStrength ?? 0.08,
    });
    mat.needsUpdate = true;
    return mat;
    // Dynamic scalar/color updates are applied in the lightweight effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, maps, opts.physical, opts.skipRoughnessMap, opts.worldSpaceUv, opts.worldUvScale, opts.macroNoise, opts.macroStrength]);

  const matRef = useRef<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null>(null);
  matRef.current = material;

  useEffect(() => {
    const mat = matRef.current;
    if (!mat) return;
    if (opts.color) mat.color.set(opts.color);
    if (opts.roughness !== undefined) mat.roughness = opts.roughness;
    if (opts.metalness !== undefined) mat.metalness = opts.metalness;
    if (opts.envMapIntensity !== undefined) mat.envMapIntensity = opts.envMapIntensity;
    if (opts.physical && mat instanceof THREE.MeshPhysicalMaterial) {
      if (opts.clearcoat !== undefined) mat.clearcoat = opts.clearcoat;
      if (opts.clearcoatRoughness !== undefined) mat.clearcoatRoughness = opts.clearcoatRoughness;
    }
  }, [
    material,
    opts.color,
    opts.roughness,
    opts.metalness,
    opts.envMapIntensity,
    opts.physical,
    opts.clearcoat,
    opts.clearcoatRoughness,
  ]);

  useEffect(() => {
    return () => {
      material?.dispose();
    };
  }, [material]);

  return material;
}

export function resetPbrMaterialCaches() {
  warnedTextureIds.clear();
  probeCache.clear();
  probeInFlight.clear();
  mapSetCache.clear();
  mapSetInFlight.clear();
}
