import React, { Component, Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useCityGLTF as useGLTF, useClonedGltfScene } from '@/components/city/gltfLoader';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import * as THREE from 'three';
import {
  buildCitizenRigTemplate,
  instantiateCitizenRig,
  poseCitizenRig,
  type CitizenAnimMode,
  type CitizenGender,
  type CitizenRigTemplate,
} from '@/components/city/rigCitizenMesh';
import {
  buildRealisticCatTemplate,
  instantiateRealisticCatRig,
  instantiateSumpiCatRig,
  poseCatRig,
  type CatAnimMode,
  type CatSkinId,
  type RealisticCatTemplate,
} from '@/components/city/rigCatMesh';
import {
  buildPigeonTemplate,
  instantiatePigeonRig,
  posePigeonRig,
  type PigeonAnimMode,
  type PigeonTemplate,
} from '@/components/city/rigPigeonMesh';
import {
  buildCowTemplate,
  instantiateCowRig,
  poseCowRig,
  type CowAnimMode,
  type CowTemplate,
} from '@/components/city/rigCowMesh';
import {
  BIKE_METRICS,
  buildBoyCyclistTemplate,
  instantiateBoyCyclistRig,
  poseBoyOnBicycle,
  type BoyCyclistTemplate,
} from '@/components/city/rigCyclistBoy';
import {
  buildDogTemplate,
  instantiateDogRig,
  poseDogRig,
  type DogAnimMode,
  type DogTemplate,
} from '@/components/city/rigDogMesh';
import {
  buildGoatTemplate,
  instantiateGoatRig,
  poseGoatRig,
  type GoatAnimMode,
  type GoatTemplate,
} from '@/components/city/rigGoatMesh';
import {
  buildChildTemplate,
  instantiateChildRig,
  poseChildRig,
  type ChildPlayMode,
  type ChildTemplate,
  type ChildVariant,
} from '@/components/city/rigChildMesh';

const PLAYER_BODYGUARD_URL = '/assets/models/people/player-bodyguard.glb';
const PIGEON_URL = '/assets/models/animals/pigeon-gascogne.glb';
const COW_URL = '/assets/models/animals/cow-realistic.glb';
const DOG_STAND_URL = '/assets/models/animals/dog-husky-standing.glb';
const DOG_SIT_URL = '/assets/models/animals/dog-husky-sitting.glb';
const DOG_LIE_URL = '/assets/models/animals/dog-husky-lying.glb';
const GOAT_URL = '/assets/models/animals/goat-paper.glb';
const FOUNTAIN_URL = '/assets/models/props/fountain-water.glb';
const STATUE_DREAM_URL = '/assets/models/props/statue-dream.glb';
const SHAHEED_MINAR_URL = '/assets/models/props/shaheed-minar.glb';
const LAMP_MOSCOW_URL = '/assets/models/props/lamp-moscow.glb';
const STATION_SHOLOSHAHAR_URL = '/assets/models/buildings/station-sholashahar.glb';
const RAIL_TRACK_SEGMENT_URL = '/assets/models/props/rail-track-segment.glb';
const GARDEN_CHAIR_TABLE_URL = '/assets/models/props/garden-chair-table.glb';
const WOODEN_BRIDGE_URL = '/assets/models/props/wooden-bridge.glb';
const WOODEN_BOAT_URL = '/assets/models/props/wooden-boat.glb';
const SHOP_URLS = {
  'shop-01': '/assets/models/buildings/shop-01.glb',
  'shop-02': '/assets/models/buildings/shop-02.glb',
} as const;
export type ShopVariant = keyof typeof SHOP_URLS;
const PALM_TREE_URL = '/assets/models/nature/palm-tree.glb';
const DREAM_HOUSE_URLS = [
  '/assets/models/buildings/dream-house-ancient.glb',
  '/assets/models/buildings/dream-house-3d.glb',
] as const;
const PLAYSET_URL = '/assets/models/props/playset-structure.glb';
const CONCRETE_BLDG_URLS = [
  '/assets/models/buildings/concrete-bldg-1.glb',
  '/assets/models/buildings/concrete-bldg-4.glb',
  '/assets/models/buildings/concrete-bldg-5.glb',
] as const;
const LEARNING_BLDG_URLS = [
  '/assets/models/buildings/learning-police-station.glb',
  '/assets/models/buildings/learning-neoclassical.glb',
  '/assets/models/buildings/learning-realistic-pbr.glb',
] as const;
const TRAIN_URLS = {
  'steam-loco': '/assets/models/props/train-steam-loco.glb',
  'heritage-wagon': '/assets/models/props/train-heritage-wagon.glb',
  'pack-loco': '/assets/models/props/train-pack-loco.glb',
  'pack-wagon-1': '/assets/models/props/train-pack-wagon-1.glb',
  'pack-wagon-2': '/assets/models/props/train-pack-wagon-2.glb',
} as const;
export type TrainCarVariant = keyof typeof TRAIN_URLS;
const BICYCLE_URL = '/assets/models/props/bicycle.glb';
const BOY_RIDER_URL = '/assets/models/people/boy-rider.glb';
const CHILD_URLS: Record<ChildVariant, string> = {
  'boy-hoodie': '/assets/models/people/child-boy-hoodie.glb',
  'girl-dress': '/assets/models/people/child-girl-dress.glb',
  'boy-tshirt': '/assets/models/people/child-boy-tshirt.glb',
  'girl-jeans': '/assets/models/people/child-girl-jeans.glb',
};
export const HOUSE_MODEL_URLS = [
  '/assets/models/buildings/house-stylized.glb',
  '/assets/models/buildings/house-family.glb',
  '/assets/models/buildings/house-weathered.glb',
] as const;
const CAT_URLS: Record<CatSkinId, string> = {
  sumpi: '/assets/models/animals/cat-sumpi.glb',
  realistic: '/assets/models/animals/cat-realistic.glb',
};

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

const TREE_URLS = [
  '/assets/models/nature/tree-pine.glb', // species 0: Tree 1 (low-poly conifer/layered)
  '/assets/models/nature/tree-oak.glb', // species 1: Tree 2 (low-poly broadleaf)
  '/assets/models/nature/tree.glb', // species 2: Big Old Tree (merged trunk + leaf cards)
] as const;

const TREE_BASE_SCALE: readonly [number, number, number] = [1.0, 1.0, 0.62];

const CITIZEN_URLS = [
  '/assets/models/people/citizen-01.glb',
  '/assets/models/people/citizen-02.glb',
  '/assets/models/people/citizen-03.glb',
  '/assets/models/people/citizen-04.glb',
  '/assets/models/people/citizen-05.glb',
  '/assets/models/people/citizen-06.glb',
] as const;

interface MeshPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

class AssetErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function extractMeshParts(scene: THREE.Object3D, opts: { alphaMask?: boolean } = {}): MeshPart[] {
  scene.updateMatrixWorld(true);
  const parts: MeshPart[] = [];
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = rawMat.clone();
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.envMapIntensity = opts.alphaMask ? 0.65 : 0.72;
      if (opts.alphaMask && (mat.transparent || mat.alphaTest > 0 || mat.name === 'Tree_1' || mat.name === 'Leaves')) {
        mat.transparent = false;
        mat.alphaTest = 0.42;
        mat.depthWrite = true;
        mat.side = THREE.DoubleSide;
      } else if (opts.alphaMask) {
        mat.side = THREE.DoubleSide;
      }
      mat.needsUpdate = true;
    }
    parts.push({ geometry: geo, material: mat });
  });
  return parts;
}

export interface UploadedTreePlacement {
  x: number;
  z: number;
  species: 0 | 1 | 2;
  scale: number;
  phase: number;
}

const TreesBatchInner: React.FC<{
  trees: UploadedTreePlacement[];
  reducedMotion: boolean;
  calmMode: boolean;
  onSelectMemory?: (memoryId: string) => void;
}> = ({ trees, reducedMotion, calmMode, onSelectMemory }) => {
  const g0 = useGLTF(TREE_URLS[0]);
  const g1 = useGLTF(TREE_URLS[1]);
  const g2 = useGLTF(TREE_URLS[2]);

  const speciesParts = useMemo<[MeshPart[], MeshPart[], MeshPart[]]>(
    () => [
      extractMeshParts(g0.scene, { alphaMask: true }),
      extractMeshParts(g1.scene, { alphaMask: true }),
      extractMeshParts(g2.scene, { alphaMask: true }),
    ],
    [g0.scene, g1.scene, g2.scene]
  );

  useEffect(() => {
    return () => {
      speciesParts.forEach((parts) =>
        parts.forEach((p) => {
          p.geometry.dispose();
          p.material.dispose();
        })
      );
    };
  }, [speciesParts]);

  const grouped = useMemo<[UploadedTreePlacement[], UploadedTreePlacement[], UploadedTreePlacement[]]>(() => {
    const out: [UploadedTreePlacement[], UploadedTreePlacement[], UploadedTreePlacement[]] = [[], [], []];
    trees.forEach((t) => {
      out[t.species].push(t);
    });
    return out;
  }, [trees]);

  const refs = useRef<Array<Array<THREE.InstancedMesh | null>>>([[], [], []]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const swayAccumRef = useRef(0);

  useEffect(() => {
    grouped.forEach((list, sIdx) => {
      const baseScale = TREE_BASE_SCALE[sIdx];
      refs.current[sIdx].forEach((mesh) => {
        if (!mesh) return;
        list.forEach((t, i) => {
          dummy.position.set(t.x, 0.29, t.z);
          dummy.rotation.set(0, t.phase, 0);
          dummy.scale.setScalar(t.scale * baseScale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      });
    });
  }, [grouped, dummy]);

  // Subtle ambient breeze sway (throttled to ~24Hz to save CPU & GPU uploads while staying fluid)
  useFrame(({ clock }, delta) => {
    if (reducedMotion || calmMode) return;
    swayAccumRef.current += delta;
    if (swayAccumRef.current < 1 / 24) return;
    swayAccumRef.current = 0;
    const now = clock.getElapsedTime();
    grouped.forEach((list, sIdx) => {
      const baseScale = TREE_BASE_SCALE[sIdx];
      const meshes = refs.current[sIdx];
      if (!meshes.some(Boolean)) return;
      list.forEach((t, i) => {
        dummy.position.set(t.x, 0.29, t.z);
        dummy.rotation.set(
          Math.cos(now * 0.9 + t.phase) * 0.015,
          t.phase,
          Math.sin(now * 1.1 + t.phase + t.x * 0.1) * 0.022
        );
        dummy.scale.setScalar(t.scale * baseScale);
        dummy.updateMatrix();
        meshes.forEach((m) => m?.setMatrixAt(i, dummy.matrix));
      });
      meshes.forEach((m) => {
        if (m) m.instanceMatrix.needsUpdate = true;
      });
    });
  });

  return (
    <group>
      {speciesParts.map((parts, sIdx) => {
        const list = grouped[sIdx];
        if (list.length === 0) return null;
        return parts.map((part, pIdx) => (
          <instancedMesh
            key={`utree-${sIdx}-${pIdx}`}
            ref={(el) => {
              if (!refs.current[sIdx]) refs.current[sIdx] = [];
              refs.current[sIdx][pIdx] = el;
            }}
            args={[part.geometry, part.material, list.length]}
            castShadow={pIdx === 0}
            receiveShadow
            raycast={NOOP_RAYCAST}
            frustumCulled={false}
          />
        ));
      })}

      {/* Keep trees clickable to open their memory notes */}
      {onSelectMemory &&
        trees.map((t, idx) => (
          <mesh
            key={`thit-${idx}`}
            position={[t.x, 1.3, t.z]}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'auto';
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectMemory(
                t.species === 1
                  ? 'elem-tree-oak'
                  : t.species === 2
                    ? 'elem-tree-maple'
                    : 'elem-tree-pine'
              );
            }}
          >
            <cylinderGeometry args={[0.68 * t.scale, 0.45 * t.scale, 2.1 * t.scale, 8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        ))}
    </group>
  );
};

const ProceduralFallbackGate: React.FC<{
  fallback: React.ReactNode;
  children: React.ReactNode;
}> = ({ fallback, children }) => {
  const perf = usePerformanceProfile();
  if (perf.spec.assetDetailLevel === 'procedural') {
    return <>{fallback}</>;
  }
  return (
    <AssetErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </AssetErrorBoundary>
  );
};

export const UploadedTreesBatch: React.FC<{
  trees: UploadedTreePlacement[];
  reducedMotion: boolean;
  calmMode: boolean;
  onSelectMemory?: (memoryId: string) => void;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <ProceduralFallbackGate fallback={fallback}>
    <TreesBatchInner {...rest} />
  </ProceduralFallbackGate>
);

const SingleTreeInner: React.FC<{ species: 0 | 1 | 2 }> = ({ species }) => {
  const gltf = useGLTF(TREE_URLS[species]);
  const parts = useMemo(() => extractMeshParts(gltf.scene, { alphaMask: true }), [gltf.scene]);
  useEffect(() => {
    return () => {
      parts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [parts]);
  const sc = TREE_BASE_SCALE[species];
  return (
    <group scale={sc}>
      {parts.map((part, i) => (
        <mesh
          key={i}
          geometry={part.geometry}
          material={part.material}
          castShadow
          receiveShadow
          raycast={NOOP_RAYCAST}
        />
      ))}
    </group>
  );
};

export const UploadedTreeSingle: React.FC<{
  species: 0 | 1 | 2;
  fallback: React.ReactNode;
}> = ({ species, fallback }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <SingleTreeInner species={species} />
    </Suspense>
  </AssetErrorBoundary>
);

export interface CitizenAnimState {
  mode: CitizenAnimMode;
  walkPhase: number;
}

const citizenTemplateCache = new WeakMap<THREE.Object3D, CitizenRigTemplate>();

function getCitizenRigTemplate(scene: THREE.Object3D): CitizenRigTemplate {
  let cached = citizenTemplateCache.get(scene);
  if (!cached) {
    cached = buildCitizenRigTemplate(scene);
    citizenTemplateCache.set(scene, cached);
  }
  return cached;
}

const CitizenModelInner: React.FC<{
  variant: 0 | 1 | 2 | 3 | 4 | 5;
  gender?: CitizenGender;
  animStateRef?: React.MutableRefObject<CitizenAnimState[]>;
  actorIndex?: number;
  actorSeed?: number;
  reducedMotion?: boolean;
}> = ({
  variant,
  gender,
  animStateRef,
  actorIndex = 0,
  actorSeed = 0,
  reducedMotion = false,
}) => {
  const gltf = useGLTF(CITIZEN_URLS[variant]);
  const resolvedGender: CitizenGender =
    gender ?? (variant === 1 || variant === 4 ? 'female' : 'male');

  const rig = useMemo(() => {
    const template = getCitizenRigTemplate(gltf.scene);
    return instantiateCitizenRig(template);
  }, [gltf.scene]);

  useEffect(() => {
    // Apply an immediate initial pose so citizens never flash in A-pose on first frame
    const state = animStateRef?.current[actorIndex];
    poseCitizenRig(rig, {
      gender: resolvedGender,
      mode: state?.mode ?? 'walk',
      walkPhase01: state?.walkPhase ?? (actorSeed % 1),
      time: 0,
      actorSeed,
      dt: 0,
      reducedMotion,
    });
    return () => {
      rig.dispose();
    };
  }, [rig, resolvedGender, animStateRef, actorIndex, actorSeed, reducedMotion]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const state = animStateRef?.current[actorIndex];
    poseCitizenRig(rig, {
      gender: resolvedGender,
      mode: state?.mode ?? 'walk',
      walkPhase01: state?.walkPhase ?? (clock.getElapsedTime() * 1.25 + actorSeed),
      time: clock.getElapsedTime(),
      actorSeed,
      dt,
      reducedMotion,
    });
  });

  return (
    <group>
      {/* Subtle ground contact shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} raycast={NOOP_RAYCAST}>
        <circleGeometry args={[0.14, 14]} />
        <meshBasicMaterial color="#0A1016" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <primitive object={rig.root} />
    </group>
  );
};

export const UploadedCitizenModel: React.FC<{
  variant: 0 | 1 | 2 | 3 | 4 | 5;
  gender?: CitizenGender;
  animStateRef?: React.MutableRefObject<CitizenAnimState[]>;
  actorIndex?: number;
  actorSeed?: number;
  reducedMotion?: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <CitizenModelInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Player 3rd-person avatar (Bodyguard layout + same 30-frame walk cycle)
// ---------------------------------------------------------------------------
export interface PlayerAnimState {
  mode: CitizenAnimMode;
  walkPhase: number;
}

const PlayerModelInner: React.FC<{
  animStateRef: React.MutableRefObject<PlayerAnimState>;
  reducedMotion: boolean;
}> = ({ animStateRef, reducedMotion }) => {
  const gltf = useGLTF(PLAYER_BODYGUARD_URL);
  const rig = useMemo(() => {
    const template = getCitizenRigTemplate(gltf.scene);
    return instantiateCitizenRig(template);
  }, [gltf.scene]);

  useEffect(() => {
    poseCitizenRig(rig, {
      gender: 'male',
      mode: animStateRef.current.mode,
      walkPhase01: animStateRef.current.walkPhase,
      time: 0,
      actorSeed: 0.25,
      dt: 0,
      reducedMotion,
    });
    return () => {
      rig.dispose();
    };
  }, [rig, animStateRef, reducedMotion]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    poseCitizenRig(rig, {
      gender: 'male',
      mode: animStateRef.current.mode,
      walkPhase01: animStateRef.current.walkPhase,
      time: clock.getElapsedTime(),
      actorSeed: 0.25,
      dt,
      reducedMotion,
    });
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} raycast={NOOP_RAYCAST}>
        <circleGeometry args={[0.14, 16]} />
        <meshBasicMaterial color="#05090D" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <primitive object={rig.root} />
    </group>
  );
};

export const UploadedPlayerModel: React.FC<{
  animStateRef: React.MutableRefObject<PlayerAnimState>;
  reducedMotion: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <PlayerModelInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Cats (cat_by_sumpitueslag + realistic_cat driven by trotting cat FBX loop)
// ---------------------------------------------------------------------------
export interface CatAnimState {
  mode: CatAnimMode;
  trotPhase: number;
}

const realisticCatTemplateCache = new WeakMap<THREE.Object3D, RealisticCatTemplate>();

function getRealisticCatTemplate(scene: THREE.Object3D): RealisticCatTemplate {
  let cached = realisticCatTemplateCache.get(scene);
  if (!cached) {
    cached = buildRealisticCatTemplate(scene);
    realisticCatTemplateCache.set(scene, cached);
  }
  return cached;
}

const CatModelInner: React.FC<{
  skin: CatSkinId;
  animStateRef: React.MutableRefObject<CatAnimState[]>;
  actorIndex: number;
  actorSeed: number;
  reducedMotion: boolean;
}> = ({ skin, animStateRef, actorIndex, actorSeed, reducedMotion }) => {
  const gltf = useGLTF(CAT_URLS[skin]);
  const rig = useMemo(() => {
    if (skin === 'realistic') {
      return instantiateRealisticCatRig(getRealisticCatTemplate(gltf.scene));
    }
    return instantiateSumpiCatRig(gltf.scene);
  }, [gltf.scene, skin]);

  useEffect(() => {
    const state = animStateRef.current[actorIndex];
    poseCatRig(rig, {
      mode: state?.mode ?? 'idle',
      phase01: state?.trotPhase ?? 0,
      time: 0,
      seed: actorSeed,
      dt: 0,
      reducedMotion,
    });
    return () => {
      rig.dispose();
    };
  }, [rig, animStateRef, actorIndex, actorSeed, reducedMotion]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const state = animStateRef.current[actorIndex];
    poseCatRig(rig, {
      mode: state?.mode ?? 'idle',
      phase01: state?.trotPhase ?? 0,
      time: clock.getElapsedTime(),
      seed: actorSeed,
      dt,
      reducedMotion,
    });
  });

  // Match citizen/dog world proportions nicely (~0.23m tall)
  return (
    <group scale={0.34}>
      <primitive object={rig.root} />
    </group>
  );
};

export const UploadedCatModel: React.FC<{
  skin: CatSkinId;
  animStateRef: React.MutableRefObject<CatAnimState[]>;
  actorIndex: number;
  actorSeed: number;
  reducedMotion: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <CatModelInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Pigeon (gascogne_pigeon_bird_lowpoly_free + head-bob walk / wing-flap fly)
// ---------------------------------------------------------------------------
export interface PigeonAnimState {
  mode: PigeonAnimMode;
  phase: number;
}

const pigeonTemplateCache = new WeakMap<THREE.Object3D, PigeonTemplate>();

const PigeonModelInner: React.FC<{
  animStateRef: React.MutableRefObject<PigeonAnimState[]>;
  actorIndex: number;
  actorSeed: number;
  reducedMotion: boolean;
}> = ({ animStateRef, actorIndex, actorSeed, reducedMotion }) => {
  const gltf = useGLTF(PIGEON_URL);
  const rig = useMemo(() => {
    let tpl = pigeonTemplateCache.get(gltf.scene);
    if (!tpl) {
      tpl = buildPigeonTemplate(gltf.scene);
      pigeonTemplateCache.set(gltf.scene, tpl);
    }
    return instantiatePigeonRig(tpl);
  }, [gltf.scene]);

  useEffect(() => {
    const s = animStateRef.current[actorIndex];
    posePigeonRig(rig, {
      mode: s?.mode ?? 'idle',
      phase: s?.phase ?? 0,
      time: 0,
      seed: actorSeed,
      reducedMotion,
    });
    return () => rig.dispose();
  }, [rig, animStateRef, actorIndex, actorSeed, reducedMotion]);

  useFrame(({ clock }) => {
    const s = animStateRef.current[actorIndex];
    posePigeonRig(rig, {
      mode: s?.mode ?? 'idle',
      phase: s?.phase ?? 0,
      time: clock.getElapsedTime(),
      seed: actorSeed,
      reducedMotion,
    });
  });

  return (
    <group scale={0.32}>
      <primitive object={rig.root} />
    </group>
  );
};

export const UploadedPigeonModel: React.FC<{
  animStateRef: React.MutableRefObject<PigeonAnimState[]>;
  actorIndex: number;
  actorSeed: number;
  reducedMotion: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <PigeonModelInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Cow (realistic_cow_3d_model_free + 4-beat heavy walk / grazing / tail swish)
// ---------------------------------------------------------------------------
export interface CowAnimState {
  mode: CowAnimMode;
  phase: number;
}

const cowTemplateCache = new WeakMap<THREE.Object3D, CowTemplate>();

const CowModelInner: React.FC<{
  animStateRef: React.MutableRefObject<CowAnimState[]>;
  actorIndex: number;
  actorSeed: number;
  reducedMotion: boolean;
}> = ({ animStateRef, actorIndex, actorSeed, reducedMotion }) => {
  const gltf = useGLTF(COW_URL);
  const rig = useMemo(() => {
    let tpl = cowTemplateCache.get(gltf.scene);
    if (!tpl) {
      tpl = buildCowTemplate(gltf.scene);
      cowTemplateCache.set(gltf.scene, tpl);
    }
    return instantiateCowRig(tpl);
  }, [gltf.scene]);

  useEffect(() => {
    const s = animStateRef.current[actorIndex];
    poseCowRig(rig, {
      mode: s?.mode ?? 'idle',
      phase: s?.phase ?? 0,
      time: 0,
      seed: actorSeed,
      dt: 0,
      reducedMotion,
    });
    return () => rig.dispose();
  }, [rig, animStateRef, actorIndex, actorSeed, reducedMotion]);

  useFrame(({ clock }, delta) => {
    const s = animStateRef.current[actorIndex];
    poseCowRig(rig, {
      mode: s?.mode ?? 'idle',
      phase: s?.phase ?? 0,
      time: clock.getElapsedTime(),
      seed: actorSeed,
      dt: Math.min(delta, 0.05),
      reducedMotion,
    });
  });

  return (
    <group scale={0.82}>
      <primitive object={rig.root} />
    </group>
  );
};

export const UploadedCowModel: React.FC<{
  animStateRef: React.MutableRefObject<CowAnimState[]>;
  actorIndex: number;
  actorSeed: number;
  reducedMotion: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <CowModelInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Boy riding Bicycle (real wheel spin + crank rotation + 2-bone IK limbs!)
// ---------------------------------------------------------------------------
export interface CyclistPhysicsState {
  wheelAngle: number;
  crankAngle: number;
  steerLean: number;
}

const boyCyclistTemplateCache = new WeakMap<THREE.Object3D, BoyCyclistTemplate>();

const BoyCyclistInner: React.FC<{
  physicsRef: React.MutableRefObject<CyclistPhysicsState[]>;
  actorIndex: number;
}> = ({ physicsRef, actorIndex }) => {
  const bikeGltf = useGLTF(BICYCLE_URL);
  const boyGltf = useGLTF(BOY_RIDER_URL);

  const bikeClone = useMemo(() => {
    const c = bikeGltf.scene.clone(true);
    c.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
    });
    return c;
  }, [bikeGltf.scene]);

  const bikeParts = useMemo(
    () => ({
      rearWheel: bikeClone.getObjectByName('BIKE_REAR_WHEEL') ?? null,
      frontWheel: bikeClone.getObjectByName('BIKE_FRONT_WHEEL') ?? null,
      crank: bikeClone.getObjectByName('BIKE_CRANK') ?? null,
    }),
    [bikeClone]
  );

  const boyRig = useMemo(() => {
    let tpl = boyCyclistTemplateCache.get(boyGltf.scene);
    if (!tpl) {
      tpl = buildBoyCyclistTemplate(boyGltf.scene);
      boyCyclistTemplateCache.set(boyGltf.scene, tpl);
    }
    return instantiateBoyCyclistRig(tpl);
  }, [boyGltf.scene]);

  const bikeScale = 0.88;
  useEffect(() => {
    const ps = physicsRef.current[actorIndex];
    poseBoyOnBicycle(boyRig, ps?.crankAngle ?? 0, ps?.steerLean ?? 0, bikeScale);
    return () => boyRig.dispose();
  }, [boyRig, physicsRef, actorIndex]);

  useFrame(() => {
    const ps = physicsRef.current[actorIndex];
    const wAng = ps?.wheelAngle ?? 0;
    const cAng = ps?.crankAngle ?? wAng / BIKE_METRICS.gearRatio;
    const lean = ps?.steerLean ?? 0;
    if (bikeParts.rearWheel) bikeParts.rearWheel.rotation.x = wAng;
    if (bikeParts.frontWheel) bikeParts.frontWheel.rotation.x = wAng;
    if (bikeParts.crank) bikeParts.crank.rotation.x = cAng;
    poseBoyOnBicycle(boyRig, cAng, lean, bikeScale);
  });

  // Outer scale 0.46 fits city citizens (~0.65m tall) cleanly!
  return (
    <group scale={0.46}>
      <group scale={bikeScale}>
        <primitive object={bikeClone} />
      </group>
      <primitive object={boyRig.root} />
    </group>
  );
};

export const UploadedBoyCyclistModel: React.FC<{
  physicsRef: React.MutableRefObject<CyclistPhysicsState[]>;
  actorIndex: number;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <BoyCyclistInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Husky Dog (standing 4-beat walk + sitting idle/petted + lying resting pose)
// ---------------------------------------------------------------------------
export interface DogAnimState {
  mode: DogAnimMode;
  phase: number;
  restPose?: 'sit' | 'lie';
}

const dogTemplateCache = new WeakMap<THREE.Object3D, DogTemplate>();

const DogModelInner: React.FC<{
  animStateRef: React.MutableRefObject<DogAnimState[]>;
  actorIndex: number;
  actorSeed: number;
  reducedMotion: boolean;
}> = ({ animStateRef, actorIndex, actorSeed, reducedMotion }) => {
  const standGltf = useGLTF(DOG_STAND_URL);
  const sitGltf = useGLTF(DOG_SIT_URL);
  const lieGltf = useGLTF(DOG_LIE_URL);

  const standRig = useMemo(() => {
    let tpl = dogTemplateCache.get(standGltf.scene);
    if (!tpl) {
      tpl = buildDogTemplate(standGltf.scene);
      dogTemplateCache.set(standGltf.scene, tpl);
    }
    return instantiateDogRig(tpl);
  }, [standGltf.scene]);

  const sitClone = useMemo(() => {
    const c = sitGltf.scene.clone(true);
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        m.raycast = NOOP_RAYCAST;
      }
    });
    return c;
  }, [sitGltf.scene]);

  const lieClone = useMemo(() => {
    const c = lieGltf.scene.clone(true);
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        m.raycast = NOOP_RAYCAST;
      }
    });
    return c;
  }, [lieGltf.scene]);

  const standWrapRef = useRef<THREE.Group>(null);
  const sitWrapRef = useRef<THREE.Group>(null);
  const lieWrapRef = useRef<THREE.Group>(null);

  useEffect(() => () => standRig.dispose(), [standRig]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const s = animStateRef.current[actorIndex];
    const mode: DogAnimMode = s?.mode ?? 'idle';
    const showStand = mode === 'walk';
    const showLie = mode === 'idle' && s?.restPose === 'lie';
    const showSit = !showStand && !showLie;

    if (standWrapRef.current) standWrapRef.current.visible = showStand;
    if (sitWrapRef.current) sitWrapRef.current.visible = showSit;
    if (lieWrapRef.current) lieWrapRef.current.visible = showLie;

    if (showStand) {
      poseDogRig(standRig, {
        mode,
        phase: s?.phase ?? 0,
        time: t,
        seed: actorSeed,
        dt: Math.min(delta, 0.05),
        reducedMotion,
      });
    } else if (showSit && sitWrapRef.current && !reducedMotion) {
      // Gentle breathing & excited bounce when petted
      const bounce = mode === 'petted' ? Math.abs(Math.sin(t * 10 + actorSeed)) * 0.015 : 0;
      sitWrapRef.current.position.y = bounce;
      sitWrapRef.current.scale.y = 1 + Math.sin(t * (mode === 'petted' ? 8 : 2.2) + actorSeed) * 0.016;
    } else if (showLie && lieWrapRef.current && !reducedMotion) {
      lieWrapRef.current.scale.y = 1 + Math.sin(t * 1.6 + actorSeed) * 0.018;
    }
  });

  return (
    <group scale={0.56}>
      <group ref={standWrapRef}>
        <primitive object={standRig.root} />
      </group>
      <group ref={sitWrapRef} visible={false}>
        <primitive object={sitClone} />
      </group>
      <group ref={lieWrapRef} visible={false}>
        <primitive object={lieClone} />
      </group>
    </group>
  );
};

export const UploadedDogModel: React.FC<{
  animStateRef: React.MutableRefObject<DogAnimState[]>;
  actorIndex: number;
  actorSeed: number;
  reducedMotion: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <DogModelInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Goat (wooden base slab removed + 4-beat diagonal walk + bell swing + graze)
// ---------------------------------------------------------------------------
export interface GoatAnimState {
  mode: GoatAnimMode;
  phase: number;
}

const goatTemplateCache = new WeakMap<THREE.Object3D, GoatTemplate>();

const GoatModelInner: React.FC<{
  animStateRef: React.MutableRefObject<GoatAnimState[]>;
  actorIndex: number;
  actorSeed: number;
  coatTint?: string;
  reducedMotion: boolean;
}> = ({ animStateRef, actorIndex, actorSeed, coatTint, reducedMotion }) => {
  const gltf = useGLTF(GOAT_URL);
  const rig = useMemo(() => {
    let tpl = goatTemplateCache.get(gltf.scene);
    if (!tpl) {
      tpl = buildGoatTemplate(gltf.scene);
      goatTemplateCache.set(gltf.scene, tpl);
    }
    return instantiateGoatRig(tpl, coatTint);
  }, [gltf.scene, coatTint]);

  useEffect(() => {
    const s = animStateRef.current[actorIndex];
    poseGoatRig(rig, {
      mode: s?.mode ?? 'idle',
      phase: s?.phase ?? 0,
      time: 0,
      seed: actorSeed,
      dt: 0,
      reducedMotion,
    });
    return () => rig.dispose();
  }, [rig, animStateRef, actorIndex, actorSeed, reducedMotion]);

  useFrame(({ clock }, delta) => {
    const s = animStateRef.current[actorIndex];
    poseGoatRig(rig, {
      mode: s?.mode ?? 'idle',
      phase: s?.phase ?? 0,
      time: clock.getElapsedTime(),
      seed: actorSeed,
      dt: Math.min(delta, 0.05),
      reducedMotion,
    });
  });

  return (
    <group scale={0.78}>
      <primitive object={rig.root} />
    </group>
  );
};

export const UploadedGoatModel: React.FC<{
  animStateRef: React.MutableRefObject<GoatAnimState[]>;
  actorIndex: number;
  actorSeed: number;
  coatTint?: string;
  reducedMotion: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <GoatModelInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Playground Children (4 variants with swing/slide/run play physics)
// ---------------------------------------------------------------------------
const childTemplateCache = new WeakMap<THREE.Object3D, ChildTemplate>();

const ChildModelInner: React.FC<{
  variant: ChildVariant;
  mode: ChildPlayMode;
  swingAngleRef?: React.MutableRefObject<number>;
  runSpeed?: number;
  seed?: number;
  reducedMotion?: boolean;
}> = ({ variant, mode, swingAngleRef, runSpeed = 1.45, seed = 0, reducedMotion = false }) => {
  const gltf = useGLTF(CHILD_URLS[variant]);
  const isFemale = variant === 'girl-dress' || variant === 'girl-jeans';
  const rig = useMemo(() => {
    let tpl = childTemplateCache.get(gltf.scene);
    if (!tpl) {
      tpl = buildChildTemplate(gltf.scene, isFemale);
      childTemplateCache.set(gltf.scene, tpl);
    }
    return instantiateChildRig(tpl);
  }, [gltf.scene, isFemale]);

  useEffect(() => {
    poseChildRig(rig, {
      mode,
      phase01: seed % 1,
      swingAngle: 0,
      time: 0,
      reducedMotion,
    });
    return () => rig.dispose();
  }, [rig, mode, seed, reducedMotion]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    poseChildRig(rig, {
      mode,
      phase01: (t * runSpeed + seed) % 1,
      swingAngle: swingAngleRef?.current ?? 0,
      time: t + seed * 3.1,
      reducedMotion,
    });
  });

  return <primitive object={rig.root} />;
};

export const UploadedChildModel: React.FC<{
  variant: ChildVariant;
  mode: ChildPlayMode;
  swingAngleRef?: React.MutableRefObject<number>;
  runSpeed?: number;
  seed?: number;
  reducedMotion?: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <ChildModelInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Water Fountain Simulation (animated UV flow jets + reflective tiered pools)
// ---------------------------------------------------------------------------
const FountainInner: React.FC = () => {
  const gltf = useGLTF(FOUNTAIN_URL);
  const { clone, jetTex, poolMats, disposables } = useMemo(() => {
    const c = gltf.scene.clone(true);
    let jet: THREE.Texture | null = null;
    const pools: THREE.MeshStandardMaterial[] = [];
    const disp: Array<{ dispose: () => void }> = [];

    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.raycast = NOOP_RAYCAST;
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const mat = raw.clone();
      disp.push(mat);

      const name = raw.name || m.name || '';
      if (name === 'h_1Shape') {
        mat.roughness = 0.58;
        mat.metalness = 0.05;
        mat.envMapIntensity = 0.8;
        m.castShadow = true;
        m.receiveShadow = true;
      } else if (name === 'hShape') {
        mat.transparent = true;
        mat.opacity = 0.4;
        mat.depthWrite = false;
        mat.roughness = 0.2;
        mat.side = THREE.DoubleSide;
        m.castShadow = false;
        m.receiveShadow = true;
        m.renderOrder = 2;
      } else if (name === 'fShape') {
        // Curved falling water jets: clone map so UV scroll never mutates cached GLTF
        if (mat.map) {
          const clonedTex = mat.map.clone();
          clonedTex.wrapS = THREE.RepeatWrapping;
          clonedTex.wrapT = THREE.RepeatWrapping;
          clonedTex.needsUpdate = true;
          mat.map = clonedTex;
          jet = clonedTex;
          disp.push(clonedTex);
        }
        mat.transparent = true;
        mat.opacity = 0.68;
        mat.roughness = 0.08;
        mat.metalness = 0.2;
        mat.depthWrite = false;
        mat.side = THREE.DoubleSide;
        m.castShadow = false;
        m.renderOrder = 4;
      } else {
        // Tiered reflective blue basin pools (f_1Shape, f_2Shape, f_3Shape)
        mat.transparent = true;
        mat.opacity = 0.82;
        mat.roughness = 0.06;
        mat.metalness = 0.28;
        mat.depthWrite = false;
        mat.side = THREE.DoubleSide;
        if (mat.map) {
          const clonedTex = mat.map.clone();
          clonedTex.wrapS = THREE.RepeatWrapping;
          clonedTex.wrapT = THREE.RepeatWrapping;
          clonedTex.needsUpdate = true;
          mat.map = clonedTex;
          disp.push(clonedTex);
        }
        pools.push(mat);
        m.castShadow = false;
        m.receiveShadow = true;
        m.renderOrder = 3;
      }
      mat.needsUpdate = true;
      m.material = mat;
    });
    return { clone: c, jetTex: jet as THREE.Texture | null, poolMats: pools, disposables: disp };
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      disposables.forEach((d) => d.dispose());
    };
  }, [disposables]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (jetTex) {
      jetTex.offset.y = -(t * 0.55) % 1;
      jetTex.offset.x = Math.sin(t * 1.1) * 0.015;
    }
    poolMats.forEach((pm, idx) => {
      if (pm.map) {
        pm.map.offset.x = Math.sin(t * 0.7 + idx * 1.4) * 0.018;
        pm.map.offset.y = Math.cos(t * 0.55 + idx) * 0.018;
      }
      pm.opacity = 0.78 + Math.sin(t * 2.2 + idx) * 0.05;
    });
  });

  return <primitive object={clone} />;
};

export const UploadedFountainModel: React.FC<{ fallback: React.ReactNode }> = ({ fallback }) => (
  <ProceduralFallbackGate fallback={fallback}>
    <FountainInner />
  </ProceduralFallbackGate>
);

// ---------------------------------------------------------------------------
// Dream District Classical Stone Urn Sculpture (replaces cone + octahedron)
// ---------------------------------------------------------------------------
const StatueDreamInner: React.FC = () => {
  const gltf = useGLTF(STATUE_DREAM_URL);
  const clone = useClonedGltfScene(gltf, (c) => {
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const idxCount = m.geometry?.index ? m.geometry.index.count : m.geometry?.attributes?.position?.count ?? 0;
      m.castShadow = idxCount > 500;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
      const cloneMat = (mat: THREE.Material) => {
        const next = mat.clone();
        if ('envMapIntensity' in next) {
          (next as THREE.MeshStandardMaterial).envMapIntensity = 0.78;
        }
        next.needsUpdate = true;
        return next;
      };
      if (Array.isArray(m.material)) {
        m.material = m.material.map(cloneMat);
        m.userData.ownsClonedMaterial = true;
      } else if (m.material) {
        m.material = cloneMat(m.material);
        m.userData.ownsClonedMaterial = true;
      }
    });
  });
  return <primitive object={clone} />;
};

export const UploadedStatueModel: React.FC<{ fallback: React.ReactNode }> = ({ fallback }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <StatueDreamInner />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Central Shaheed Minar Monument (replaces procedural monument showcase & blocks)
// ---------------------------------------------------------------------------
const ShaheedMinarInner: React.FC<{ isLight?: boolean; scale?: number }> = ({
  isLight = true,
  scale = 1,
}) => {
  const gltf = useGLTF(SHAHEED_MINAR_URL);
  const { clone, redMats, disposables } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const reds: THREE.MeshStandardMaterial[] = [];
    const disp: Array<{ dispose: () => void }> = [];
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const idxCount = m.geometry?.index ? m.geometry.index.count : m.geometry?.attributes?.position?.count ?? 0;
      m.castShadow = idxCount > 240;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      if (raw) {
        const mat = raw.clone();
        mat.envMapIntensity = 0.78;
        if (/RedDisc/i.test(mat.name)) {
          mat.emissive = new THREE.Color('#B82420');
          reds.push(mat);
        }
        mat.needsUpdate = true;
        m.material = mat;
        disp.push(mat);
      }
    });
    return { clone: c, redMats: reds, disposables: disp };
  }, [gltf.scene]);

  useEffect(() => () => disposables.forEach((d) => d.dispose()), [disposables]);

  useEffect(() => {
    redMats.forEach((mat) => {
      mat.emissiveIntensity = isLight ? 0.3 : 1.05;
    });
  }, [redMats, isLight]);

  return (
    <group scale={scale}>
      <primitive object={clone} />
    </group>
  );
};

export const UploadedShaheedMinarModel: React.FC<{
  isLight?: boolean;
  scale?: number;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <ShaheedMinarInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Sholashahar Rail Station, Chittagong (harbor terminals + district stations)
// ---------------------------------------------------------------------------
const StationModelInner: React.FC<{ isLight: boolean }> = ({ isLight }) => {
  const gltf = useGLTF(STATION_SHOLOSHAHAR_URL);
  const { clone, tubeMats, disposables } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const tubes: THREE.MeshStandardMaterial[] = [];
    const disp: Array<{ dispose: () => void }> = [];
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const idxCount = m.geometry?.index ? m.geometry.index.count : m.geometry?.attributes?.position?.count ?? 0;
      m.castShadow = idxCount > 500;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const mat = raw.clone();
      mat.envMapIntensity = 0.72;
      if (/Tube_lights/i.test(mat.name)) {
        mat.emissive = new THREE.Color('#FFD27A');
        tubes.push(mat);
      }
      mat.needsUpdate = true;
      m.material = mat;
      disp.push(mat);
    });
    return { clone: c, tubeMats: tubes, disposables: disp };
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      disposables.forEach((d) => d.dispose());
    };
  }, [disposables]);

  useEffect(() => {
    tubeMats.forEach((mat) => {
      mat.emissiveIntensity = isLight ? 0.25 : 2.1;
      mat.color.set(isLight ? '#FFF4D8' : '#FFE4A6');
    });
  }, [tubeMats, isLight]);

  return <primitive object={clone} />;
};

export const UploadedStationModel: React.FC<{ isLight: boolean; fallback: React.ReactNode }> = ({
  isLight,
  fallback,
}) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <StationModelInner isLight={isLight} />
    </Suspense>
  </AssetErrorBoundary>
);

const StationBatchInner: React.FC<{
  items: UploadedHouseItem[];
  isLight: boolean;
  dimCity: boolean;
  revealProgress: number;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
}> = ({
  items,
  isLight,
  dimCity,
  revealProgress,
  lightSwitchMode,
  onSelect,
  onEnsureLit,
  onToggleLight,
  onHoverEnter,
  onHoverLeave,
}) => {
  const gltf = useGLTF(STATION_SHOLOSHAHAR_URL);
  const parts = useMemo(() => {
    const out: Array<{ geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; isTube: boolean }> = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const geo = m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const mat = raw.clone();
      const isTube = /Tube_lights/i.test(mat.name);
      mat.envMapIntensity = 0.72;
      if (isTube) mat.emissive = new THREE.Color('#FFD27A');
      mat.needsUpdate = true;
      out.push({ geometry: geo, material: mat, isTube });
    });
    return out;
  }, [gltf.scene]);

  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpCol = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    return () => {
      parts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [parts]);

  useEffect(() => {
    parts.forEach((p) => {
      if (p.isTube) {
        p.material.emissiveIntensity = isLight ? 0.25 : 2.1;
      } else {
        p.material.emissive.set(isLight ? '#000000' : '#3C2812');
        p.material.emissiveIntensity = isLight ? 0 : 0.14;
      }
    });
  }, [parts, isLight]);

  useEffect(() => {
    const hasSel = dimCity || items.some((i) => i.isSelected);
    // Compact scale (~3.2m long) so Sholashahar fits district building plots cleanly
    const basePlotScale = 0.36;
    items.forEach((b, idx) => {
      const timeSc = b.isTimeOutside ? 0.78 : 1;
      const sc =
        b.scale *
        basePlotScale *
        timeSc *
        (b.isSelected ? 1.05 : b.isConnected ? 1.02 : 1) *
        Math.max(0.01, revealProgress);
      dummy.position.set(b.posX, b.isTimeOutside ? 0.14 : 0.285, b.posZ);
      dummy.rotation.set(0, b.rotationY, 0);
      dummy.scale.set(sc, sc * 1.35, sc * 1.15);
      dummy.updateMatrix();

      if (b.isTimeOutside) tmpCol.set('#96A4B0');
      else if (b.isFilteredOut) tmpCol.set('#6E7A85');
      else if (hasSel && !b.isSelected && !b.isConnected) tmpCol.set(isLight ? '#B8C1C8' : '#6A7682');
      else if (!isLight && !b.isLit) tmpCol.set('#627080');
      else if (b.isHovered || b.isSelected) tmpCol.set('#FFF4DC');
      else if (!isLight && b.isLit) tmpCol.set('#FFECC9');
      else tmpCol.set('#FFFFFF');

      meshRefs.current.forEach((m) => {
        if (!m) return;
        m.setMatrixAt(idx, dummy.matrix);
        m.setColorAt(idx, tmpCol);
      });
    });
    meshRefs.current.forEach((m) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }, [items, parts, isLight, dimCity, revealProgress, dummy, tmpCol]);

  if (items.length === 0) return null;

  return (
    <group>
      {parts.map((part, pIdx) => (
        <instancedMesh
          key={`ustation-${pIdx}`}
          ref={(el) => {
            meshRefs.current[pIdx] = el;
          }}
          args={[part.geometry, part.material, items.length]}
          castShadow={!part.isTube}
          receiveShadow
          raycast={NOOP_RAYCAST}
          frustumCulled={false}
        />
      ))}
      {items.map((b) => (
        <mesh
          key={`shit-${b.id}`}
          position={[b.posX, 0.285 + b.scale * 0.5, b.posZ]}
          onPointerOver={(e) => {
            if (dimCity) return;
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
            onHoverEnter(b.id);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'auto';
            onHoverLeave();
          }}
          onClick={(e) => {
            if (dimCity) return;
            e.stopPropagation();
            if (e.delta > 6) return;
            if (lightSwitchMode) onToggleLight(b.id);
            else {
              onEnsureLit(b.id);
              onSelect(b.memoryId);
            }
          }}
        >
          <boxGeometry args={[3.3 * b.scale, 1.1 * b.scale, 1.7 * b.scale]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
};

export const UploadedStationBatch: React.FC<{
  items: UploadedHouseItem[];
  isLight: boolean;
  dimCity: boolean;
  revealProgress: number;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <StationBatchInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Instanced Modular Rail Track Segments (sleepers + twin steel rails)
// ---------------------------------------------------------------------------
export interface RailTrackSegmentPlacement {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const RailTrackBatchInner: React.FC<{ segments: RailTrackSegmentPlacement[] }> = ({ segments }) => {
  const gltf = useGLTF(RAIL_TRACK_SEGMENT_URL);
  const parts = useMemo(() => {
    const out: Array<{ geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }> = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const geo = m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const mat = raw.clone();
      mat.envMapIntensity = 0.78;
      mat.needsUpdate = true;
      out.push({ geometry: geo, material: mat });
    });
    return out;
  }, [gltf.scene]);

  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    return () => {
      parts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [parts]);

  useEffect(() => {
    segments.forEach((seg, idx) => {
      dummy.position.set(seg.x, seg.y, seg.z);
      dummy.rotation.set(0, seg.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      meshRefs.current.forEach((m) => m?.setMatrixAt(idx, dummy.matrix));
    });
    meshRefs.current.forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, [segments, parts, dummy]);

  if (segments.length === 0) return null;

  return (
    <group>
      {parts.map((part, pIdx) => (
        <instancedMesh
          key={`rail-seg-${pIdx}`}
          ref={(el) => {
            meshRefs.current[pIdx] = el;
          }}
          args={[part.geometry, part.material, segments.length]}
          castShadow
          receiveShadow
          raycast={NOOP_RAYCAST}
          frustumCulled={false}
        />
      ))}
    </group>
  );
};

export const UploadedRailTrackBatch: React.FC<{
  segments: RailTrackSegmentPlacement[];
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <RailTrackBatchInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Uploaded Locomotives & Wagons (Steam Valley Railroad + Low-Poly Train Pack)
// ---------------------------------------------------------------------------
const HEADLAMP_POS: Partial<Record<TrainCarVariant, [number, number, number]>> = {
  'steam-loco': [0, 0.34, 1.33],
  'pack-loco': [0, 0.34, 0.82],
};

const TrainCarInner: React.FC<{
  variant: TrainCarVariant;
  isLight: boolean;
}> = ({ variant, isLight }) => {
  const gltf = useGLTF(TRAIN_URLS[variant]);
  const { clone, disposables } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const disp: Array<{ dispose: () => void }> = [];
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const idxCount = m.geometry?.index ? m.geometry.index.count : m.geometry?.attributes?.position?.count ?? 0;
      m.castShadow = idxCount > 500;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      if (raw) {
        const mat = raw.clone();
        mat.envMapIntensity = 0.78;
        mat.needsUpdate = true;
        m.material = mat;
        disp.push(mat);
      }
    });
    return { clone: c, disposables: disp };
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      disposables.forEach((d) => d.dispose());
    };
  }, [disposables]);

  const lampPos = HEADLAMP_POS[variant];

  return (
    <group>
      <primitive object={clone} />
      {lampPos && (
        <group position={lampPos}>
          <mesh raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[0.048, 8, 8]} />
            <meshBasicMaterial color={isLight ? '#FFF4CE' : '#FFE7A8'} toneMapped={false} />
          </mesh>
          {!isLight && (
            <mesh raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.16, 10, 10]} />
              <meshBasicMaterial
                color="#FFD27D"
                transparent
                opacity={0.28}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
};

export const UploadedTrainCarModel: React.FC<{
  variant: TrainCarVariant;
  isLight: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <TrainCarInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Instanced Garden Wooden Chair & Table Sets (replaces procedural benches)
// ---------------------------------------------------------------------------
export interface GardenChairTableItem {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale?: number;
}

const GardenChairTableBatchInner: React.FC<{ items: GardenChairTableItem[] }> = ({ items }) => {
  const gltf = useGLTF(GARDEN_CHAIR_TABLE_URL);
  const parts = useMemo(() => {
    const out: Array<{ geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }> = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const geo = m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const mat = raw.clone();
      mat.envMapIntensity = 0.72;
      mat.needsUpdate = true;
      out.push({ geometry: geo, material: mat });
    });
    return out;
  }, [gltf.scene]);

  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    return () => {
      parts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [parts]);

  useEffect(() => {
    items.forEach((it, idx) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, it.yaw, 0);
      dummy.scale.setScalar(it.scale ?? 1);
      dummy.updateMatrix();
      meshRefs.current.forEach((m) => m?.setMatrixAt(idx, dummy.matrix));
    });
    meshRefs.current.forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, [items, parts, dummy]);

  if (items.length === 0) return null;

  return (
    <group>
      {parts.map((part, pIdx) => (
        <instancedMesh
          key={`gct-${pIdx}`}
          ref={(el) => {
            meshRefs.current[pIdx] = el;
          }}
          args={[part.geometry, part.material, items.length]}
          castShadow
          receiveShadow
          raycast={NOOP_RAYCAST}
          frustumCulled={false}
        />
      ))}
    </group>
  );
};

export const UploadedGardenChairTableBatch: React.FC<{
  items: GardenChairTableItem[];
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <ProceduralFallbackGate fallback={fallback}>
    <GardenChairTableBatchInner {...rest} />
  </ProceduralFallbackGate>
);

// ---------------------------------------------------------------------------
// Arched Wooden Bridge (connects islands/plots for lantern-wood spans)
// ---------------------------------------------------------------------------
const WoodenBridgeInner: React.FC<{ length: number; width?: number }> = ({ length, width = 1.95 }) => {
  const gltf = useGLTF(WOODEN_BRIDGE_URL);
  const { clone, disposables } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const disp: Array<{ dispose: () => void }> = [];
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const idxCount = m.geometry?.index ? m.geometry.index.count : m.geometry?.attributes?.position?.count ?? 0;
      m.castShadow = idxCount > 500;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      if (raw) {
        const mat = raw.clone();
        mat.envMapIntensity = 0.72;
        mat.needsUpdate = true;
        m.material = mat;
        disp.push(mat);
      }
    });
    return { clone: c, disposables: disp };
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      disposables.forEach((d) => d.dispose());
    };
  }, [disposables]);

  // Base wooden-bridge.glb is 1.893 (X) x 1.227 (Y) x 4.0 (Z)
  const sx = width / 1.893;
  const sz = Math.max(0.5, length) / 4.0;
  const sy = Math.min(1.15, Math.max(0.68, length / 6.8));

  return (
    <group scale={[sx, sy, sz]}>
      <primitive object={clone} />
    </group>
  );
};

export const UploadedWoodenBridgeModel: React.FC<{
  length: number;
  width?: number;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <WoodenBridgeInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Wooden Rowboat with Oars (replaces procedural sampan boats)
// ---------------------------------------------------------------------------
const WoodenBoatInner: React.FC = () => {
  const gltf = useGLTF(WOODEN_BOAT_URL);
  const { clone, disposables } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const disp: Array<{ dispose: () => void }> = [];
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const idxCount = m.geometry?.index ? m.geometry.index.count : m.geometry?.attributes?.position?.count ?? 0;
      m.castShadow = idxCount > 500;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      if (raw) {
        const mat = raw.clone();
        mat.envMapIntensity = 0.82;
        mat.needsUpdate = true;
        m.material = mat;
        disp.push(mat);
      }
    });
    return { clone: c, disposables: disp };
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      disposables.forEach((d) => d.dispose());
    };
  }, [disposables]);

  return <primitive object={clone} />;
};

export const UploadedWoodenBoatModel: React.FC<{ fallback: React.ReactNode }> = ({ fallback }) => (
  <ProceduralFallbackGate fallback={fallback}>
    <WoodenBoatInner />
  </ProceduralFallbackGate>
);

// ---------------------------------------------------------------------------
// Uploaded Shop Stalls & Corner Bistro (shop-01 & shop-02)
// ---------------------------------------------------------------------------
const ShopModelInner: React.FC<{
  variant: ShopVariant;
  lit: boolean;
  isLight: boolean;
}> = ({ variant, lit, isLight }) => {
  const gltf = useGLTF(SHOP_URLS[variant]);
  const { clone, mats, disposables } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const outMats: THREE.MeshStandardMaterial[] = [];
    const disp: Array<{ dispose: () => void }> = [];
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const idxCount = m.geometry?.index ? m.geometry.index.count : m.geometry?.attributes?.position?.count ?? 0;
      m.castShadow = idxCount > 500;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      if (raw) {
        const mat = raw.clone();
        mat.envMapIntensity = 0.78;
        if (mat.name === 'XI_FS_Shop_body_mat') {
          mat.transparent = false;
          mat.opacity = 1.0;
        }
        mat.needsUpdate = true;
        m.material = mat;
        outMats.push(mat);
        disp.push(mat);
      }
    });
    return { clone: c, mats: outMats, disposables: disp };
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      disposables.forEach((d) => d.dispose());
    };
  }, [disposables]);

  useEffect(() => {
    const glow = lit && !isLight;
    mats.forEach((mat) => {
      if (glow) {
        mat.emissive.set('#3B2A14');
        mat.emissiveIntensity = 0.24;
      } else {
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }
    });
  }, [mats, lit, isLight]);

  const showWarmLantern = lit;
  const lanternPos: [number, number, number] =
    variant === 'shop-01' ? [0, 0.96, 0.28] : [0, 0.72, 0.88];

  return (
    <group>
      <primitive object={clone} />
      {showWarmLantern && (
        <group position={lanternPos}>
          <mesh raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[0.06, 8, 8]} />
            <meshBasicMaterial color={isLight ? '#FFF4D8' : '#FFE4A0'} toneMapped={false} />
          </mesh>
          {!isLight && (
            <mesh raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.28, 10, 10]} />
              <meshBasicMaterial
                color="#FFD07A"
                transparent
                opacity={0.22}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
};

export const UploadedShopModel: React.FC<{
  variant: ShopVariant;
  lit: boolean;
  isLight: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <ShopModelInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Realistic Swaying Palm Tree (maintains wind physics matching other trees)
// ---------------------------------------------------------------------------
const PalmTreeInner: React.FC<{
  scale?: number;
  phase?: number;
  reducedMotion?: boolean;
  calmMode?: boolean;
}> = ({ scale = 1, phase = 0, reducedMotion = false, calmMode = false }) => {
  const gltf = useGLTF(PALM_TREE_URL);
  const groupRef = useRef<THREE.Group>(null);
  const { clone, disposables } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const disp: Array<{ dispose: () => void }> = [];
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const idxCount = m.geometry?.index ? m.geometry.index.count : m.geometry?.attributes?.position?.count ?? 0;
      m.castShadow = idxCount > 500;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      if (raw) {
        const mat = raw.clone();
        mat.envMapIntensity = 0.72;
        if (/frond/i.test(mat.name)) {
          mat.alphaTest = 0.42;
          mat.transparent = false;
          mat.side = THREE.DoubleSide;
          m.castShadow = false;
        } else {
          m.castShadow = true;
        }
        mat.needsUpdate = true;
        m.material = mat;
        disp.push(mat);
      }
    });
    return { clone: c, disposables: disp };
  }, [gltf.scene]);

  useEffect(() => () => disposables.forEach((d) => d.dispose()), [disposables]);

  useFrame(({ clock }) => {
    if (!groupRef.current || reducedMotion) return;
    const t = clock.getElapsedTime();
    const amp = calmMode ? 0.018 : 0.042;
    groupRef.current.rotation.z = Math.sin(t * 1.15 + phase) * amp;
    groupRef.current.rotation.x = Math.cos(t * 0.85 + phase * 1.3) * (amp * 0.65);
  });

  return (
    <group ref={groupRef} scale={scale}>
      <primitive object={clone} />
    </group>
  );
};

export const UploadedPalmTreeModel: React.FC<{
  scale?: number;
  phase?: number;
  reducedMotion?: boolean;
  calmMode?: boolean;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <PalmTreeInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Instanced Dream District Houses (Ancient Stone House & Modern 3D Cottage)
// ---------------------------------------------------------------------------
const DreamHouseBatchInner: React.FC<{
  modelIndex: 0 | 1;
  items: UploadedHouseItem[];
  isLight: boolean;
  dimCity: boolean;
  revealProgress: number;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
}> = ({
  modelIndex,
  items,
  isLight,
  dimCity,
  revealProgress,
  lightSwitchMode,
  onSelect,
  onEnsureLit,
  onToggleLight,
  onHoverEnter,
  onHoverLeave,
}) => {
  const gltf = useGLTF(DREAM_HOUSE_URLS[modelIndex]);
  const dreamGlassLitCol = useMemo(() => new THREE.Color('#FFD27D'), []);
  const dreamGlassDimCol = useMemo(() => new THREE.Color('#7393AD'), []);
  const parts = useMemo(() => {
    const out: Array<{ geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; isGlass: boolean }> = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const geo = m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const mat = raw.clone();
      const isGlass = /szklo|glass/i.test(mat.name);
      mat.envMapIntensity = isGlass ? 1.1 : 0.72;
      if (/palm/i.test(mat.name)) {
        mat.alphaTest = 0.42;
        mat.transparent = false;
        mat.side = THREE.DoubleSide;
      }
      if (isGlass) {
        mat.emissive = new THREE.Color('#FFD27A');
      }
      mat.needsUpdate = true;
      out.push({ geometry: geo, material: mat, isGlass });
    });
    return out;
  }, [gltf.scene]);

  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpCol = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    return () => {
      parts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [parts]);

  useEffect(() => {
    parts.forEach((p) => {
      if (p.isGlass) {
        p.material.emissiveIntensity = isLight ? 0.1 : 1.55;
      } else {
        p.material.emissive.set(isLight ? '#000000' : '#3C2812');
        p.material.emissiveIntensity = isLight ? 0 : 0.16;
      }
    });
  }, [parts, isLight]);

  useEffect(() => {
    const hasSel = dimCity || items.some((i) => i.isSelected);
    // Normalize footprint to fit Dream District plots cleanly without overlapping the urn statue or neighbors
    const basePlotScale = modelIndex === 0 ? 0.68 : 0.66;
    items.forEach((b, idx) => {
      const timeSc = b.isTimeOutside ? 0.78 : 1;
      const sc =
        b.scale *
        basePlotScale *
        timeSc *
        (b.isSelected ? 1.05 : b.isConnected ? 1.02 : 1) *
        Math.max(0.01, revealProgress);
      dummy.position.set(b.posX, b.isTimeOutside ? 0.14 : 0.285, b.posZ);
      dummy.rotation.set(0, b.rotationY, 0);
      dummy.scale.set(sc, sc * (modelIndex === 0 ? 1.2 : 1.1), sc);
      dummy.updateMatrix();

      if (b.isTimeOutside) tmpCol.set('#96A4B0');
      else if (b.isFilteredOut) tmpCol.set('#6E7A85');
      else if (hasSel && !b.isSelected && !b.isConnected) tmpCol.set(isLight ? '#B8C1C8' : '#6A7682');
      else if (!isLight && !b.isLit) tmpCol.set('#627080');
      else if (b.isHovered || b.isSelected) tmpCol.set('#FFF4DC');
      else if (!isLight && b.isLit) tmpCol.set('#FFECC9');
      else tmpCol.set('#FFFFFF');

      meshRefs.current.forEach((m, pIdx) => {
        if (!m) return;
        m.setMatrixAt(idx, dummy.matrix);
        const part = parts[pIdx];
        if (part?.isGlass) {
          m.setColorAt(idx, b.isLit && !isLight ? dreamGlassLitCol : dreamGlassDimCol);
        } else {
          m.setColorAt(idx, tmpCol);
        }
      });
    });
    meshRefs.current.forEach((m) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }, [items, parts, modelIndex, isLight, dimCity, revealProgress, dummy, tmpCol]);

  if (items.length === 0) return null;

  return (
    <group>
      {parts.map((part, pIdx) => (
        <instancedMesh
          key={`dreamh-${modelIndex}-${pIdx}`}
          ref={(el) => {
            meshRefs.current[pIdx] = el;
          }}
          args={[part.geometry, part.material, items.length]}
          castShadow={!part.isGlass && (pIdx === 0 || (part.geometry.index ? part.geometry.index.count > 420 : false))}
          receiveShadow
          raycast={NOOP_RAYCAST}
          frustumCulled={false}
        />
      ))}
      {items.map((b) => (
        <mesh
          key={`dhit-${b.id}`}
          position={[b.posX, 0.285 + b.scale * 0.55, b.posZ]}
          onPointerOver={(e) => {
            if (dimCity) return;
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
            onHoverEnter(b.id);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'auto';
            onHoverLeave();
          }}
          onClick={(e) => {
            if (dimCity) return;
            e.stopPropagation();
            if (e.delta > 6) return;
            if (lightSwitchMode) onToggleLight(b.id);
            else {
              onEnsureLit(b.id);
              onSelect(b.memoryId);
            }
          }}
        >
          <cylinderGeometry args={[1.15 * b.scale, 1.15 * b.scale, 1.2 * b.scale, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
};

export const UploadedDreamHouseBatch: React.FC<{
  modelIndex: 0 | 1;
  items: UploadedHouseItem[];
  isLight: boolean;
  dimCity: boolean;
  revealProgress: number;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <DreamHouseBatchInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Childhood Lane Wooden Playset Structure (static ropes/seats hidden for live swings)
// ---------------------------------------------------------------------------
const PlaysetInner: React.FC = () => {
  const gltf = useGLTF(PLAYSET_URL);
  const { clone, disposables } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const disp: Array<{ dispose: () => void }> = [];
    c.traverse((o) => {
      // Hide static seats & ropes so animated pivoted ropes + seats + children take over cleanly
      if (/^Swing(Ropes|Seats)/i.test(o.name)) {
        o.visible = false;
        return;
      }
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      if (raw) {
        const mat = raw.clone();
        mat.envMapIntensity = 0.75;
        mat.needsUpdate = true;
        m.material = mat;
        disp.push(mat);
      }
    });
    return { clone: c, disposables: disp };
  }, [gltf.scene]);

  useEffect(() => () => disposables.forEach((d) => d.dispose()), [disposables]);

  return <primitive object={clone} />;
};

export const UploadedPlaysetModel: React.FC<{ fallback: React.ReactNode }> = ({ fallback }) => (
  <ProceduralFallbackGate fallback={fallback}>
    <PlaysetInner />
  </ProceduralFallbackGate>
);

// ---------------------------------------------------------------------------
// Instanced Old Concrete Buildings (replaces in-plot Forgotten Station structures)
// ---------------------------------------------------------------------------
const ConcreteBuildingBatchInner: React.FC<{
  modelIndex: 0 | 1 | 2;
  items: UploadedHouseItem[];
  isLight: boolean;
  dimCity: boolean;
  revealProgress: number;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
}> = ({
  modelIndex,
  items,
  isLight,
  dimCity,
  revealProgress,
  lightSwitchMode,
  onSelect,
  onEnsureLit,
  onToggleLight,
  onHoverEnter,
  onHoverLeave,
}) => {
  const gltf = useGLTF(CONCRETE_BLDG_URLS[modelIndex]);
  const parts = useMemo(() => {
    const out: Array<{ geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }> = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const geo = m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const mat = raw.clone();
      mat.envMapIntensity = 0.7;
      mat.needsUpdate = true;
      out.push({ geometry: geo, material: mat });
    });
    return out;
  }, [gltf.scene]);

  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpCol = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    return () => {
      parts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [parts]);

  useEffect(() => {
    parts.forEach((p) => {
      p.material.emissive.set(isLight ? '#000000' : '#332618');
      p.material.emissiveIntensity = isLight ? 0 : 0.16;
    });
  }, [parts, isLight]);

  useEffect(() => {
    const hasSel = dimCity || items.some((i) => i.isSelected);
    items.forEach((b, idx) => {
      const timeSc = b.isTimeOutside ? 0.78 : 1;
      const sc =
        b.scale *
        0.95 *
        timeSc *
        (b.isSelected ? 1.05 : b.isConnected ? 1.02 : 1) *
        Math.max(0.01, revealProgress);
      dummy.position.set(b.posX, b.isTimeOutside ? 0.14 : 0.285, b.posZ);
      dummy.rotation.set(0, b.rotationY, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();

      if (b.isTimeOutside) tmpCol.set('#96A4B0');
      else if (b.isFilteredOut) tmpCol.set('#6E7A85');
      else if (hasSel && !b.isSelected && !b.isConnected) tmpCol.set(isLight ? '#B8C1C8' : '#6A7682');
      else if (!isLight && !b.isLit) tmpCol.set('#627080');
      else if (b.isHovered || b.isSelected) tmpCol.set('#FFF4DC');
      else if (!isLight && b.isLit) tmpCol.set('#F5E4C8');
      else tmpCol.set('#FFFFFF');

      meshRefs.current.forEach((m) => {
        if (!m) return;
        m.setMatrixAt(idx, dummy.matrix);
        m.setColorAt(idx, tmpCol);
      });
    });
    meshRefs.current.forEach((m) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }, [items, parts, isLight, dimCity, revealProgress, dummy, tmpCol]);

  if (items.length === 0) return null;

  return (
    <group>
      {parts.map((part, pIdx) => (
        <instancedMesh
          key={`cbldg-${modelIndex}-${pIdx}`}
          ref={(el) => {
            meshRefs.current[pIdx] = el;
          }}
          args={[part.geometry, part.material, items.length]}
          castShadow
          receiveShadow
          raycast={NOOP_RAYCAST}
          frustumCulled={false}
        />
      ))}
      {items.map((b) => (
        <mesh
          key={`chit-${b.id}`}
          position={[b.posX, 0.285 + b.scale * 0.85, b.posZ]}
          onPointerOver={(e) => {
            if (dimCity) return;
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
            onHoverEnter(b.id);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'auto';
            onHoverLeave();
          }}
          onClick={(e) => {
            if (dimCity) return;
            e.stopPropagation();
            if (e.delta > 6) return;
            if (lightSwitchMode) onToggleLight(b.id);
            else {
              onEnsureLit(b.id);
              onSelect(b.memoryId);
            }
          }}
        >
          <boxGeometry args={[2.25 * b.scale, 1.7 * b.scale, 2.25 * b.scale]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
};

export const UploadedConcreteBuildingBatch: React.FC<{
  modelIndex: 0 | 1 | 2;
  items: UploadedHouseItem[];
  isLight: boolean;
  dimCity: boolean;
  revealProgress: number;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <ConcreteBuildingBatchInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Instanced Learning Quarter Buildings (Police Station & Neoclassical Apartment)
// ---------------------------------------------------------------------------
const LearningBuildingBatchInner: React.FC<{
  modelIndex: 0 | 1 | 2;
  items: UploadedHouseItem[];
  isLight: boolean;
  dimCity: boolean;
  revealProgress: number;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
}> = ({
  modelIndex,
  items,
  isLight,
  dimCity,
  revealProgress,
  lightSwitchMode,
  onSelect,
  onEnsureLit,
  onToggleLight,
  onHoverEnter,
  onHoverLeave,
}) => {
  const gltf = useGLTF(LEARNING_BLDG_URLS[modelIndex]);
  const parts = useMemo(() => {
    const out: Array<{
      geometry: THREE.BufferGeometry;
      material: THREE.MeshStandardMaterial;
      isGlass: boolean;
      castShadow: boolean;
    }> = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const geo = m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const mat = raw.clone();
      const isGlass = /glass/i.test(mat.name);
      const castShadow =
        /pbr_window_glass/i.test(mat.name) ||
        (!isGlass &&
          !/cast_iron|door_wood|white_painted_wood|in_co|ro_co|column2|walls|realistic_pbr_mat/i.test(
            mat.name
          ));
      mat.envMapIntensity = isGlass ? 1.05 : 0.72;
      if (/neo_body/i.test(mat.name)) mat.flatShading = true;
      if (isGlass) mat.emissive = new THREE.Color('#FFD27A');
      mat.needsUpdate = true;
      out.push({ geometry: geo, material: mat, isGlass, castShadow });
    });
    return out;
  }, [gltf.scene]);

  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpCol = useMemo(() => new THREE.Color(), []);
  const learnGlassLitCol = useMemo(() => new THREE.Color('#FFD27D'), []);
  const learnGlassDimCol = useMemo(() => new THREE.Color('#7090AD'), []);

  useEffect(() => {
    return () => {
      parts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [parts]);

  useEffect(() => {
    parts.forEach((p) => {
      if (p.isGlass) {
        p.material.emissiveIntensity = isLight ? 0.1 : 1.5;
      } else {
        p.material.emissive.set(isLight ? '#000000' : '#332618');
        p.material.emissiveIntensity = isLight ? 0 : 0.15;
      }
    });
  }, [parts, isLight]);

  useEffect(() => {
    const hasSel = dimCity || items.some((i) => i.isSelected);
    const basePlotScale = modelIndex === 0 ? 0.86 : modelIndex === 1 ? 0.82 : 0.76;
    items.forEach((b, idx) => {
      const timeSc = b.isTimeOutside ? 0.78 : 1;
      const sc =
        b.scale *
        basePlotScale *
        timeSc *
        (b.isSelected ? 1.05 : b.isConnected ? 1.02 : 1) *
        Math.max(0.01, revealProgress);
      dummy.position.set(b.posX, b.isTimeOutside ? 0.14 : 0.285, b.posZ);
      dummy.rotation.set(0, b.rotationY, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();

      if (b.isTimeOutside) tmpCol.set('#96A4B0');
      else if (b.isFilteredOut) tmpCol.set('#6E7A85');
      else if (hasSel && !b.isSelected && !b.isConnected) tmpCol.set(isLight ? '#B8C1C8' : '#6A7682');
      else if (!isLight && !b.isLit) tmpCol.set('#627080');
      else if (b.isHovered || b.isSelected) tmpCol.set('#FFF4DC');
      else if (!isLight && b.isLit) tmpCol.set('#F5E4C8');
      else tmpCol.set('#FFFFFF');

      meshRefs.current.forEach((m, pIdx) => {
        if (!m) return;
        m.setMatrixAt(idx, dummy.matrix);
        const part = parts[pIdx];
        if (part?.isGlass) {
          m.setColorAt(idx, b.isLit && !isLight ? learnGlassLitCol : learnGlassDimCol);
        } else {
          m.setColorAt(idx, tmpCol);
        }
      });
    });
    meshRefs.current.forEach((m) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }, [items, parts, modelIndex, isLight, dimCity, revealProgress, dummy, tmpCol]);

  if (items.length === 0) return null;

  return (
    <group>
      {parts.map((part, pIdx) => (
        <instancedMesh
          key={`lbldg-${modelIndex}-${pIdx}`}
          ref={(el) => {
            meshRefs.current[pIdx] = el;
          }}
          args={[part.geometry, part.material, items.length]}
          castShadow={part.castShadow}
          receiveShadow
          raycast={NOOP_RAYCAST}
          frustumCulled={false}
        />
      ))}
      {items.map((b) => (
        <mesh
          key={`lhit-${b.id}`}
          position={[b.posX, 0.285 + b.scale * 0.65, b.posZ]}
          onPointerOver={(e) => {
            if (dimCity) return;
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
            onHoverEnter(b.id);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'auto';
            onHoverLeave();
          }}
          onClick={(e) => {
            if (dimCity) return;
            e.stopPropagation();
            if (e.delta > 6) return;
            if (lightSwitchMode) onToggleLight(b.id);
            else if (b.memoryId) {
              onEnsureLit(b.id);
              onSelect(b.memoryId);
            }
          }}
        >
          <boxGeometry
            args={
              modelIndex === 2
                ? [1.7 * b.scale, 1.8 * b.scale, 1.7 * b.scale]
                : [2.7 * b.scale, 1.35 * b.scale, 2.0 * b.scale]
            }
          />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
};

export const UploadedLearningBuildingBatch: React.FC<{
  modelIndex: 0 | 1 | 2;
  items: UploadedHouseItem[];
  isLight: boolean;
  dimCity: boolean;
  revealProgress: number;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <LearningBuildingBatchInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Instanced Moscow Double-Arm Street Lamps (bridges, houses, stores, stations)
// ---------------------------------------------------------------------------
export interface MoscowLampPlacement {
  id: string;
  x: number;
  y?: number;
  z: number;
  rotationY?: number;
  lit: boolean;
}

const MoscowLampsBatchInner: React.FC<{
  lamps: MoscowLampPlacement[];
  isLight: boolean;
  lightSwitchMode: boolean;
  onToggleLight: (id: string) => void;
  onSelectMemory?: (memoryId: string) => void;
}> = ({ lamps, isLight, lightSwitchMode, onToggleLight, onSelectMemory }) => {
  const gltf = useGLTF(LAMP_MOSCOW_URL);
  const lampParts = useMemo(() => {
    const parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }> = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const geo = m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const mat = raw.clone();
      mat.envMapIntensity = 0.85;
      mat.needsUpdate = true;
      parts.push({ geometry: geo, material: mat });
    });
    return parts;
  }, [gltf.scene]);

  const postRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  const haloRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    return () => {
      lampParts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [lampParts]);

  useEffect(() => {
    const twinX = [-0.168, 0.168];
    const bulbY = 1.445;

    lamps.forEach((l, i) => {
      const ly = l.y ?? 0.285;
      const rot = l.rotationY ?? 0;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);

      dummy.position.set(l.x, ly, l.z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      postRefs.current.forEach((pm) => pm?.setMatrixAt(i, dummy.matrix));

      const showGlow = l.lit && !isLight;
      tmpColor.set(showGlow ? '#FFE9B8' : l.lit ? '#FFF4D8' : '#64707C');
      if (showGlow) tmpColor.multiplyScalar(1.38);

      twinX.forEach((ox, gIdx) => {
        const bi = i * 2 + gIdx;
        const wx = l.x + ox * cosR;
        const wz = l.z - ox * sinR;
        dummy.position.set(wx, ly + bulbY, wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(l.lit ? 1 : 0.9);
        dummy.updateMatrix();
        bulbRef.current?.setMatrixAt(bi, dummy.matrix);
        bulbRef.current?.setColorAt(bi, tmpColor);

        dummy.scale.setScalar(showGlow ? 1 : 0.001);
        dummy.updateMatrix();
        haloRef.current?.setMatrixAt(bi, dummy.matrix);
      });
    });

    postRefs.current.forEach((pm) => {
      if (!pm) return;
      pm.instanceMatrix.needsUpdate = true;
    });
    if (bulbRef.current) {
      bulbRef.current.instanceMatrix.needsUpdate = true;
      if (bulbRef.current.instanceColor) bulbRef.current.instanceColor.needsUpdate = true;
    }
    if (haloRef.current) {
      haloRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [lamps, isLight, dummy, tmpColor]);

  if (lamps.length === 0) return null;

  return (
    <group>
      {lampParts.map((part, pIdx) => (
        <instancedMesh
          key={`moscow-lamp-${pIdx}`}
          ref={(el) => {
            postRefs.current[pIdx] = el;
          }}
          args={[part.geometry, part.material, lamps.length]}
          castShadow
          receiveShadow
          raycast={NOOP_RAYCAST}
          frustumCulled={false}
        />
      ))}

      {/* Twin warm glowing glass globes mounted inside both Moscow lantern hoods */}
      <instancedMesh
        ref={bulbRef}
        args={[undefined, undefined, lamps.length * 2]}
        raycast={NOOP_RAYCAST}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.056, 8, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* Soft additive golden night bloom halos */}
      <instancedMesh
        ref={haloRef}
        args={[undefined, undefined, lamps.length * 2]}
        raycast={NOOP_RAYCAST}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.16, 8, 8]} />
        <meshBasicMaterial
          color="#FFCF86"
          transparent
          opacity={0.22}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>

      {/* Clickable hitboxes for light-switch toggling & lamp story notes */}
      {lamps.map((l) => (
        <mesh
          key={`lhit-${l.id}`}
          position={[l.x, (l.y ?? 0.285) + 0.85, l.z]}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'auto';
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (lightSwitchMode || !onSelectMemory) {
              onToggleLight(l.id);
              return;
            }
            onSelectMemory(`elem-${l.id}`);
          }}
        >
          <cylinderGeometry args={[0.26, 0.26, 1.75, 6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
};

export const UploadedMoscowLampsBatch: React.FC<{
  lamps: MoscowLampPlacement[];
  isLight: boolean;
  lightSwitchMode: boolean;
  onToggleLight: (id: string) => void;
  onSelectMemory?: (memoryId: string) => void;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <ProceduralFallbackGate fallback={fallback}>
    <MoscowLampsBatchInner {...rest} />
  </ProceduralFallbackGate>
);

// ---------------------------------------------------------------------------
// Instanced Uploaded Houses (Modern Villa, Heritage Townhouse, Apartment Block)
// ---------------------------------------------------------------------------
export interface UploadedHouseItem {
  id: string;
  memoryId: string;
  posX: number;
  posZ: number;
  rotationY: number;
  scale: number;
  eventYear: number;
  isSelected: boolean;
  isHovered: boolean;
  isConnected: boolean;
  isFilteredOut: boolean;
  isTimeOutside: boolean;
  isLit: boolean;
}

interface HousePart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  isWindowGlow: boolean;
  isGlass: boolean;
}

function extractHouseParts(scene: THREE.Object3D): HousePart[] {
  scene.updateMatrixWorld(true);
  const parts: HousePart[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    const geo = m.geometry.clone();
    geo.applyMatrix4(m.matrixWorld);
    const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    const mat = raw.clone();
    const isWindowGlow = mat.name === 'm31';
    const isGlass = mat.name === 'm32';
    mat.envMapIntensity = isGlass ? 1.15 : 0.72;
    if (isGlass) {
      mat.transparent = true;
      mat.opacity = 0.42;
      mat.roughness = 0.08;
      mat.metalness = 0.25;
    }
    if (isWindowGlow) {
      mat.emissive = new THREE.Color('#FFBE66');
      mat.roughness = 0.15;
    }
    mat.needsUpdate = true;
    parts.push({ geometry: geo, material: mat, isWindowGlow, isGlass });
  });
  return parts;
}

const HouseBatchInner: React.FC<{
  modelIndex: 0 | 1 | 2;
  items: UploadedHouseItem[];
  isLight: boolean;
  dimCity: boolean;
  revealProgress: number;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
}> = ({
  modelIndex,
  items,
  isLight,
  dimCity,
  revealProgress,
  lightSwitchMode,
  onSelect,
  onEnsureLit,
  onToggleLight,
  onHoverEnter,
  onHoverLeave,
}) => {
  const gltf = useGLTF(HOUSE_MODEL_URLS[modelIndex]);
  const houseGlassLitCol = useMemo(() => new THREE.Color('#FFD27D'), []);
  const houseGlassDimCol = useMemo(() => new THREE.Color('#6F8FA4'), []);
  const parts = useMemo(() => extractHouseParts(gltf.scene), [gltf.scene]);
  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpCol = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    return () => {
      parts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [parts]);

  useEffect(() => {
    parts.forEach((p) => {
      if (p.isWindowGlow) {
        p.material.emissiveIntensity = isLight ? 0.12 : 1.6;
        p.material.color.set(isLight ? '#7FA2B8' : '#FFD48A');
      } else {
        p.material.emissive.set(isLight ? '#000000' : '#3C2812');
        p.material.emissiveIntensity = isLight ? 0 : 0.16;
      }
    });
  }, [parts, isLight]);

  useEffect(() => {
    const hasSel = dimCity || items.some((i) => i.isSelected);
    items.forEach((b, idx) => {
      const timeSc = b.isTimeOutside ? 0.78 : 1;
      const sc =
        b.scale *
        timeSc *
        (b.isSelected ? 1.05 : b.isConnected ? 1.02 : 1) *
        Math.max(0.01, revealProgress);
      dummy.position.set(b.posX, b.isTimeOutside ? 0.14 : 0.285, b.posZ);
      dummy.rotation.set(0, b.rotationY, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();

      if (b.isTimeOutside) tmpCol.set('#96A4B0');
      else if (b.isFilteredOut) tmpCol.set('#6E7A85');
      else if (hasSel && !b.isSelected && !b.isConnected) tmpCol.set(isLight ? '#B8C1C8' : '#6A7682');
      else if (!isLight && !b.isLit) tmpCol.set('#627080');
      else if (b.isHovered || b.isSelected) tmpCol.set('#FFF4DC');
      else if (!isLight && b.isLit) tmpCol.set('#FFECC9');
      else tmpCol.set('#FFFFFF');

      meshRefs.current.forEach((m, pIdx) => {
        if (!m) return;
        m.setMatrixAt(idx, dummy.matrix);
        const part = parts[pIdx];
        if (part?.isWindowGlow) {
          m.setColorAt(idx, b.isLit && !isLight ? houseGlassLitCol : houseGlassDimCol);
        } else {
          m.setColorAt(idx, tmpCol);
        }
      });
    });
    meshRefs.current.forEach((m) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }, [items, parts, isLight, dimCity, revealProgress, dummy, tmpCol]);

  if (items.length === 0) return null;

  return (
    <group>
      {parts.map((part, pIdx) => (
        <instancedMesh
          key={`uhouse-${modelIndex}-${pIdx}`}
          ref={(el) => {
            meshRefs.current[pIdx] = el;
          }}
          args={[part.geometry, part.material, items.length]}
          castShadow={!part.isGlass && (pIdx === 0 || (part.geometry.index ? part.geometry.index.count > 420 : false))}
          receiveShadow
          raycast={NOOP_RAYCAST}
          frustumCulled={false}
        />
      ))}
      {items.map((b) => {
        const hitH = modelIndex === 0 ? 2.5 : modelIndex === 1 ? 1.4 : 1.85;
        const hitR = modelIndex === 0 ? 0.96 : modelIndex === 1 ? 1.2 : 1.05;
        return (
          <mesh
            key={`uhit-${b.id}`}
            position={[b.posX, 0.285 + b.scale * (hitH * 0.5), b.posZ]}
            onPointerOver={(e) => {
              if (dimCity) return;
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
              onHoverEnter(b.id);
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'auto';
              onHoverLeave();
            }}
            onClick={(e) => {
              if (dimCity) return;
              e.stopPropagation();
              if (e.delta > 6) return;
              if (lightSwitchMode) onToggleLight(b.id);
              else {
                onEnsureLit(b.id);
                onSelect(b.memoryId);
              }
            }}
          >
            <cylinderGeometry args={[hitR * b.scale, hitR * b.scale, hitH * b.scale, 10]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
};

export const UploadedHouseBatch: React.FC<{
  modelIndex: 0 | 1 | 2;
  items: UploadedHouseItem[];
  isLight: boolean;
  dimCity: boolean;
  revealProgress: number;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <HouseBatchInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);

// ---------------------------------------------------------------------------
// Generic Single-Instance Uploaded Asset Renderer (for City Builder & Customizer)
// ---------------------------------------------------------------------------
const GenericAssetInner: React.FC<{
  url: string;
  lit?: boolean;
  isLight?: boolean;
  scale?: number;
}> = ({ url, lit = true, isLight = true, scale = 1 }) => {
  const gltf = useGLTF(url);
  const { clone, glowMats, disposables } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const glows: THREE.MeshStandardMaterial[] = [];
    const disp: Array<{ dispose: () => void }> = [];
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const idxCount = m.geometry?.index ? m.geometry.index.count : m.geometry?.attributes?.position?.count ?? 0;
      m.castShadow = idxCount > 240;
      m.receiveShadow = true;
      m.raycast = NOOP_RAYCAST;
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      if (raw) {
        const mat = raw.clone();
        mat.envMapIntensity = 0.74;
        if (mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.04 || /lamp|bulb|window|glass|light|lantern/i.test(mat.name))) {
          glows.push(mat);
        }
        mat.needsUpdate = true;
        m.material = mat;
        disp.push(mat);
      }
    });
    return { clone: c, glowMats: glows, disposables: disp };
  }, [gltf.scene]);

  useEffect(() => () => disposables.forEach((d) => d.dispose()), [disposables]);

  useEffect(() => {
    const targetIntensity = lit ? (isLight ? 0.55 : 1.75) : 0.05;
    glowMats.forEach((mat) => {
      mat.emissiveIntensity = targetIntensity;
    });
  }, [glowMats, lit, isLight]);

  return (
    <group scale={scale}>
      <primitive object={clone} />
    </group>
  );
};

export const UploadedGenericAssetModel: React.FC<{
  url: string;
  lit?: boolean;
  isLight?: boolean;
  scale?: number;
  fallback: React.ReactNode;
}> = ({ fallback, ...rest }) => (
  <AssetErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      <GenericAssetInner {...rest} />
    </Suspense>
  </AssetErrorBoundary>
);
