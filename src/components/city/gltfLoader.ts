import overviewModels from '@/config/overviewModels.json';
import { createContext, use, useContext, useDeferredValue, useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import type { GLTF } from 'three-stdlib';

export const DRACO_DECODER_PATH = '/assets/draco/gltf/';
export const BASIS_TRANSCODER_PATH = '/assets/basis/';

// Point Drei's default Draco decoder path to self-hosted assets instead of gstatic CDN
// so offline caches and strict Content-Security-Policy environments never block decoding.
useGLTF.setDecoderPath(DRACO_DECODER_PATH);

let sharedKtx2Loader: KTX2Loader | null = null;
let sharedKtx2Gl: THREE.WebGLRenderer | null = null;
let ktx2InitFailed = false;

export function getSharedKtx2Loader(gl?: THREE.WebGLRenderer | null): KTX2Loader | null {
  if (ktx2InitFailed) return null;
  if (!gl || typeof WebAssembly === 'undefined') return sharedKtx2Loader;
  if (sharedKtx2Loader && sharedKtx2Gl === gl) return sharedKtx2Loader;

  try {
    sharedKtx2Loader?.dispose();
    const loader = new KTX2Loader();
    loader.setTranscoderPath(BASIS_TRANSCODER_PATH);
    loader.detectSupport(gl);
    sharedKtx2Loader = loader;
    sharedKtx2Gl = gl;
    return sharedKtx2Loader;
  } catch {
    ktx2InitFailed = true;
    return null;
  }
}

export function applyCityGltfExtensions(
  loader: { setKTX2Loader?: (ktx2: unknown) => unknown },
  gl?: THREE.WebGLRenderer | null
) {
  const ktx2 = getSharedKtx2Loader(gl);
  if (ktx2 && typeof loader.setKTX2Loader === 'function') {
    loader.setKTX2Loader(ktx2);
  }
}

/**
 * Drop-in replacement for Drei's `useGLTF` configured for local self-hosted
 * Draco, Meshopt, and KTX2 decoders with zero external CDN requests.
 */
export const OverviewGeometry = createContext(false);
const variants = new Set(overviewModels);

// Stagger cold loads so texture uploads, rig creation and shader compilation
// don't all land on the same frame. Instances share one slot per URL.
const scheduled = new Map<string, Promise<void>>();
const pending: Array<() => void> = [];
let running = false;
function releaseNext() {
  pending.shift()?.();
  running = pending.length > 0;
  if (running) requestAnimationFrame(releaseNext);
}

function modelSlot(url: string) {
  let slot = scheduled.get(url);
  if (!slot) {
    slot = new Promise<void>(resolve => pending.push(resolve));
    scheduled.set(url, slot);
    if (!running) {
      running = true;
      requestAnimationFrame(releaseNext);
    }
  }
  return slot;
}

export function useCityGLTF(source: string): GLTF {
  const distant = useContext(OverviewGeometry);
  // Keep the last complete model visible until the next detail level is ready.
  const url = useDeferredValue(distant && variants.has(source)
    ? source.replace('/assets/models/', '/overview/')
    : source);
  use(modelSlot(url));
  const gl = useThree((state) => state.gl);
  return useGLTF(url, DRACO_DECODER_PATH, true, (loader) => {
    applyCityGltfExtensions(
      loader as unknown as { setKTX2Loader?: (ktx2: unknown) => unknown },
      gl
    );
  }) as unknown as GLTF;
}

export function preloadCityGLTF(url: string): void {
  useGLTF.preload(url, DRACO_DECODER_PATH, true, (loader) => {
    applyCityGltfExtensions(
      loader as unknown as { setKTX2Loader?: (ktx2: unknown) => unknown },
      null
    );
  });
}

/**
 * Clones a loaded GLTF scene safely without mutating cached shared materials.
 */
export function useClonedGltfScene(
  gltf: GLTF,
  configure?: (clone: THREE.Object3D) => void
): THREE.Object3D {
  const cloned = useMemo(() => {
    const copy = gltf.scene.clone(true);
    configure?.(copy);
    return copy;
    // configure is intentionally caller-defined at call site when static
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData?.ownsClonedMaterial) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m?.dispose?.());
          } else {
            obj.material?.dispose?.();
          }
        }
      });
    };
  }, [cloned]);

  return cloned;
}
