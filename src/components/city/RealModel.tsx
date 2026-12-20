import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Detailed, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { getAssetEntry, type AssetId } from '@/config/assetManifest';
import { useQualityTier } from '@/lib/qualityTier';

const DRACO_DECODER_PATH = '/assets/draco/gltf/';
const BASIS_TRANSCODER_PATH = '/assets/basis/';
const GLB_MAGIC = 0x46546c67; // "glTF" little-endian

export interface RealModelInstance {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  color?: string;
}

export interface RealModelProps {
  id: AssetId;
  fallback: React.ReactNode;
  castShadow?: boolean;
  receiveShadow?: boolean;
  instances?: RealModelInstance[];
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  lodDistance?: number;
  /** Force the lower LOD mesh (e.g. from overhead camera view). */
  useLowLod?: boolean;
  /** Enable vertex-shader wind sway and alpha-to-coverage for leaf-card vegetation. */
  windSway?: boolean;
  /** Freeze wind sway when user prefers reduced motion. */
  reducedMotion?: boolean;
  onReady?: (info: { height: number; radius: number }) => void;
}

const warnedAssets = new Set<string>();
const probeResultCache = new Map<string, boolean>();
const probeInFlight = new Map<string, Promise<boolean>>();
const failedUrls = new Set<string>();
const availabilityListeners = new Set<() => void>();

function markAssetFailed(url: string) {
  failedUrls.add(url);
  probeResultCache.set(url, false);
  availabilityListeners.forEach((listener) => listener());
}

let sharedKtx2Loader: KTX2Loader | null = null;
let sharedKtx2Renderer: THREE.WebGLRenderer | null = null;

function warnOnce(key: string, message: string, error?: unknown) {
  if (warnedAssets.has(key)) return;
  warnedAssets.add(key);
  if (error !== undefined) {
    console.warn(`[RealModel:${key}] ${message}`, error);
  } else {
    console.warn(`[RealModel:${key}] ${message}`);
  }
}

function getSharedKtx2Loader(gl: THREE.WebGLRenderer): KTX2Loader | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedKtx2Loader || sharedKtx2Renderer !== gl) {
      sharedKtx2Loader?.dispose();
      const loader = new KTX2Loader();
      loader.setTranscoderPath(BASIS_TRANSCODER_PATH);
      loader.detectSupport(gl);
      sharedKtx2Loader = loader;
      sharedKtx2Renderer = gl;
    }
    return sharedKtx2Loader;
  } catch (err) {
    warnOnce('ktx2-init', 'Could not initialize KTX2Loader; continuing without KTX2.', err);
    return null;
  }
}

/**
 * Verifies a model URL actually points to a glTF/GLB resource rather than an
 * SPA HTML fallback (HTTP 200 index.html on Vite/Vercel). Cached per URL.
 */
export async function probeModelUrl(
  url: string,
  assetId: string,
  opts: { quiet?: boolean } = {}
): Promise<boolean> {
  if (failedUrls.has(url)) return false;
  if (probeResultCache.has(url)) return probeResultCache.get(url) ?? false;
  if (probeInFlight.has(url)) return probeInFlight.get(url)!;

  const task = (async () => {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-15' },
      });
      if (!res.ok) {
        probeResultCache.set(url, false);
        if (!opts.quiet) {
          warnOnce(assetId, `Asset missing (${res.status}) at ${url}; using procedural fallback.`);
        }
        return false;
      }
      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      if (contentType.includes('text/html')) {
        probeResultCache.set(url, false);
        if (!opts.quiet) {
          warnOnce(assetId, `No model file at ${url} (received HTML fallback); using procedural fallback.`);
        }
        return false;
      }
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 4) {
        probeResultCache.set(url, false);
        if (!opts.quiet) {
          warnOnce(assetId, `Asset at ${url} is empty; using procedural fallback.`);
        }
        return false;
      }
      const view = new DataView(buf);
      const isBinaryGlb = view.getUint32(0, true) === GLB_MAGIC;
      const firstByte = view.getUint8(0);
      const isJsonGltf = url.toLowerCase().endsWith('.gltf') && (firstByte === 0x7b || firstByte === 0x20 || firstByte === 0x0a);
      if (!isBinaryGlb && !isJsonGltf) {
        probeResultCache.set(url, false);
        if (!opts.quiet) {
          warnOnce(assetId, `File at ${url} is not a valid GLB/glTF header; using procedural fallback.`);
        }
        return false;
      }
      probeResultCache.set(url, true);
      return true;
    } catch (err) {
      probeResultCache.set(url, false);
      if (!opts.quiet) {
        warnOnce(assetId, `Unable to fetch ${url}; using procedural fallback.`, err);
      }
      return false;
    } finally {
      probeInFlight.delete(url);
    }
  })();

  probeInFlight.set(url, task);
  return task;
}

export function resetRealModelCaches() {
  warnedAssets.clear();
  probeResultCache.clear();
  probeInFlight.clear();
  failedUrls.clear();
}

export interface NormalizedMetrics {
  scaleFactor: number;
  offset: [number, number, number];
  height: number;
  radius: number;
}

export function normalizeModelMetrics(
  box: THREE.Box3,
  opts: { scale: number; targetHeight?: number; groundOffset: number }
): NormalizedMetrics {
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const rawHeight = size.y > 1e-4 ? size.y : 1;
  const scaleFactor =
    opts.targetHeight && opts.targetHeight > 0
      ? (opts.targetHeight / rawHeight) * opts.scale
      : opts.scale;

  const offset: [number, number, number] = [
    -center.x * scaleFactor,
    -box.min.y * scaleFactor + opts.groundOffset,
    -center.z * scaleFactor,
  ];
  const radius = (Math.max(size.x, size.z) / 2) * scaleFactor;
  return { scaleFactor, offset, height: rawHeight * scaleFactor, radius };
}

function disposeClonedObject(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of mats) {
      // Textures stay owned by useGLTF's cache so sibling instances/LODs remain intact.
      mat.dispose();
    }
  });
}

function cloneMaterialWithEnv(
  mat: THREE.Material,
  envMapIntensity: number,
  windSway: boolean,
  windTimeUniform?: { value: number }
): THREE.Material {
  const cloned = mat.clone();
  if ('envMapIntensity' in cloned) {
    (cloned as THREE.MeshStandardMaterial).envMapIntensity = envMapIntensity;
  }
  if (windSway && cloned instanceof THREE.MeshStandardMaterial) {
    // Enable crisp leaf-card cutouts with alpha-to-coverage when the material carries alpha.
    if (cloned.alphaTest > 0 || cloned.transparent || cloned.alphaMap) {
      cloned.alphaTest = Math.max(cloned.alphaTest, 0.35);
      cloned.alphaToCoverage = true;
      cloned.transparent = false;
      cloned.side = THREE.DoubleSide;
    }
    if (windTimeUniform) {
      cloned.customProgramCacheKey = () => 'realmodel-wind-sway-v1';
      cloned.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = windTimeUniform;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float uWindTime;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
float windFactor = smoothstep(0.15, 1.4, position.y);
vec4 windWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  windWp = instanceMatrix * windWp;
#endif
float windPhase = windWp.x * 0.6 + windWp.z * 0.45;
transformed.x += sin(uWindTime * 1.45 + windPhase) * 0.045 * windFactor;
transformed.z += cos(uWindTime * 1.1 + windPhase * 0.8) * 0.03 * windFactor;`
          );
      };
    }
    cloned.needsUpdate = true;
  }
  return cloned;
}

interface ErrorBoundaryProps {
  assetId: string;
  url: string;
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ModelErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    markAssetFailed(this.props.url);
    warnOnce(
      this.props.assetId,
      `Failed to load ${this.props.url}; using procedural fallback.`,
      error
    );
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface LoadedModelProps {
  assetId: AssetId;
  url: string;
  castShadow: boolean;
  receiveShadow: boolean;
  instances?: RealModelInstance[];
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  windSway?: boolean;
  reducedMotion?: boolean;
  onReady?: (info: { height: number; radius: number }) => void;
}

const LoadedModelMesh: React.FC<LoadedModelProps> = ({
  assetId,
  url,
  castShadow,
  receiveShadow,
  instances,
  position,
  rotation,
  scale = 1,
  windSway = false,
  reducedMotion = false,
  onReady,
}) => {
  const { gl } = useThree();
  const entry = getAssetEntry(assetId);
  const windTimeRef = useRef({ value: 0 });
  const gltf = useGLTF(url, DRACO_DECODER_PATH, true, (loader) => {
    const ktx2 = getSharedKtx2Loader(gl);
    if (ktx2) {
      // three-stdlib GLTFLoader accepts the three KTX2Loader instance at runtime.
      loader.setKTX2Loader(ktx2 as unknown as Parameters<typeof loader.setKTX2Loader>[0]);
    }
  });

  useFrame((_, delta) => {
    if (windSway && !reducedMotion) {
      windTimeRef.current.value += Math.min(delta, 0.05);
    } else if (reducedMotion) {
      windTimeRef.current.value = 0;
    }
  });

  const normalized = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const meshes: THREE.Mesh[] = [];
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const metrics = normalizeModelMetrics(box, {
      scale: entry.scale * scale,
      targetHeight: entry.targetHeight,
      groundOffset: entry.groundOffset,
    });
    const envIntensity = entry.envMapIntensity ?? 1;

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry = mesh.geometry.clone();
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map((m) =>
              cloneMaterialWithEnv(m, envIntensity, windSway, windTimeRef.current)
            )
          : cloneMaterialWithEnv(mesh.material, envIntensity, windSway, windTimeRef.current);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        meshes.push(mesh);
      }
    });

    const parts = meshes.map((mesh) => {
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(mesh.matrixWorld);
      geo.scale(metrics.scaleFactor, metrics.scaleFactor, metrics.scaleFactor);
      geo.translate(metrics.offset[0], metrics.offset[1], metrics.offset[2]);
      const mat = Array.isArray(mesh.material)
        ? cloneMaterialWithEnv(mesh.material[0], envIntensity, windSway, windTimeRef.current)
        : cloneMaterialWithEnv(mesh.material, envIntensity, windSway, windTimeRef.current);
      return { geometry: geo, material: mat };
    });

    return { clone, metrics, parts };
  }, [gltf.scene, entry.scale, entry.targetHeight, entry.groundOffset, entry.envMapIntensity, scale, castShadow, receiveShadow, windSway]);

  useEffect(() => {
    onReady?.({ height: normalized.metrics.height, radius: normalized.metrics.radius });
  }, [normalized.metrics.height, normalized.metrics.radius, onReady]);

  useEffect(() => {
    return () => {
      disposeClonedObject(normalized.clone);
      for (const part of normalized.parts) {
        part.geometry.dispose();
        part.material.dispose();
      }
    };
  }, [normalized]);

  const instancedRefs = useRef<(THREE.InstancedMesh | null)[]>([]);

  useEffect(() => {
    if (!instances || instances.length === 0) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const rotOff = entry.rotationOffset;
    instancedRefs.current.forEach((mesh) => {
      if (!mesh) return;
      instances.forEach((inst, idx) => {
        dummy.position.set(inst.position[0], inst.position[1], inst.position[2]);
        const rx = (inst.rotation?.[0] ?? 0) + rotOff[0];
        const ry = (inst.rotation?.[1] ?? 0) + rotOff[1];
        const rz = (inst.rotation?.[2] ?? 0) + rotOff[2];
        dummy.rotation.set(rx, ry, rz);
        if (Array.isArray(inst.scale)) {
          dummy.scale.set(inst.scale[0], inst.scale[1], inst.scale[2]);
        } else {
          const s = inst.scale ?? 1;
          dummy.scale.set(s, s, s);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
        if (inst.color) {
          color.set(inst.color);
          mesh.setColorAt(idx, color);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [instances, entry.rotationOffset]);

  if (instances) {
    if (instances.length === 0) return null;
    return (
      <group>
        {normalized.parts.map((part, partIdx) => (
          <instancedMesh
            key={`${assetId}-inst-${partIdx}`}
            ref={(el) => {
              instancedRefs.current[partIdx] = el;
            }}
            args={[part.geometry, part.material, instances.length]}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />
        ))}
      </group>
    );
  }

  return (
    <group
      position={position}
      rotation={[
        (rotation?.[0] ?? 0) + entry.rotationOffset[0],
        (rotation?.[1] ?? 0) + entry.rotationOffset[1],
        (rotation?.[2] ?? 0) + entry.rotationOffset[2],
      ]}
    >
      <primitive
        object={normalized.clone}
        scale={normalized.metrics.scaleFactor}
        position={normalized.metrics.offset}
      />
    </group>
  );
};

/**
 * Checks whether a manifest model asset actually exists on disk under
 * "realistic" tier (cached, single warning per missing asset ID).
 */
export function useAssetAvailable(id: AssetId | null): {
  high: boolean;
  low: boolean;
  checked: boolean;
} {
  const { tier } = useQualityTier();
  const entry = id ? getAssetEntry(id) : null;
  const [availability, setAvailability] = useState<{
    high: boolean;
    low: boolean;
    checked: boolean;
  }>(() => ({
    high: entry ? (probeResultCache.get(entry.path) ?? false) : false,
    low: entry?.lod?.low ? (probeResultCache.get(entry.lod.low) ?? false) : false,
    checked:
      !entry ||
      (probeResultCache.has(entry.path) &&
        (!entry.lod?.low || probeResultCache.has(entry.lod.low))),
  }));

  useEffect(() => {
    if (!id || !entry || tier !== 'realistic' || entry.kind !== 'model') {
      setAvailability({ high: false, low: false, checked: true });
      return;
    }
    let alive = true;
    const syncFromCache = () => {
      if (!alive) return;
      const highOk = !failedUrls.has(entry.path) && (probeResultCache.get(entry.path) ?? false);
      const lowOk = entry.lod?.low
        ? !failedUrls.has(entry.lod.low) && (probeResultCache.get(entry.lod.low) ?? false)
        : false;
      setAvailability((prev) =>
        prev.high === highOk && prev.low === lowOk && prev.checked
          ? prev
          : { high: highOk, low: lowOk, checked: true }
      );
    };
    availabilityListeners.add(syncFromCache);
    const check = async () => {
      const high = await probeModelUrl(entry.path, id);
      const low = entry.lod?.low ? await probeModelUrl(entry.lod.low, id, { quiet: true }) : false;
      if (alive) setAvailability({ high, low, checked: true });
    };
    void check();
    return () => {
      alive = false;
      availabilityListeners.delete(syncFromCache);
    };
  }, [id, entry, tier]);

  return availability;
}

/**
 * Loads an optional real glTF/GLB asset declared in assetManifest.ts when
 * quality tier is "realistic". Safely renders `fallback` with zero spam if
 * the tier is "standard", the asset file is missing, still loading, or corrupt.
 */
export const RealModel: React.FC<RealModelProps> = ({
  id,
  fallback,
  castShadow = true,
  receiveShadow = true,
  instances,
  position,
  rotation,
  scale = 1,
  lodDistance = 26,
  useLowLod = false,
  windSway = false,
  reducedMotion = false,
  onReady,
}) => {
  const { tier } = useQualityTier();
  const entry = getAssetEntry(id);
  const availability = useAssetAvailable(tier === 'realistic' && entry.kind === 'model' ? id : null);

  if (tier !== 'realistic' || entry.kind !== 'model') {
    return <>{fallback}</>;
  }

  const canUseLow = availability.low && entry.lod?.low;
  const canUseHigh = availability.high;

  if (!availability.checked || (!canUseHigh && !canUseLow)) {
    return <>{fallback}</>;
  }

  if (useLowLod && canUseLow && entry.lod?.low) {
    return (
      <ModelErrorBoundary assetId={`${id}-lod1`} url={entry.lod.low} fallback={fallback}>
        <Suspense fallback={fallback}>
          <LoadedModelMesh
            assetId={id}
            url={entry.lod.low}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
            instances={instances}
            position={position}
            rotation={rotation}
            scale={scale}
            windSway={windSway}
            reducedMotion={reducedMotion}
            onReady={onReady}
          />
        </Suspense>
      </ModelErrorBoundary>
    );
  }

  if (!instances && canUseHigh && canUseLow && entry.lod?.low) {
    return (
      <ModelErrorBoundary assetId={id} url={entry.path} fallback={fallback}>
        <Suspense fallback={fallback}>
          <Detailed distances={[0, lodDistance]} position={position} rotation={rotation}>
            <LoadedModelMesh
              assetId={id}
              url={entry.path}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
              scale={scale}
              windSway={windSway}
              reducedMotion={reducedMotion}
              onReady={onReady}
            />
            <LoadedModelMesh
              assetId={id}
              url={entry.lod.low}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
              scale={scale}
              windSway={windSway}
              reducedMotion={reducedMotion}
            />
          </Detailed>
        </Suspense>
      </ModelErrorBoundary>
    );
  }

  const activeUrl = canUseHigh ? entry.path : entry.lod!.low!;
  return (
    <ModelErrorBoundary assetId={id} url={activeUrl} fallback={fallback}>
      <Suspense fallback={fallback}>
        <LoadedModelMesh
          assetId={id}
          url={activeUrl}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          instances={instances}
          position={position}
          rotation={rotation}
          scale={scale}
          windSway={windSway}
          reducedMotion={reducedMotion}
          onReady={onReady}
        />
      </Suspense>
    </ModelErrorBoundary>
  );
};
