import { usePerformanceProfile } from '@/lib/performanceProfile';
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { CityHtml as Html } from '@/components/city/CityHtml';
import * as THREE from 'three';
import { DISTRICT_BY_ID, DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import {
  acquireSharedVariantBuildingBlueprints,
  type BuildingBlueprint,
  type BuildingVariantKey,
} from '@/components/city/buildingBlueprints';
import { acquireSharedCityTextureSet } from '@/components/city/cityTextures';
import { usePbrMaterial } from '@/components/city/pbrMaterials';
import { RealModel, useAssetAvailable, type RealModelInstance } from '@/components/city/RealModel';
import {
  UploadedConcreteBuildingBatch,
  UploadedDreamHouseBatch,
  UploadedHouseBatch,
  UploadedLearningBuildingBatch,
  UploadedShaheedMinarModel,
  type UploadedHouseItem,
} from '@/components/city/UploadedCityAssets';
import { getBuildingAssetId, getModelFootprintRadius } from '@/config/assetManifest';
import { LEARNING_ADDON_BUILDINGS } from '@/components/city/worldColliders';
import { resolveSceneItemTransform, type SceneItemTransform } from '@/config/worldElementsRegistry';
import { useQualityTier } from '@/lib/qualityTier';
import { hashString } from '@/lib/cityLayout';
import type { CityBuilding, DistrictId } from '@/lib/api/types';

interface BatchProps {
  themeMode: 'dark' | 'light';
  variantKey: BuildingVariantKey;
  useLowLod?: boolean;
  items: CityBuilding[];
  blueprint: BuildingBlueprint;
  plasterMap: THREE.CanvasTexture | null;
  clapboardMap: THREE.CanvasTexture | null;
  roofTileMap: THREE.CanvasTexture | null;
  awningStripeMap: THREE.CanvasTexture | null;
  selectedMemoryId: string | null;
  hoveredBuildingId: string | null;
  matchedMemoryIds: Set<string> | null;
  connectedMemoryIds: Set<string>;
  timeTravelActive: boolean;
  timeTravelRange: [number, number];
  revealProgress: number;
  dimCity: boolean;
  elementLights: Record<string, boolean>;
  lightSwitchMode: boolean;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHoverEnter: (buildingId: string) => void;
  onHoverLeave: () => void;
}

const BuildingTypeBatch: React.FC<BatchProps> = ({
  themeMode,
  items,
  useLowLod = true,
  blueprint: original,
  plasterMap,
  clapboardMap,
  roofTileMap,
  awningStripeMap,
  selectedMemoryId,
  hoveredBuildingId,
  matchedMemoryIds,
  connectedMemoryIds,
  timeTravelActive,
  timeTravelRange,
  revealProgress,
  dimCity,
  elementLights,
  lightSwitchMode,
  onSelect,
  onEnsureLit,
  onToggleLight,
  onHoverEnter,
  onHoverLeave,
}) => {
  const { spec, currentDpr } = usePerformanceProfile();
  const compact = spec.id === 'fallback' && currentDpr < 0.6 && useLowLod;
  // Keep each memory's original footprint, color, selection and light state.
  const blueprint = useMemo<BuildingBlueprint>(() => {
    if (!compact) return original;
    if (!original.walls.boundingBox) original.walls.computeBoundingBox();
    const size = original.walls.boundingBox!.getSize(new THREE.Vector3());
    const w = Math.max(0.65, size.x);
    const h = Math.max(0.55, size.y);
    const d = Math.max(0.65, size.z);
    return {
      ...original,
      walls: new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0),
      roof: new THREE.ConeGeometry(0.78, 0.55, 4).rotateY(Math.PI / 4)
        .scale(w, 1, d).translate(0, h + 0.275, 0),
      windows: new THREE.BoxGeometry(w + 0.015, 0.15, d + 0.015).translate(0, h * 0.62, 0),
      accent: undefined,
    };
  }, [original, compact]);
  useEffect(() => () => {
    if (blueprint === original) return;
    blueprint.walls.dispose();
    blueprint.roof.dispose();
    blueprint.windows.dispose();
  }, [blueprint, original]);

  const wallsRef = useRef<THREE.InstancedMesh>(null);
  const roofRef = useRef<THREE.InstancedMesh>(null);
  const accentRef = useRef<THREE.InstancedMesh>(null);
  const windowsRef = useRef<THREE.InstancedMesh>(null);
  const isLight = themeMode === 'light';

  const wallBaseColor = useMemo(() => new THREE.Color(blueprint.wallColor), [blueprint.wallColor]);
  const roofBaseColor = useMemo(() => new THREE.Color(blueprint.roofColor), [blueprint.roofColor]);
  const accentBaseColor = useMemo(
    () => new THREE.Color(blueprint.accentColor ?? '#4D755A'),
    [blueprint.accentColor]
  );
  const dimFactorColor = useMemo(
    () => new THREE.Color(isLight ? '#9FAAB3' : '#27333D'),
    [isLight]
  );
  const ghostColor = useMemo(() => new THREE.Color(isLight ? '#BCC8D2' : '#18222B'), [isLight]);
  const highlightBlendColor = useMemo(() => new THREE.Color('#F1E7D0'), []);
  const tempColor = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const hasSelection = Boolean(selectedMemoryId) || dimCity;

    items.forEach((b, idx) => {
      const isSelected = !dimCity && b.memoryId === selectedMemoryId;
      const isHovered = !dimCity && b.id === hoveredBuildingId;
      const isConnected = !dimCity && connectedMemoryIds.has(b.memoryId);
      const isPending = b.status === 'pending';
      const isSearchFilteredOut = Boolean(matchedMemoryIds && !matchedMemoryIds.has(b.memoryId));
      const isTimeOutside =
        timeTravelActive && (b.eventYear < timeTravelRange[0] || b.eventYear > timeTravelRange[1]);

      const storedLit = elementLights[b.id];
      const isBuildingLit = storedLit !== undefined ? storedLit : !isLight;

      const district = DISTRICT_BY_ID[b.districtId];
      const timeScale = isTimeOutside ? 0.78 : 1;
      const scale =
        b.scale *
        timeScale *
        (isSelected ? 1.06 : isConnected ? 1.03 : 1) *
        Math.max(0.01, revealProgress);

      dummy.position.set(b.posX, isTimeOutside ? 0.14 : 0.285, b.posZ);
      dummy.rotation.set(0, b.rotationY, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();

      wallsRef.current?.setMatrixAt(idx, dummy.matrix);
      roofRef.current?.setMatrixAt(idx, dummy.matrix);
      accentRef.current?.setMatrixAt(idx, dummy.matrix);
      windowsRef.current?.setMatrixAt(idx, dummy.matrix);

      // Wall tint priority
      if (isTimeOutside) {
        tempColor.copy(ghostColor);
      } else if (isSearchFilteredOut) {
        tempColor.copy(wallBaseColor).lerp(dimFactorColor, 0.75);
      } else if (hasSelection && !isSelected && !isConnected) {
        tempColor.copy(wallBaseColor).lerp(dimFactorColor, dimCity ? 0.65 : 0.48);
      } else if (isHovered || isSelected || isConnected) {
        tempColor.copy(wallBaseColor).lerp(highlightBlendColor, 0.18);
      } else {
        tempColor.copy(wallBaseColor);
      }
      wallsRef.current?.setColorAt(idx, tempColor);

      if (isTimeOutside) {
        tempColor.copy(ghostColor);
      } else if (isSearchFilteredOut) {
        tempColor.copy(roofBaseColor).lerp(dimFactorColor, 0.75);
      } else if (hasSelection && !isSelected && !isConnected) {
        tempColor.copy(roofBaseColor).lerp(dimFactorColor, dimCity ? 0.65 : 0.48);
      } else {
        tempColor.copy(roofBaseColor);
      }
      roofRef.current?.setColorAt(idx, tempColor);

      if (accentRef.current) {
        if (isTimeOutside) tempColor.copy(ghostColor);
        else if (isSearchFilteredOut) tempColor.copy(accentBaseColor).lerp(dimFactorColor, 0.75);
        else tempColor.copy(accentBaseColor);
        accentRef.current.setColorAt(idx, tempColor);
      }

      // Per-building interactive ON/OFF window illumination using meshBasicMaterial
      // Day mode: cool reflective slate glass; Night mode: warm amber emissive glow for controlled bloom
      const districtGlow =
        b.privacy === 'private'
          ? '#D1C3F2'
          : isPending
            ? '#CBE0EE'
            : district?.visualTheme.lightColor ?? '#FFCF7A';

      if (isTimeOutside || isSearchFilteredOut) {
        tempColor.set(isLight ? '#8FA3B2' : '#1E2833');
      } else if (!isBuildingLit) {
        // Explicit Lights OFF -> dark window panes
        tempColor.set(isLight ? '#617F94' : '#1E2B38');
      } else if (isSelected) {
        tempColor.set(isLight ? '#FCE7B2' : '#FFF0B8').multiplyScalar(isLight ? 1 : 1.32);
      } else if (isHovered || isConnected || (matchedMemoryIds && matchedMemoryIds.has(b.memoryId))) {
        tempColor.set(isLight ? '#D4E4EE' : '#FFDF92').multiplyScalar(isLight ? 1 : 1.2);
      } else if (hasSelection) {
        tempColor.set(isLight ? '#92ABC0' : districtGlow).multiplyScalar(isLight ? 0.92 : 0.55);
      } else if (isLight) {
        // Architectural daylight glass tint (avoids neon glowing panes at noon)
        tempColor.set('#7A9BB3').lerp(new THREE.Color(districtGlow), 0.14);
      } else {
        // Cinematic night warm window glow
        tempColor.set(districtGlow).multiplyScalar(1.18);
      }
      windowsRef.current?.setColorAt(idx, tempColor);
    });

    if (wallsRef.current) {
      wallsRef.current.instanceMatrix.needsUpdate = true;
      if (wallsRef.current.instanceColor) wallsRef.current.instanceColor.needsUpdate = true;
      wallsRef.current.computeBoundingSphere();
    }
    if (roofRef.current) {
      roofRef.current.instanceMatrix.needsUpdate = true;
      if (roofRef.current.instanceColor) roofRef.current.instanceColor.needsUpdate = true;
      roofRef.current.computeBoundingSphere();
    }
    if (accentRef.current) {
      accentRef.current.instanceMatrix.needsUpdate = true;
      if (accentRef.current.instanceColor) accentRef.current.instanceColor.needsUpdate = true;
      accentRef.current.computeBoundingSphere();
    }
    if (windowsRef.current) {
      windowsRef.current.instanceMatrix.needsUpdate = true;
      if (windowsRef.current.instanceColor) windowsRef.current.instanceColor.needsUpdate = true;
      windowsRef.current.computeBoundingSphere();
    }
  }, [
    blueprint,
    isLight,
    items,
    elementLights,
    selectedMemoryId,
    hoveredBuildingId,
    matchedMemoryIds,
    connectedMemoryIds,
    timeTravelActive,
    timeTravelRange,
    revealProgress,
    dimCity,
    wallBaseColor,
    roofBaseColor,
    accentBaseColor,
    dimFactorColor,
    ghostColor,
    highlightBlendColor,
    tempColor,
  ]);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (dimCity) return;
    e.stopPropagation();
    if (e.instanceId === undefined) return;
    const target = items[e.instanceId];
    if (!target) return;
    document.body.style.cursor = 'pointer';
    onHoverEnter(target.id);
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'auto';
    onHoverLeave();
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (dimCity) return;
    e.stopPropagation();
    if (e.delta > 6 || e.instanceId === undefined) return;
    const target = items[e.instanceId];
    if (!target) return;
    if (lightSwitchMode) {
      onToggleLight(target.id);
    } else {
      onEnsureLit(target.id);
      onSelect(target.memoryId);
    }
  };

  const { tier } = useQualityTier();
  const basicLighting = spec.maxPointLights <= 3;
  const assetId = items.length > 0 ? getBuildingAssetId(items[0].buildingType) : null;
  const realAvailability = useAssetAvailable(tier === 'realistic' ? assetId : null);
  const useRealModel =
    tier === 'realistic' && assetId !== null && (realAvailability.high || realAvailability.low);

  const realInstances = useMemo<RealModelInstance[]>(() => {
    if (!useRealModel) return [];
    const rise = Math.max(0.05, Math.min(1, revealProgress));
    return items.map((b) => {
      const inRange =
        !timeTravelActive || (b.eventYear >= timeTravelRange[0] && b.eventYear <= timeTravelRange[1]);
      const baseScale = (b.scale || 1) * (inRange ? 1 : 0.45);
      return {
        position: [b.posX, 0.285, b.posZ],
        rotation: [0, b.rotationY, 0],
        scale: [baseScale, baseScale * rise, baseScale],
      };
    });
  }, [useRealModel, items, revealProgress, timeTravelActive, timeTravelRange]);

  const wallPbrMat = usePbrMaterial(blueprint.useClapboard ? 'tex-wood' : 'tex-plaster', {
    enabled: !useRealModel,
    roughness: blueprint.useClapboard ? 0.78 : 0.72,
    metalness: 0.08,
    repeat: [2, 2],
    normalScale: 1.0,
    envMapIntensity: themeMode === 'light' ? 0.9 : 0.65,
  });
  const roofPbrMat = usePbrMaterial('tex-roof-tiles', {
    enabled: !useRealModel && !blueprint.useAwningStripe,
    roughness: 0.52,
    metalness: 0.2,
    repeat: [3, 3],
    normalScale: 1.15,
    envMapIntensity: themeMode === 'light' ? 1.0 : 0.75,
  });

  if (items.length === 0) return null;

  if (useRealModel && assetId) {
    const hitRadius = getModelFootprintRadius(assetId, 0.9);
    return (
      <group>
        <RealModel
          id={assetId}
          instances={realInstances}
          useLowLod={useLowLod}
          castShadow
          receiveShadow
          fallback={null}
        />
        {items.map((b) => {
          const s = b.scale || 1;
          return (
            <mesh
              key={`hit-${b.id}`}
              position={[b.posX, 0.285 + s * 0.85, b.posZ]}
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
              <cylinderGeometry args={[hitRadius * s, hitRadius * s, s * 1.7, 10]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          );
        })}
      </group>
    );
  }

  return (
    <group>
      <instancedMesh
        ref={wallsRef}
        args={[blueprint.walls, undefined, items.length]}
        material={wallPbrMat ?? undefined}
        castShadow
        receiveShadow
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        {basicLighting ? <meshLambertMaterial /> : !wallPbrMat && (
          <meshStandardMaterial
            map={blueprint.useClapboard ? clapboardMap : plasterMap}
            bumpMap={blueprint.useClapboard ? clapboardMap : plasterMap}
            bumpScale={0.9}
            roughness={0.7}
            metalness={0.1}
          />
        )}
      </instancedMesh>

      <instancedMesh
        ref={roofRef}
        args={[blueprint.roof, undefined, items.length]}
        material={roofPbrMat ?? undefined}
        castShadow
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        {basicLighting ? <meshLambertMaterial /> : !roofPbrMat && (
          <meshStandardMaterial
            map={blueprint.useAwningStripe ? awningStripeMap : roofTileMap}
            bumpMap={blueprint.useAwningStripe ? awningStripeMap : roofTileMap}
            bumpScale={1.2}
            roughness={0.48}
            metalness={0.26}
          />
        )}
      </instancedMesh>

      {blueprint.accent && (
        <instancedMesh
          ref={accentRef}
          args={[blueprint.accent, undefined, items.length]}
          castShadow
          onPointerMove={handlePointerMove}
          onPointerOut={handlePointerOut}
          onClick={handleClick}
        >
          {basicLighting ? <meshLambertMaterial /> : <meshStandardMaterial roughness={0.78} metalness={0.08} />}
        </instancedMesh>
      )}

      <instancedMesh
        ref={windowsRef}
        args={[blueprint.windows, undefined, items.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
};

interface InstancedCityBuildingsProps {
  themeMode?: 'dark' | 'light';
  useLowLod?: boolean;
  buildings: CityBuilding[];
  selectedMemoryId: string | null;
  hoveredBuildingId: string | null;
  risingBuildingId: string | null;
  matchedMemoryIds: Set<string> | null;
  connectedMemoryIds: Set<string>;
  timeTravelActive: boolean;
  timeTravelRange: [number, number];
  dimCity: boolean;
  reducedMotion: boolean;
  emptyDistrictIds: DistrictId[];
  elementLights: Record<string, boolean>;
  lightSwitchMode: boolean;
  sceneTransforms?: Record<string, SceneItemTransform>;
  onSelect: (memoryId: string) => void;
  onEnsureLit: (buildingId: string) => void;
  onToggleLight: (buildingId: string) => void;
  onHover: (buildingId: string | null) => void;
}

const NO_BUILDINGS: CityBuilding[] = [];

export const InstancedCityBuildings: React.FC<InstancedCityBuildingsProps> = ({
  themeMode = 'dark',
  useLowLod = true,
  buildings,
  selectedMemoryId,
  hoveredBuildingId,
  risingBuildingId,
  matchedMemoryIds,
  connectedMemoryIds,
  timeTravelActive,
  timeTravelRange,
  dimCity,
  reducedMotion,
  emptyDistrictIds,
  elementLights,
  lightSwitchMode,
  sceneTransforms,
  onSelect,
  onEnsureLit,
  onToggleLight,
  onHover,
}) => {
  const isLight = themeMode === 'light';
  const bpLease = useMemo(() => acquireSharedVariantBuildingBlueprints(), []);
  const texLease = useMemo(() => acquireSharedCityTextureSet(), []);
  const blueprints = bpLease.blueprints;
  const textures = texLease.textures;
  const revealProgress = 1;
  const hoverClearTimerRef = useRef<number | null>(null);
  const selectedRingRef = useRef<THREE.Mesh>(null);
  const selectedLightRef = useRef<THREE.PointLight>(null);
  const pendingShimmerRef = useRef<THREE.Group>(null);

  useEffect(() => {
    return () => {
      if (hoverClearTimerRef.current !== null) {
        window.clearTimeout(hoverClearTimerRef.current);
      }
      texLease.release();
      bpLease.release();
    };
  }, [bpLease, texLease]);

  const handleHoverEnter = (id: string) => {
    if (hoverClearTimerRef.current !== null) {
      window.clearTimeout(hoverClearTimerRef.current);
      hoverClearTimerRef.current = null;
    }
    if (hoveredBuildingId !== id) {
      onHover(id);
    }
  };

  const handleHoverLeave = () => {
    if (hoverClearTimerRef.current !== null) {
      window.clearTimeout(hoverClearTimerRef.current);
    }
    // Short debounce prevents 1-frame flicker when moving across wall/roof/window sub-meshes
    hoverClearTimerRef.current = window.setTimeout(() => {
      hoverClearTimerRef.current = null;
      onHover(null);
    }, 30);
  };

  useFrame((state, delta) => {
    if (selectedRingRef.current && !reducedMotion) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 2.6) * 0.08;
      selectedRingRef.current.scale.set(pulse, pulse, 1);
      selectedRingRef.current.rotation.z += delta * 0.4;
    }

    if (selectedLightRef.current) {
      if (!dimCity && selectedBuilding) {
        const base = isLight ? 0.85 : 2.8;
        selectedLightRef.current.intensity = reducedMotion
          ? base
          : base + Math.sin(state.clock.elapsedTime * 2.4) * (isLight ? 0.18 : 0.55);
      } else {
        selectedLightRef.current.intensity = 0;
      }
    }

    if (pendingShimmerRef.current && !reducedMotion) {
      pendingShimmerRef.current.children.forEach((child, idx) => {
        const s = 1 + Math.sin(state.clock.elapsedTime * 2.2 + idx) * 0.07;
        child.scale.set(s, s, 1);
      });
    }
  });

  const visibleBuildings = useMemo(
    () => buildings.filter((b) => b.id !== risingBuildingId && b.kind !== 'unfinished'),
    [buildings, risingBuildingId]
  );

  // Keep every memory interactive while avoiding GLB decoding on constrained GPUs.
  const { spec } = usePerformanceProfile();
  const simple = spec.assetDetailLevel !== 'full';
  const detailedBuildings = simple ? NO_BUILDINGS : visibleBuildings;

  const grouped = useMemo(() => {
    const map = new Map<BuildingVariantKey, CityBuilding[]>();
    for (const b of visibleBuildings) {
      if (!simple && (
        b.buildingType === 'house' ||
        b.buildingType === 'cafe' ||
        b.buildingType === 'garden' ||
        b.buildingType === 'station' ||
        b.buildingType === 'observatory' ||
        b.buildingType === 'school' ||
        b.buildingType === 'shaheed_monument'
      )) {
        continue; // Rendered via Uploaded* components
      }
      const variant: BuildingVariantKey = b.buildingType;
      const list = map.get(variant) ?? [];
      list.push(b);
      map.set(variant, list);
    }
    return map;
  }, [visibleBuildings, simple]);

  // Split house, cafe, and garden structures across the 3 new uploaded architectures
  // (0: Stylized Ochre Townhouse, 1: Residential Family House, 2: Weathered Timber House)
  const houseBatches = useMemo<[UploadedHouseItem[], UploadedHouseItem[], UploadedHouseItem[]]>(() => {
    const out: [UploadedHouseItem[], UploadedHouseItem[], UploadedHouseItem[]] = [[], [], []];
    for (const b of detailedBuildings) {
      if (b.buildingType !== 'house' && b.buildingType !== 'cafe' && b.buildingType !== 'garden') {
        continue;
      }
      const h = hashString(b.id);
      const mIdx =
        b.buildingType === 'house'
          ? h % 3
          : b.buildingType === 'cafe'
            ? h % 2 === 0
              ? 0
              : 1
            : h % 2 === 0
              ? 2
              : 1;
      const scaleMult = b.buildingType === 'house' ? 1.0 : b.buildingType === 'cafe' ? 0.94 : 0.9;
      const storedLit = elementLights[b.id];
      out[mIdx].push({
        id: b.id,
        memoryId: b.memoryId,
        posX: b.posX,
        posZ: b.posZ,
        rotationY: b.rotationY,
        scale: b.scale * scaleMult,
        eventYear: b.eventYear,
        isSelected: !dimCity && b.memoryId === selectedMemoryId,
        isHovered: !dimCity && b.id === hoveredBuildingId,
        isConnected: !dimCity && connectedMemoryIds.has(b.memoryId),
        isFilteredOut: Boolean(matchedMemoryIds && !matchedMemoryIds.has(b.memoryId)),
        isTimeOutside: timeTravelActive && (b.eventYear < timeTravelRange[0] || b.eventYear > timeTravelRange[1]),
        isLit: storedLit !== undefined ? storedLit : !isLight,
      });
    }
    return out;
  }, [
    detailedBuildings,
    elementLights,
    dimCity,
    selectedMemoryId,
    hoveredBuildingId,
    connectedMemoryIds,
    matchedMemoryIds,
    timeTravelActive,
    timeTravelRange,
    isLight,
  ]);

  // Split in-plot Forgotten Station buildings across the 3 weathered concrete block models
  const stationBatches = useMemo<[UploadedHouseItem[], UploadedHouseItem[], UploadedHouseItem[]]>(() => {
    const out: [UploadedHouseItem[], UploadedHouseItem[], UploadedHouseItem[]] = [[], [], []];
    let idx = 0;
    for (const b of detailedBuildings) {
      if (b.buildingType !== 'station') continue;
      const mIdx = (idx % 3) as 0 | 1 | 2;
      idx += 1;
      const storedLit = elementLights[b.id];
      out[mIdx].push({
        id: b.id,
        memoryId: b.memoryId,
        posX: b.posX,
        posZ: b.posZ,
        rotationY: b.rotationY,
        scale: b.scale,
        eventYear: b.eventYear,
        isSelected: !dimCity && b.memoryId === selectedMemoryId,
        isHovered: !dimCity && b.id === hoveredBuildingId,
        isConnected: !dimCity && connectedMemoryIds.has(b.memoryId),
        isFilteredOut: Boolean(matchedMemoryIds && !matchedMemoryIds.has(b.memoryId)),
        isTimeOutside: timeTravelActive && (b.eventYear < timeTravelRange[0] || b.eventYear > timeTravelRange[1]),
        isLit: storedLit !== undefined ? storedLit : !isLight,
      });
    }
    return out;
  }, [
    detailedBuildings,
    elementLights,
    dimCity,
    selectedMemoryId,
    hoveredBuildingId,
    connectedMemoryIds,
    matchedMemoryIds,
    timeTravelActive,
    timeTravelRange,
    isLight,
  ]);

  // Split Dream District observatory buildings evenly between Ancient Stone House (0) and Modern 3D Cottage (1)
  const dreamHouseBatches = useMemo<[UploadedHouseItem[], UploadedHouseItem[]]>(() => {
    const out: [UploadedHouseItem[], UploadedHouseItem[]] = [[], []];
    let idx = 0;
    for (const b of detailedBuildings) {
      if (b.buildingType !== 'observatory') continue;
      const mIdx: 0 | 1 = idx % 2 === 0 ? 0 : 1;
      idx += 1;
      const storedLit = elementLights[b.id];
      out[mIdx].push({
        id: b.id,
        memoryId: b.memoryId,
        posX: b.posX,
        posZ: b.posZ,
        rotationY: b.rotationY,
        scale: b.scale,
        eventYear: b.eventYear,
        isSelected: !dimCity && b.memoryId === selectedMemoryId,
        isHovered: !dimCity && b.id === hoveredBuildingId,
        isConnected: !dimCity && connectedMemoryIds.has(b.memoryId),
        isFilteredOut: Boolean(matchedMemoryIds && !matchedMemoryIds.has(b.memoryId)),
        isTimeOutside: timeTravelActive && (b.eventYear < timeTravelRange[0] || b.eventYear > timeTravelRange[1]),
        isLit: storedLit !== undefined ? storedLit : !isLight,
      });
    }
    return out;
  }, [
    detailedBuildings,
    elementLights,
    dimCity,
    selectedMemoryId,
    hoveredBuildingId,
    connectedMemoryIds,
    matchedMemoryIds,
    timeTravelActive,
    timeTravelRange,
    isLight,
  ]);

  // Split Learning Quarter school buildings between Police Station (0) and Neoclassical Apartment (1),
  // plus add the Neoclassical + Realistic Brick PBR buildings from Neoclassical_apartment_building.zip
  // into open parcels inside The Learning Quarter when the district is present.
  const learningBatches = useMemo<[UploadedHouseItem[], UploadedHouseItem[], UploadedHouseItem[]]>(() => {
    const out: [UploadedHouseItem[], UploadedHouseItem[], UploadedHouseItem[]] = [[], [], []];
    let idx = 0;
    let hasLearningQuarter = false;
    for (const b of detailedBuildings) {
      if (b.districtId === 'learning-quarter') hasLearningQuarter = true;
      if (b.buildingType !== 'school') continue;
      const mIdx: 0 | 1 = idx % 2 === 0 ? 0 : 1;
      idx += 1;
      const storedLit = elementLights[b.id];
      out[mIdx].push({
        id: b.id,
        memoryId: b.memoryId,
        posX: b.posX,
        posZ: b.posZ,
        rotationY: b.rotationY,
        scale: b.scale,
        eventYear: b.eventYear,
        isSelected: !dimCity && b.memoryId === selectedMemoryId,
        isHovered: !dimCity && b.id === hoveredBuildingId,
        isConnected: !dimCity && connectedMemoryIds.has(b.memoryId),
        isFilteredOut: Boolean(matchedMemoryIds && !matchedMemoryIds.has(b.memoryId)),
        isTimeOutside: timeTravelActive && (b.eventYear < timeTravelRange[0] || b.eventYear > timeTravelRange[1]),
        isLit: storedLit !== undefined ? storedLit : !isLight,
      });
    }
    if (hasLearningQuarter && !timeTravelActive) {
      for (const a of LEARNING_ADDON_BUILDINGS) {
        const storedLit = elementLights[a.id];
        const tf = resolveSceneItemTransform(sceneTransforms, a.id, a.posX, a.posZ, a.rotationY, a.scale);
        out[a.batch].push({
          id: a.id,
          memoryId: '',
          posX: tf.x,
          posZ: tf.z,
          rotationY: tf.rotation,
          scale: tf.scale,
          eventYear: 2012,
          isSelected: false,
          isHovered: !dimCity && a.id === hoveredBuildingId,
          isConnected: false,
          isFilteredOut: false,
          isTimeOutside: false,
          isLit: storedLit !== undefined ? storedLit : !isLight,
        });
      }
    }
    return out;
  }, [
    detailedBuildings,
    elementLights,
    sceneTransforms,
    dimCity,
    selectedMemoryId,
    hoveredBuildingId,
    connectedMemoryIds,
    matchedMemoryIds,
    timeTravelActive,
    timeTravelRange,
    isLight,
  ]);

  const shaheedBuildings = useMemo(
    () => detailedBuildings.filter((b) => b.buildingType === 'shaheed_monument'),
    [detailedBuildings]
  );

  const selectedBuilding = useMemo(
    () => visibleBuildings.find((b) => b.memoryId === selectedMemoryId) ?? null,
    [visibleBuildings, selectedMemoryId]
  );

  const hoveredBuilding = useMemo(
    () => visibleBuildings.find((b) => b.id === hoveredBuildingId) ?? null,
    [visibleBuildings, hoveredBuildingId]
  );

  const pendingOwnerBuildings = useMemo(
    () => visibleBuildings.filter((b) => b.isOwner && b.status === 'pending'),
    [visibleBuildings]
  );

  return (
    <group>
      {Array.from(grouped.entries()).map(([variantKey, items]) => (
        <BuildingTypeBatch
          themeMode={themeMode}
          useLowLod={useLowLod}
          key={variantKey}
          variantKey={variantKey}
          items={items}
          blueprint={blueprints[variantKey]}
          plasterMap={textures?.plasterMap ?? null}
          clapboardMap={textures?.clapboardMap ?? null}
          roofTileMap={textures?.roofTileMap ?? null}
          awningStripeMap={textures?.awningStripeMap ?? null}
          selectedMemoryId={selectedMemoryId}
          hoveredBuildingId={hoveredBuildingId}
          matchedMemoryIds={matchedMemoryIds}
          connectedMemoryIds={connectedMemoryIds}
          timeTravelActive={timeTravelActive}
          timeTravelRange={timeTravelRange}
          revealProgress={revealProgress}
          dimCity={dimCity}
          elementLights={elementLights}
          lightSwitchMode={lightSwitchMode}
          onSelect={onSelect}
          onEnsureLit={onEnsureLit}
          onToggleLight={onToggleLight}
          onHoverEnter={handleHoverEnter}
          onHoverLeave={handleHoverLeave}
        />
      ))}

      {([0, 1, 2] as const).map((mIdx) => {
        const houseItems = houseBatches[mIdx];
        if (!houseItems.length) return null;
        return (
          <UploadedHouseBatch
            key={`uploaded-house-${mIdx}`}
            modelIndex={mIdx}
            items={houseItems}
            isLight={isLight}
            dimCity={dimCity}
            revealProgress={revealProgress}
            lightSwitchMode={lightSwitchMode}
            onSelect={onSelect}
            onEnsureLit={onEnsureLit}
            onToggleLight={onToggleLight}
            onHoverEnter={handleHoverEnter}
            onHoverLeave={handleHoverLeave}
            fallback={null}
          />
        );
      })}

      {([0, 1, 2] as const).map((mIdx) => {
        const items = stationBatches[mIdx];
        if (!items.length) return null;
        return (
          <UploadedConcreteBuildingBatch
            key={`concrete-station-${mIdx}`}
            modelIndex={mIdx}
            items={items}
            isLight={isLight}
            dimCity={dimCity}
            revealProgress={revealProgress}
            lightSwitchMode={lightSwitchMode}
            onSelect={onSelect}
            onEnsureLit={onEnsureLit}
            onToggleLight={onToggleLight}
            onHoverEnter={handleHoverEnter}
            onHoverLeave={handleHoverLeave}
            fallback={null}
          />
        );
      })}

      {([0, 1] as const).map((mIdx) => {
        const items = dreamHouseBatches[mIdx];
        if (!items.length) return null;
        return (
          <UploadedDreamHouseBatch
            key={`dream-house-${mIdx}`}
            modelIndex={mIdx}
            items={items}
            isLight={isLight}
            dimCity={dimCity}
            revealProgress={revealProgress}
            lightSwitchMode={lightSwitchMode}
            onSelect={onSelect}
            onEnsureLit={onEnsureLit}
            onToggleLight={onToggleLight}
            onHoverEnter={handleHoverEnter}
            onHoverLeave={handleHoverLeave}
            fallback={null}
          />
        );
      })}

      {([0, 1, 2] as const).map((mIdx) => {
        const items = learningBatches[mIdx];
        if (!items.length) return null;
        return (
          <UploadedLearningBuildingBatch
            key={`learning-bldg-${mIdx}`}
            modelIndex={mIdx}
            items={items}
            isLight={isLight}
            dimCity={dimCity}
            revealProgress={revealProgress}
            lightSwitchMode={lightSwitchMode}
            onSelect={onSelect}
            onEnsureLit={onEnsureLit}
            onToggleLight={onToggleLight}
            onHoverEnter={handleHoverEnter}
            onHoverLeave={handleHoverLeave}
            fallback={null}
          />
        );
      })}

      {/* Central Shaheed Minar user memory buildings (replaces procedural monument blocks) */}
      {shaheedBuildings.map((b) => (
        <group
          key={`shaheed-${b.id}`}
          position={[b.posX, 0.285, b.posZ]}
          rotation={[0, b.rotationY, 0]}
          scale={b.scale * 0.72 * revealProgress}
          onPointerOver={(e) => {
            if (dimCity) return;
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
            handleHoverEnter(b.id);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'auto';
            handleHoverLeave();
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
          <UploadedShaheedMinarModel isLight={isLight} fallback={null} />
          <mesh position={[0, 0.9, 0]}>
            <cylinderGeometry args={[1.45, 1.45, 1.9, 10]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {/* Subtle "Awaiting review" shimmer on owner's pending buildings */}
      <group ref={pendingShimmerRef}>
        {pendingOwnerBuildings.map((b) => (
          <mesh
            key={`pending-${b.id}`}
            position={[b.posX, 0.334, b.posZ]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={5}
          >
            <ringGeometry args={[1.08, 1.24, 24]} />
            <meshBasicMaterial
              color="#A99CC7"
              transparent
              opacity={0.58}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-2}
            />
          </mesh>
        ))}
      </group>

      {/* Connected buildings soft gold rings */}
      {Array.from(connectedMemoryIds).map((memId) => {
        const b = visibleBuildings.find((item) => item.memoryId === memId);
        if (!b) return null;
        return (
          <mesh
            key={`conn-ring-${b.id}`}
            position={[b.posX, 0.342, b.posZ]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={6}
          >
            <ringGeometry args={[1.15, 1.32, 24]} />
            <meshBasicMaterial
              color={isLight ? '#8C5E12' : '#D6B574'}
              transparent
              opacity={isLight ? 0.72 : 0.62}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-3}
              polygonOffsetUnits={-3}
            />
          </mesh>
        );
      })}

      {/* Always-mounted hover & selection lights keep NUM_POINT_LIGHTS constant so Three.js never recompiles shaders on hover/click */}
      <pointLight
        visible={spec.maxPointLights >= 2}
        position={
          !dimCity && hoveredBuilding && hoveredBuilding.memoryId !== selectedMemoryId
            ? [hoveredBuilding.posX, 2.15, hoveredBuilding.posZ]
            : [0, -60, 0]
        }
        color="#F7D88A"
        intensity={
          !dimCity && hoveredBuilding && hoveredBuilding.memoryId !== selectedMemoryId
            ? isLight
              ? 0.7
              : 2.2
            : 0
        }
        distance={6.5}
      />
      <pointLight
        ref={selectedLightRef}
        position={
          !dimCity && selectedBuilding
            ? [selectedBuilding.posX, 2.25, selectedBuilding.posZ]
            : [0, -60, 0]
        }
        color="#F7D88A"
        intensity={!dimCity && selectedBuilding ? (isLight ? 0.85 : 2.8) : 0}
        distance={8.5}
      />

      {/* Hover Halo Ring & Diary Tooltip */}
      {!dimCity && hoveredBuilding && hoveredBuilding.memoryId !== selectedMemoryId && (
        <group position={[hoveredBuilding.posX, 0.35, hoveredBuilding.posZ]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={7}>
            <ringGeometry args={[1.18, 1.38, 28]} />
            <meshBasicMaterial
              color={isLight ? '#8C5E12' : '#D6B574'}
              transparent
              opacity={isLight ? 0.85 : 0.78}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-4}
              polygonOffsetUnits={-4}
            />
          </mesh>
          <Html position={[0, 2.55, 0]} center style={{ pointerEvents: 'none' }}>
            {(() => {
              const stored = elementLights[hoveredBuilding.id];
              const isLit = stored !== undefined ? stored : !isLight;
              return (
                <div className="diary-panel rounded-lg px-3.5 py-2 text-left whitespace-nowrap shadow-2xl">
                  <p className="font-ui-label text-[10px] tracking-[0.16em] uppercase text-gold/90">
                    {hoveredBuilding.eventYear} · {DISTRICT_BY_ID[hoveredBuilding.districtId]?.name}
                    {hoveredBuilding.status === 'pending' ? ' · Awaiting review' : ''}
                  </p>
                  <p className="font-serif-editorial text-base font-medium text-cream leading-tight mt-0.5">
                    {hoveredBuilding.title}
                  </p>
                  <p className="mt-1 font-ui-label text-[10px] text-muted-blue">
                    {isLit ? 'Lights: On' : 'Lights: Off'}
                    {lightSwitchMode ? ' · Click to switch' : ''}
                  </p>
                </div>
              );
            })()}
          </Html>
        </group>
      )}

      {/* Selected Building Pulsing Beacon */}
      {!dimCity && selectedBuilding && (
        <group position={[selectedBuilding.posX, 0.358, selectedBuilding.posZ]}>
          <mesh ref={selectedRingRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={8}>
            <ringGeometry args={[1.22, 1.46, 32]} />
            <meshBasicMaterial
              color={isLight ? '#7E530E' : '#F1E7D0'}
              transparent
              opacity={0.92}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-5}
              polygonOffsetUnits={-5}
            />
          </mesh>
        </group>
      )}

      {/* Empty District Placeholder ("Room for a new story.") */}
      {emptyDistrictIds
        .filter((d) => d !== 'grove')
        .map((distId) => {
          const fp = DISTRICT_FOOTPRINTS[distId];
          return (
            <group key={`empty-${distId}`} position={[fp.centerX + 3.2, 0.334, fp.centerZ + 3.2]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={5}>
                <ringGeometry args={[0.95, 1.12, 24]} />
                <meshBasicMaterial
                  color={isLight ? '#465A69' : '#849BAA'}
                  transparent
                  opacity={0.45}
                  depthWrite={false}
                />
              </mesh>
              <Html position={[0, 1.1, 0]} center style={{ pointerEvents: 'none' }}>
                <div className="diary-card rounded-full px-3 py-1 whitespace-nowrap">
                  <span className="font-serif-editorial text-xs italic text-cream/85">
                    Room for a new story.
                  </span>
                </div>
              </Html>
            </group>
          );
        })}
    </group>
  );
};
