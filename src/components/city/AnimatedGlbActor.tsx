import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { getAssetEntry, type AssetId } from '@/config/assetManifest';
import {
  ModelErrorBoundary,
  normalizeModelMetrics,
  useAssetAvailable,
} from '@/components/city/RealModel';
import { useQualityTier } from '@/lib/qualityTier';

const DRACO_DECODER_PATH = '/assets/draco/gltf/';
const BASIS_TRANSCODER_PATH = '/assets/basis/';

export const MAX_ANIMATED_CITIZENS = 40;
export const MAX_ANIMATED_DISTANCE = 36;

export type RigClipIntent = 'idle' | 'walk' | 'run' | 'talk' | 'fly' | 'wave';

const CLIP_PATTERNS: Record<RigClipIntent, RegExp> = {
  idle: /idle|stand|breath|rest/i,
  walk: /walk|stroll|trot|march/i,
  run: /run|sprint|jog|gallop/i,
  talk: /talk|chat|speak|converse/i,
  fly: /fly|flap|scatter|glide|soar/i,
  wave: /wave|greet|hello/i,
};

export function findBestClip(
  clips: THREE.AnimationClip[],
  intent: RigClipIntent
): THREE.AnimationClip | null {
  if (clips.length === 0) return null;
  const match = clips.find((c) => CLIP_PATTERNS[intent].test(c.name));
  if (match) return match;
  if (intent === 'run') return clips.find((c) => CLIP_PATTERNS.walk.test(c.name)) ?? clips[0];
  if (intent === 'talk' || intent === 'wave') {
    return clips.find((c) => CLIP_PATTERNS.idle.test(c.name)) ?? clips[0];
  }
  if (intent === 'fly') return clips.find((c) => CLIP_PATTERNS.walk.test(c.name)) ?? clips[0];
  return clips[0];
}

export function shouldUseAnimatedRig(opts: {
  isRealistic: boolean;
  hasAsset: boolean;
  index: number;
  distanceToCamera: number;
  cap?: number;
  maxDistance?: number;
}): boolean {
  if (!opts.isRealistic || !opts.hasAsset) return false;
  if (opts.index >= (opts.cap ?? MAX_ANIMATED_CITIZENS)) return false;
  if (opts.distanceToCamera > (opts.maxDistance ?? MAX_ANIMATED_DISTANCE)) return false;
  return true;
}

let sharedKtx2: KTX2Loader | null = null;
let sharedKtx2Gl: THREE.WebGLRenderer | null = null;

function getKtx2(gl: THREE.WebGLRenderer): KTX2Loader | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedKtx2 || sharedKtx2Gl !== gl) {
      sharedKtx2?.dispose();
      const loader = new KTX2Loader();
      loader.setTranscoderPath(BASIS_TRANSCODER_PATH);
      loader.detectSupport(gl);
      sharedKtx2 = loader;
      sharedKtx2Gl = gl;
    }
    return sharedKtx2;
  } catch {
    return null;
  }
}

interface InnerRigProps {
  id: AssetId;
  url: string;
  activeClip: RigClipIntent;
  timeScale?: number;
  reducedMotion?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  scale?: number;
  sharedMixers?: React.MutableRefObject<Set<THREE.AnimationMixer>>;
}

const LoadedSkinnedRig: React.FC<InnerRigProps> = ({
  id,
  url,
  activeClip,
  timeScale = 1,
  reducedMotion = false,
  castShadow = true,
  receiveShadow = true,
  scale = 1,
  sharedMixers,
}) => {
  const { gl } = useThree();
  const entry = getAssetEntry(id);
  const gltf = useGLTF(url, DRACO_DECODER_PATH, true, (loader) => {
    const ktx2 = getKtx2(gl);
    if (ktx2) {
      loader.setKTX2Loader(ktx2 as unknown as Parameters<typeof loader.setKTX2Loader>[0]);
    }
  });

  const rig = useMemo(() => {
    const clonedRoot = SkeletonUtils.clone(gltf.scene);
    clonedRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clonedRoot);
    const metrics = normalizeModelMetrics(box, {
      scale: entry.scale * scale,
      targetHeight: entry.targetHeight,
      groundOffset: entry.groundOffset,
    });
    const envIntensity = entry.envMapIntensity ?? 1;
    clonedRoot.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map((m) => {
              const c = m.clone();
              if ('envMapIntensity' in c) (c as THREE.MeshStandardMaterial).envMapIntensity = envIntensity;
              return c;
            })
          : (() => {
              const c = mesh.material.clone();
              if ('envMapIntensity' in c) (c as THREE.MeshStandardMaterial).envMapIntensity = envIntensity;
              return c;
            })();
      }
    });
    const mixer = new THREE.AnimationMixer(clonedRoot);
    return { root: clonedRoot, metrics, mixer };
  }, [gltf.scene, entry.scale, entry.targetHeight, entry.groundOffset, entry.envMapIntensity, scale, castShadow, receiveShadow]);

  const activeActionRef = useRef<THREE.AnimationAction | null>(null);

  useEffect(() => {
    const registry = sharedMixers?.current;
    registry?.add(rig.mixer);
    return () => {
      registry?.delete(rig.mixer);
      rig.mixer.stopAllAction();
      rig.mixer.uncacheRoot(rig.root);
      rig.root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : mesh.material
            ? [mesh.material]
            : [];
        mats.forEach((m) => m.dispose());
      });
    };
  }, [rig, sharedMixers]);

  useEffect(() => {
    const clip = findBestClip(gltf.animations, activeClip);
    if (!clip) return;
    const nextAction = rig.mixer.clipAction(clip);
    nextAction.timeScale = reducedMotion ? 0 : timeScale;
    if (activeActionRef.current === nextAction) return;
    nextAction.reset().setEffectiveWeight(1).fadeIn(0.22).play();
    if (activeActionRef.current) {
      activeActionRef.current.fadeOut(0.22);
    }
    activeActionRef.current = nextAction;
  }, [gltf.animations, activeClip, timeScale, reducedMotion, rig.mixer]);

  useFrame((_, delta) => {
    if (sharedMixers || reducedMotion) return;
    rig.mixer.update(Math.min(delta, 0.05));
  });

  return (
    <group rotation={entry.rotationOffset}>
      <primitive
        object={rig.root}
        scale={rig.metrics.scaleFactor}
        position={rig.metrics.offset}
      />
    </group>
  );
};

export interface AnimatedGlbActorProps {
  id: AssetId;
  activeClip: RigClipIntent;
  fallback: React.ReactNode;
  timeScale?: number;
  reducedMotion?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  scale?: number;
  sharedMixers?: React.MutableRefObject<Set<THREE.AnimationMixer>>;
}

/**
 * Renders a rigged, animated glTF/GLB character or animal using SkeletonUtils.clone
 * and AnimationMixer cross-fading. Automatically renders `fallback` on standard tier,
 * missing asset, loading, or decode failure.
 */
export const AnimatedGlbActor: React.FC<AnimatedGlbActorProps> = ({
  id,
  activeClip,
  fallback,
  timeScale = 1,
  reducedMotion = false,
  castShadow = true,
  receiveShadow = true,
  scale = 1,
  sharedMixers,
}) => {
  const { tier } = useQualityTier();
  const entry = getAssetEntry(id);
  const avail = useAssetAvailable(tier === 'realistic' && entry.kind === 'model' ? id : null);
  if (tier !== 'realistic' || (!avail.high && !avail.low)) {
    return <>{fallback}</>;
  }
  const url = avail.high ? entry.path : entry.lod!.low!;
  return (
    <ModelErrorBoundary assetId={id} url={url} fallback={fallback}>
      <Suspense fallback={fallback}>
        <LoadedSkinnedRig
          id={id}
          url={url}
          activeClip={activeClip}
          timeScale={timeScale}
          reducedMotion={reducedMotion}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          scale={scale}
          sharedMixers={sharedMixers}
        />
      </Suspense>
    </ModelErrorBoundary>
  );
};
