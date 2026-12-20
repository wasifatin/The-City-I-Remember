import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { MapControls } from '@react-three/drei';
import type { MapControls as MapControlsImpl } from 'three-stdlib';
import gsap from 'gsap';
import * as THREE from 'three';
import { useCity, type CameraFlyRequest } from '@/context/CityContext';
import { useTreeSettingsQuery } from '@/lib/api/hooks';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import { CityAtmosphere } from '@/components/city/CityAtmosphere';
import { ReflectiveWater } from '@/components/city/ReflectiveWater';
import { DistrictIslands } from '@/components/city/DistrictIslands';
import { PersonalWorldLayer } from '@/components/city/PersonalWorldLayer';
import { InstancedCityBuildings } from '@/components/city/InstancedBuildings';
import { BuildingRiseSequence } from '@/components/city/BuildingRiseSequence';
import { ConstellationArcs } from '@/components/city/ConstellationArcs';
import { UnfinishedAndLandmarksLayer } from '@/components/city/UnfinishedBuildingsLayer';
import { MemoryTreeGrove } from '@/components/city/MemoryTreeGrove';
import { FuturisticLayer } from '@/components/city/FuturisticLayer';
import { EffectComposer, Bloom, Vignette, Noise, ToneMapping, HueSaturation, BrightnessContrast, N8AO, DepthOfField } from '@react-three/postprocessing';
import { WalkMode } from '@/components/city/WalkMode';
import { StreetDetails } from '@/components/city/StreetDetails';
import { buildWalkArea } from '@/components/city/walkableMap';
import { useWalkMode } from '@/lib/walkMode';
import { useQualityTier } from '@/lib/qualityTier';
import { ToneMappingMode } from 'postprocessing';
import { ProceduralEnvironment } from '@/components/city/RealismKit';
import { AnimalLife } from '@/components/city/AnimalLife';
import { useFutureFx } from '@/lib/futureFx';

export type CameraAdjustCommand =
  | { type: 'rotate'; deltaAzimuth: number; nonce: number }
  | { type: 'tilt'; nonce: number }
  | { type: 'zoom'; factor: number; nonce: number }
  | { type: 'reset'; nonce: number };

interface CameraRigProps {
  flyRequest: CameraFlyRequest | null;
  enteredCity: boolean;
  isDrifting: boolean;
  dragLocked?: boolean;
  reducedMotion: boolean;
}

const CameraRig: React.FC<CameraRigProps> = ({
  flyRequest,
  enteredCity,
  isDrifting,
  dragLocked = false,
  reducedMotion,
}) => {
  const controlsRef = useRef<MapControlsImpl | null>(null);
  const { camera } = useThree();
  const keysPressedRef = useRef<Set<string>>(new Set());
  const [adjustCommand, setAdjustCommand] = useState<CameraAdjustCommand | null>(null);
  const activeFlyTweenRef = useRef<gsap.core.Tween | null>(null);

  const stopProgrammaticCamera = () => {
    if (activeFlyTweenRef.current) {
      activeFlyTweenRef.current.kill();
      activeFlyTweenRef.current = null;
    }
    if (controlsRef.current) {
      controlsRef.current.enableDamping = true;
    }
  };

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return undefined;
    const onUserStart = () => {
      stopProgrammaticCamera();
    };
    controls.addEventListener('start', onUserStart);
    return () => {
      controls.removeEventListener('start', onUserStart);
      stopProgrammaticCamera();
    };
  }, []);

  useEffect(() => {
    const onAdjust = (e: Event) => {
      const cmd = (e as CustomEvent<CameraAdjustCommand>).detail;
      if (cmd) setAdjustCommand(cmd);
    };
    window.addEventListener('city-camera-adjust', onAdjust);
    return () => window.removeEventListener('city-camera-adjust', onAdjust);
  }, []);

  useEffect(() => {
    const ortho = camera as THREE.OrthographicCamera;
    if (!enteredCity) {
      ortho.zoom = 13.5;
      ortho.updateProjectionMatrix();
    }
  }, [camera, enteredCity]);

  // Smooth keyboard 3D navigation: WASD/Arrow pan, Q/E rotate, +/- zoom, R reset
  useEffect(() => {
    if (!enteredCity) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'q', 'e'].includes(k)) {
        keysPressedRef.current.add(k);
      } else if ((k === '+' || k === '=') && controlsRef.current) {
        const ortho = camera as THREE.OrthographicCamera;
        ortho.zoom = Math.min(96, ortho.zoom * 1.18);
        ortho.updateProjectionMatrix();
      } else if (k === '-' && controlsRef.current) {
        const ortho = camera as THREE.OrthographicCamera;
        ortho.zoom = Math.max(8.5, ortho.zoom * 0.85);
        ortho.updateProjectionMatrix();
      } else if ((k === 'r' || k === '0') && controlsRef.current) {
        const c = controlsRef.current;
        const ortho = camera as THREE.OrthographicCamera;
        c.target.set(0, 0, 2);
        camera.position.set(36, 30, 38);
        ortho.zoom = 17.5;
        ortho.updateProjectionMatrix();
        c.update();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [enteredCity, camera]);

  // Imperative UI orbit/tilt/zoom/reset adjustments
  useEffect(() => {
    if (!adjustCommand || !controlsRef.current) return;
    const controls = controlsRef.current;
    const ortho = camera as THREE.OrthographicCamera;

    if (adjustCommand.type === 'rotate') {
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), adjustCommand.deltaAzimuth);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    } else if (adjustCommand.type === 'tilt') {
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      // Cycle calmly between street vista (high phi) and aerial isometric (mid phi)
      const nextPhi = spherical.phi > 1.1 ? 0.82 : 1.32;
      spherical.phi = nextPhi;
      offset.setFromSpherical(spherical);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    } else if (adjustCommand.type === 'zoom') {
      stopProgrammaticCamera();
      const targetZoom = THREE.MathUtils.clamp(ortho.zoom * adjustCommand.factor, 8.5, 96);
      if (reducedMotion) {
        ortho.zoom = targetZoom;
        ortho.updateProjectionMatrix();
      } else {
        activeFlyTweenRef.current = gsap.to(ortho, {
          zoom: targetZoom,
          duration: 0.35,
          ease: 'power2.out',
          onUpdate: () => ortho.updateProjectionMatrix(),
          onComplete: () => {
            activeFlyTweenRef.current = null;
          },
        });
      }
    } else if (adjustCommand.type === 'reset') {
      stopProgrammaticCamera();
      if (reducedMotion) {
        controls.target.set(0, 0, 2);
        camera.position.set(36, 30, 38);
        ortho.zoom = 17.5;
        ortho.updateProjectionMatrix();
        controls.update();
      } else {
        const proxy = {
          tx: controls.target.x,
          ty: controls.target.y,
          tz: controls.target.z,
          px: camera.position.x,
          py: camera.position.y,
          pz: camera.position.z,
          zoom: ortho.zoom,
        };
        controls.enableDamping = false;
        activeFlyTweenRef.current = gsap.to(proxy, {
          tx: 0,
          ty: 0,
          tz: 2,
          px: 36,
          py: 30,
          pz: 38,
          zoom: 17.5,
          duration: 0.75,
          ease: 'power3.out',
          onUpdate: () => {
            controls.target.set(proxy.tx, proxy.ty, proxy.tz);
            camera.position.set(proxy.px, proxy.py, proxy.pz);
            ortho.zoom = proxy.zoom;
            ortho.updateProjectionMatrix();
            controls.update();
          },
          onComplete: () => {
            controls.enableDamping = true;
            controls.update();
            activeFlyTweenRef.current = null;
          },
        });
      }
    }
  }, [adjustCommand, camera, reducedMotion]);

  useFrame((state, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (isDrifting && !reducedMotion) {
      const t = state.clock.elapsedTime;
      controls.target.x += Math.sin(t * 0.25) * delta * 0.35;
      controls.target.z += Math.cos(t * 0.2) * delta * 0.25;
      controls.update();
    }

    const keys = keysPressedRef.current;
    if (keys.size > 0) {
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
      const panSpeed = delta * 18;
      const move = new THREE.Vector3();

      if (keys.has('w') || keys.has('arrowup')) move.addScaledVector(forward, panSpeed);
      if (keys.has('s') || keys.has('arrowdown')) move.addScaledVector(forward, -panSpeed);
      if (keys.has('d') || keys.has('arrowright')) move.addScaledVector(right, panSpeed);
      if (keys.has('a') || keys.has('arrowleft')) move.addScaledVector(right, -panSpeed);

      if (move.lengthSq() > 0) {
        controls.target.add(move);
        camera.position.add(move);
      }

      if (keys.has('q') || keys.has('e')) {
        const dir = keys.has('q') ? 1 : -1;
        const offset = camera.position.clone().sub(controls.target);
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), dir * delta * 1.4);
        camera.position.copy(controls.target).add(offset);
      }

      controls.update();
    }
  });

  useEffect(() => {
    if (!flyRequest || !controlsRef.current) return;
    const controls = controlsRef.current;
    const ortho = camera as THREE.OrthographicCamera;
    const [tx, ty, tz] = flyRequest.target;
    const targetZoom = flyRequest.zoom ?? 24;
    const duration = flyRequest.duration ?? 0.9;
    const offset = camera.position.clone().sub(controls.target);
    if (offset.length() < 10) {
      offset.set(36, 30, 36);
    }

    stopProgrammaticCamera();

    if (reducedMotion) {
      controls.target.set(tx, ty, tz);
      camera.position.set(tx + offset.x, ty + offset.y, tz + offset.z);
      ortho.zoom = targetZoom;
      ortho.updateProjectionMatrix();
      controls.update();
      return;
    }

    // Drive target, camera position, and zoom in a single synchronized proxy tween
    // while damping is paused so OrbitControls inertia never fights GSAP updates.
    const proxy = {
      tx: controls.target.x,
      ty: controls.target.y,
      tz: controls.target.z,
      px: camera.position.x,
      py: camera.position.y,
      pz: camera.position.z,
      zoom: ortho.zoom,
    };
    controls.enableDamping = false;

    activeFlyTweenRef.current = gsap.to(proxy, {
      tx,
      ty,
      tz,
      px: tx + offset.x,
      py: ty + offset.y,
      pz: tz + offset.z,
      zoom: targetZoom,
      duration,
      ease: 'power3.out',
      onUpdate: () => {
        controls.target.set(proxy.tx, proxy.ty, proxy.tz);
        camera.position.set(proxy.px, proxy.py, proxy.pz);
        ortho.zoom = proxy.zoom;
        ortho.updateProjectionMatrix();
        controls.update();
      },
      onComplete: () => {
        controls.enableDamping = true;
        controls.update();
        activeFlyTweenRef.current = null;
      },
    });
  }, [flyRequest, camera, reducedMotion]);

  return (
    <MapControls
      ref={controlsRef}
      enabled={!dragLocked}
      enableDamping
      dampingFactor={0.075}
      enableRotate
      maxPolarAngle={Math.PI / 2.04}
      minPolarAngle={0.22}
      minZoom={8.5}
      maxZoom={96}
      rotateSpeed={0.75}
      panSpeed={0.95}
      zoomSpeed={0.95}
      screenSpacePanning={false}
    />
  );
};

export const CityCanvas: React.FC = () => {
  const {
    route,
    user,
    enteredCity,
    authModalOpen,
    listViewOpen,
    createWizardOpen,
    risingBuilding,
    skipBuildingRise,
    districts,
    buildings,
    landmarks,
    selectedMemoryId,
    selectBuildingByMemoryId,
    hoveredBuildingId,
    setHoveredBuildingId,
    matchedMemoryIds,
    constellationLayerOn,
    wholeConstellationOn,
    connectedMemories,
    echoBackId,
    timeTravelLayerOn,
    timeTravelRange,
    weatherLayerOn,
    calmMode,
    autoLowFpsDisabled,
    reportLowFpsFallback,
    computedWeather,
    festivalLightsActive,
    treeWalking,
    setTreeWalking,
    activeDistrictId,
    flyToDistrict,
    cameraFlyRequest,
    themeMode,
    elementLights,
    lightSwitchMode,
    toggleElementLight,
    setElementLight,
    starterPlot,
    customPlots,
    customBridges,
    worldElements,
    customizeMode,
    selectedWorldItem,
    setSelectedWorldItem,
    isDraggingWorldItem,
    setIsDraggingWorldItem,
    moveWorldItem,
    flyToPlot,
    canvasWrapperRef,
    activateWebGLFallback,
  } = useCity();

  const reducedMotion = useReducedMotionPreference();
  const treeSettingsQuery = useTreeSettingsQuery(user?.id ?? null);

  const [tabHidden, setTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return undefined;
    const onVisibility = () => setTabHidden(document.visibilityState === 'hidden');
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const { neon: neonFx } = useFutureFx();
  const { active: walkActive } = useWalkMode();
  const { tier: qualityTierValue } = useQualityTier();
  const isRealistic = qualityTierValue === 'realistic';
  const walkDofOn = walkActive && isRealistic && !isMobileViewport && !reducedMotion;
  const isRainyWeather = weatherLayerOn && computedWeather.preset.particleKind === 'rain';
  const walkArea = useMemo(
    () =>
      walkActive
        ? buildWalkArea({
            personal: !!user,
            starterPlot,
            customPlots,
            customBridges,
            buildings,
            worldElements,
            useManifestFootprints: isRealistic,
          })
        : null,
    [walkActive, user, starterPlot, customPlots, customBridges, buildings, worldElements, isRealistic]
  );
  const glCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    return () => {
      glCleanupRef.current?.();
      glCleanupRef.current = null;
    };
  }, []);

  const emptyDistrictIds = useMemo(() => {
    const occupied = new Set(buildings.map((b) => b.districtId));
    return districts.filter((d) => !occupied.has(d.id)).map((d) => d.id);
  }, [districts, buildings]);

  const connectedIdSet = useMemo(
    () => new Set(connectedMemories.map((c) => c.relatedMemoryId)),
    [connectedMemories]
  );

  const midYear = Math.round((timeTravelRange[0] + timeTravelRange[1]) / 2);

  return (
    <div
      ref={canvasWrapperRef}
      tabIndex={-1}
      className="fixed inset-0 z-0 select-none outline-none"
      style={{ backgroundColor: themeMode === 'light' ? '#D5E5EE' : '#101820' }}
      aria-label="Interactive 3D isometric city of memories. Drag to pan, scroll to zoom, click any building to read its story."
    >
      <Canvas
        orthographic
        shadows={isMobileViewport ? false : 'soft'}
        frameloop={tabHidden || listViewOpen || authModalOpen || route !== '/' ? 'demand' : 'always'}
        dpr={isMobileViewport ? [1, 1.5] : [1, 2]}
        gl={{
          powerPreference: 'high-performance',
          antialias: !isMobileViewport,
          alpha: false,
          preserveDrawingBuffer: true,
        }}
        onCreated={({ gl }) => {
          glCleanupRef.current?.();
          const canvasEl = gl.domElement;
          const onContextLost = (event: Event) => {
            event.preventDefault();
            activateWebGLFallback(
              'Graphics acceleration paused unexpectedly, so we opened the accessible List View.'
            );
          };
          canvasEl.addEventListener('webglcontextlost', onContextLost, false);
          glCleanupRef.current = () =>
            canvasEl.removeEventListener('webglcontextlost', onContextLost, false);
        }}
        camera={{
          position: [36, 30, 36],
          zoom: 14,
          near: 0.1,
          far: 260,
        }}
        onPointerMissed={() => {
          setSelectedWorldItem(null);
          if (selectedMemoryId && !createWizardOpen && !risingBuilding) {
            selectBuildingByMemoryId(null);
          }
        }}
      >
        <ProceduralEnvironment
          isLight={themeMode === 'light'}
          weatherId={weatherLayerOn ? computedWeather.preset.id : 'peace'}
          timeTravelActive={timeTravelLayerOn}
          timeTravelMidYear={midYear}
          isMobile={isMobileViewport}
          reducedMotion={reducedMotion}
        />
        <CityAtmosphere
          themeMode={themeMode}
          enteredCity={enteredCity}
          reducedMotion={reducedMotion}
          weatherEnabled={weatherLayerOn}
          weatherPreset={computedWeather.preset}
          calmMode={calmMode}
          festivalLightsActive={festivalLightsActive}
          timeTravelActive={timeTravelLayerOn}
          timeTravelMidYear={midYear}
          autoLowFpsDisabled={autoLowFpsDisabled}
          shadowMapSize={isMobileViewport ? 1024 : 2048}
          onLowFpsTrigger={reportLowFpsFallback}
        />

        {!walkActive && (
          <CameraRig
          flyRequest={cameraFlyRequest}
          enteredCity={enteredCity}
          isDrifting={createWizardOpen}
          dragLocked={isDraggingWorldItem}
          reducedMotion={reducedMotion}
        />
        )}
        {walkActive && walkArea && (
          <WalkMode
            area={walkArea}
            reducedMotion={reducedMotion}
            onInteract={(memoryId) => selectBuildingByMemoryId(memoryId)}
          />
        )}

        <ReflectiveWater
          themeMode={themeMode}
          tintColor="#192935"
          shimmerColor={computedWeather.preset.accentSwatch}
          reducedMotion={reducedMotion}
          planarReflections={isRealistic && walkActive && !isMobileViewport && !autoLowFpsDisabled}
        />

        {user ? (
          <PersonalWorldLayer
            themeMode={themeMode}
            reducedMotion={reducedMotion}
            starterPlot={starterPlot}
            customPlots={customPlots}
            customBridges={customBridges}
            worldElements={worldElements}
            buildings={buildings}
            elementLights={elementLights}
            lightSwitchMode={lightSwitchMode}
            customizeMode={customizeMode}
            selectedWorldItem={selectedWorldItem}
            onSelectWorldItem={setSelectedWorldItem}
            onDraggingChange={setIsDraggingWorldItem}
            onMoveItem={moveWorldItem}
            onToggleLight={toggleElementLight}
            onFlyToPlot={flyToPlot}
          />
        ) : (
          <DistrictIslands
            themeMode={themeMode}
            isRainy={isRainyWeather}
            districts={districts}
            buildings={buildings}
            customPlots={customPlots}
            customBridges={customBridges}
            activeDistrictId={activeDistrictId}
            reducedMotion={reducedMotion}
            calmMode={calmMode}
            elementLights={elementLights}
            lightSwitchMode={lightSwitchMode}
            onSelectDistrict={flyToDistrict}
            onSelectCustomPlot={flyToPlot}
            onSelectMemory={(memoryId) => selectBuildingByMemoryId(memoryId)}
            onToggleLight={toggleElementLight}
          />
        )}

        <InstancedCityBuildings
          themeMode={themeMode}
          useLowLod={!walkActive}
          buildings={buildings}
          selectedMemoryId={selectedMemoryId}
          hoveredBuildingId={hoveredBuildingId}
          risingBuildingId={risingBuilding?.id ?? null}
          matchedMemoryIds={matchedMemoryIds}
          connectedMemoryIds={connectedIdSet}
          timeTravelActive={timeTravelLayerOn}
          timeTravelRange={timeTravelRange}
          dimCity={createWizardOpen}
          reducedMotion={reducedMotion}
          emptyDistrictIds={user ? [] : emptyDistrictIds}
          elementLights={elementLights}
          lightSwitchMode={lightSwitchMode}
          onSelect={(memoryId) => {
            if (customizeMode && user) {
              setSelectedWorldItem({ kind: 'building', id: memoryId });
              return;
            }
            selectBuildingByMemoryId(memoryId);
          }}
          onEnsureLit={(buildingId) => setElementLight(buildingId, true)}
          onToggleLight={toggleElementLight}
          onHover={setHoveredBuildingId}
        />

        <UnfinishedAndLandmarksLayer
          themeMode={themeMode}
          buildings={buildings}
          landmarks={user ? [] : landmarks}
          selectedMemoryId={selectedMemoryId}
          hoveredBuildingId={hoveredBuildingId}
          matchedMemoryIds={matchedMemoryIds}
          onSelect={(memoryId) => selectBuildingByMemoryId(memoryId)}
          onHover={setHoveredBuildingId}
        />

        {!user && (
          <MemoryTreeGrove
            themeMode={themeMode}
            buildings={buildings}
            userId={null}
            treeIsPublic={treeSettingsQuery.data?.isPublic ?? false}
            walkingTree={treeWalking}
            reducedMotion={reducedMotion}
            onStopWalk={() => setTreeWalking(false)}
            onSelectMemory={(memoryId) => selectBuildingByMemoryId(memoryId)}
          />
        )}

        <ConstellationArcs
          themeMode={themeMode}
          buildings={buildings}
          selectedMemoryId={selectedMemoryId}
          connectedMemories={connectedMemories}
          echoBackId={echoBackId}
          layerEnabled={constellationLayerOn}
          wholeConstellationEnabled={wholeConstellationOn}
          reducedMotion={reducedMotion}
        />

        {risingBuilding && (
          <BuildingRiseSequence building={risingBuilding} reducedMotion={reducedMotion} />
        )}

        {!user && <StreetDetails />}
        {!user && <AnimalLife buildings={buildings} reducedMotion={reducedMotion} />}

        {neonFx ? (
          <>
            <FuturisticLayer
              buildings={buildings}
              reducedMotion={reducedMotion}
              calmMode={calmMode}
              isLight={themeMode === 'light'}
            />
            <EffectComposer key={`fx-neon-${walkDofOn ? 'dof' : 'flat'}`} multisampling={0} enableNormalPass={false}>
              <N8AO
                aoRadius={0.7}
                distanceFalloff={0.6}
                intensity={isMobileViewport ? 1.2 : 2.2}
                quality={isMobileViewport ? 'performance' : 'medium'}
                halfRes={!walkActive || !isRealistic || isMobileViewport}
              />
              {walkDofOn ? (
                <DepthOfField worldFocusDistance={2.2} worldFocusRange={12} bokehScale={1.35} resolutionScale={0.5} />
              ) : <></>}
              <Bloom
                intensity={themeMode === 'light' ? 0.25 : calmMode ? 0.4 : 0.6}
                luminanceThreshold={0.85}
                luminanceSmoothing={0.3}
                mipmapBlur
              />
              <HueSaturation saturation={-0.14} />
              <BrightnessContrast contrast={0.1} brightness={-0.01} />
              <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
              <Noise opacity={0.03} />
              <Vignette eskil={false} offset={0.28} darkness={themeMode === 'light' ? 0.3 : 0.65} />
            </EffectComposer>
          </>
        ) : !isMobileViewport ? (
          <EffectComposer key={`fx-real-${walkDofOn ? 'dof' : 'flat'}`} multisampling={0} enableNormalPass={false}>
            <N8AO
              aoRadius={0.7}
              distanceFalloff={0.6}
              intensity={2.2}
              quality="medium"
              halfRes={!walkActive || !isRealistic || isMobileViewport}
            />
            {walkDofOn ? (
              <DepthOfField worldFocusDistance={2.2} worldFocusRange={12} bokehScale={1.35} resolutionScale={0.5} />
            ) : <></>}
            <Bloom intensity={0.3} luminanceThreshold={0.9} luminanceSmoothing={0.3} mipmapBlur />
            <HueSaturation saturation={-0.14} />
            <BrightnessContrast contrast={0.1} brightness={-0.01} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            <Vignette eskil={false} offset={0.3} darkness={0.45} />
          </EffectComposer>
        ) : null}
      </Canvas>

      {risingBuilding && (
        <div className="pointer-events-none fixed inset-x-0 bottom-8 z-30 flex flex-col items-center gap-3 px-4">
          <div className="diary-panel pointer-events-auto flex items-center gap-4 rounded-full px-5 py-2.5">
            <span className="font-serif-editorial text-lg text-cream">
              Placing &ldquo;{risingBuilding.title}&rdquo;…
            </span>
            <button
              type="button"
              onClick={skipBuildingRise}
              className="rounded-full border border-gold/40 px-3 py-1 font-ui-label text-xs text-gold hover:bg-gold/15"
            >
              Skip
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
