import { OverviewGeometry } from './gltfLoader';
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
import {
  PlacedElementsAndDragLayer,
  type DragTargetRef,
} from '@/components/city/PlacedElementsAndDragLayer';
import { collectDraggableSceneItems } from '@/config/draggableSceneCatalog';
import type { WorldElementKind } from '@/config/worldElementsRegistry';
import { InstancedCityBuildings } from '@/components/city/InstancedBuildings';
import { BuildingRiseSequence } from '@/components/city/BuildingRiseSequence';
import { ConstellationArcs } from '@/components/city/ConstellationArcs';
import { UnfinishedAndLandmarksLayer } from '@/components/city/UnfinishedBuildingsLayer';
import { MemoryTreeGrove } from '@/components/city/MemoryTreeGrove';
import { FuturisticLayer } from '@/components/city/FuturisticLayer';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { WalkMode } from '@/components/city/WalkMode';
import { StreetDetails } from '@/components/city/StreetDetails';
import { DrivableCarsLayer } from '@/components/city/DrivableCarsLayer';
import { buildWalkArea } from '@/components/city/walkableMap';
import { useWalkMode } from '@/lib/walkMode';
import {
  AdaptivePerformanceGovernor,
} from '@/components/city/AdaptivePerformanceGovernor';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import { ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useQualityTier } from '@/lib/qualityTier';
import {
  emitCameraHeading,
  getEnvironmentPreset,
  resolveEnvironmentPresetId,
  useEnvironmentStore,
} from '@/config/environmentPresets';
import { ProceduralEnvironment } from '@/components/city/RealismKit';
import { AnimalLife } from '@/components/city/AnimalLife';
import { useFutureFx } from '@/lib/futureFx';

export type CameraAdjustCommand =
  | { type: 'rotate'; deltaAzimuth: number; nonce: number }
  | { type: 'tilt'; nonce: number }
  | { type: 'zoom'; factor: number; nonce: number }
  | { type: 'focus'; target: [number, number, number]; zoom?: number; duration?: number; nonce: number }
  | { type: 'reset'; nonce: number };

const ORBIT_UP = new THREE.Vector3(0, 1, 0);
const CAM_FWD = new THREE.Vector3();
const CAM_RIGHT = new THREE.Vector3();
const CAM_MOVE = new THREE.Vector3();
const CAM_OFFSET = new THREE.Vector3();

const MapDropProjector: React.FC<{
  projectorRef: React.MutableRefObject<
    ((clientX: number, clientY: number) => { x: number; z: number } | null) | null
  >;
}> = ({ projectorRef }) => {
  const { camera, gl } = useThree();
  useEffect(() => {
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.29);
    const hit = new THREE.Vector3();
    projectorRef.current = (clientX: number, clientY: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      ndc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
      return {
        x: Number(Math.max(-64, Math.min(64, hit.x)).toFixed(2)),
        z: Number(Math.max(-64, Math.min(64, hit.z)).toFixed(2)),
      };
    };
    return () => {
      projectorRef.current = null;
    };
  }, [camera, gl, projectorRef]);
  return null;
};

interface CameraRigProps {
  flyRequest: CameraFlyRequest | null;
  enteredCity: boolean;
  isDrifting: boolean;
  dragLocked?: boolean;
  reducedMotion: boolean;
  resetTarget: [number, number, number];
  resetZoom: number;
}

const CameraRig: React.FC<CameraRigProps> = ({
  flyRequest,
  enteredCity,
  isDrifting,
  dragLocked = false,
  reducedMotion,
  resetTarget,
  resetZoom,
}) => {
  const controlsRef = useRef<MapControlsImpl | null>(null);
  const { camera, invalidate } = useThree();
  const keysPressedRef = useRef<Set<string>>(new Set());
  const [adjustCommand, setAdjustCommand] = useState<CameraAdjustCommand | null>(null);
  const activeFlyTweenRef = useRef<gsap.core.Tween | null>(null);
  const resetTargetRef = useRef(resetTarget);
  const resetZoomRef = useRef(resetZoom);
  resetTargetRef.current = resetTarget;
  resetZoomRef.current = resetZoom;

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
      ortho.zoom = Math.max(4.8, Math.round(resetZoom * 0.82 * 10) / 10);
      ortho.updateProjectionMatrix();
    }
  }, [camera, enteredCity, resetZoom]);

  // Smooth keyboard 3D navigation: WASD/Arrow pan, Q/E rotate, +/- zoom, R reset
  useEffect(() => {
    if (!enteredCity) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      invalidate();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'q', 'e'].includes(k)) {
        keysPressedRef.current.add(k);
      } else if ((k === '+' || k === '=') && controlsRef.current) {
        const ortho = camera as THREE.OrthographicCamera;
        ortho.zoom = Math.min(96, ortho.zoom * 1.18);
        ortho.updateProjectionMatrix();
      } else if (k === '-' && controlsRef.current) {
        const ortho = camera as THREE.OrthographicCamera;
        ortho.zoom = Math.max(4.5, ortho.zoom * 0.85);
        ortho.updateProjectionMatrix();
      } else if ((k === 'r' || k === '0') && controlsRef.current) {
        const c = controlsRef.current;
        const ortho = camera as THREE.OrthographicCamera;
        const [rx, ry, rz] = resetTarget;
        c.target.set(rx, ry, rz);
        camera.position.set(rx + 36, ry + 30, rz + 36);
        ortho.zoom = resetZoom;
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
  }, [enteredCity, camera, resetTarget, resetZoom]);

  // Imperative UI orbit/tilt/zoom/reset adjustments
  useEffect(() => {
    if (!adjustCommand || !controlsRef.current) return;
    invalidate();
    const controls = controlsRef.current;
    const ortho = camera as THREE.OrthographicCamera;

    if (adjustCommand.type === 'rotate') {
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      const endTheta = spherical.theta + adjustCommand.deltaAzimuth;
      if (reducedMotion) {
        spherical.theta = endTheta;
        offset.setFromSpherical(spherical);
        camera.position.copy(controls.target).add(offset);
        controls.update();
      } else {
        stopProgrammaticCamera();
        const proxy = { theta: spherical.theta };
        controls.enableDamping = false;
        activeFlyTweenRef.current = gsap.to(proxy, {
          theta: endTheta,
          duration: 0.45,
          ease: 'power2.out',
          onUpdate: () => {
            spherical.theta = proxy.theta;
            offset.setFromSpherical(spherical);
            camera.position.copy(controls.target).add(offset);
            controls.update();
          },
          onComplete: () => {
            controls.enableDamping = true;
            controls.update();
            activeFlyTweenRef.current = null;
          },
        });
      }
    } else if (adjustCommand.type === 'tilt') {
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      // Cycle calmly between street vista (high phi) and aerial isometric (mid phi)
      const nextPhi = spherical.phi > 1.1 ? 0.82 : 1.32;
      if (reducedMotion) {
        spherical.phi = nextPhi;
        offset.setFromSpherical(spherical);
        camera.position.copy(controls.target).add(offset);
        controls.update();
      } else {
        stopProgrammaticCamera();
        const proxy = { phi: spherical.phi };
        controls.enableDamping = false;
        activeFlyTweenRef.current = gsap.to(proxy, {
          phi: nextPhi,
          duration: 0.55,
          ease: 'power2.out',
          onUpdate: () => {
            spherical.phi = proxy.phi;
            offset.setFromSpherical(spherical);
            camera.position.copy(controls.target).add(offset);
            controls.update();
          },
          onComplete: () => {
            controls.enableDamping = true;
            controls.update();
            activeFlyTweenRef.current = null;
          },
        });
      }
    } else if (adjustCommand.type === 'focus') {
      const [tx, ty, tz] = adjustCommand.target;
      const targetZoom = adjustCommand.zoom ?? ortho.zoom;
      const offset = camera.position.clone().sub(controls.target);
      stopProgrammaticCamera();
      if (reducedMotion) {
        controls.target.set(tx, ty, tz);
        camera.position.set(tx + offset.x, ty + offset.y, tz + offset.z);
        ortho.zoom = targetZoom;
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
          tx,
          ty,
          tz,
          px: tx + offset.x,
          py: ty + offset.y,
          pz: tz + offset.z,
          zoom: targetZoom,
          duration: adjustCommand.duration ?? 0.9,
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
    } else if (adjustCommand.type === 'zoom') {
      stopProgrammaticCamera();
      const targetZoom = THREE.MathUtils.clamp(ortho.zoom * adjustCommand.factor, 4.5, 96);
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
      const [rx, ry, rz] = resetTargetRef.current;
      const rZoom = resetZoomRef.current;
      if (reducedMotion) {
        controls.target.set(rx, ry, rz);
        camera.position.set(rx + 36, ry + 30, rz + 36);
        ortho.zoom = rZoom;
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
          tx: rx,
          ty: ry,
          tz: rz,
          px: rx + 36,
          py: ry + 30,
          pz: rz + 36,
          zoom: rZoom,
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

    // Softly keep pan target inside the navigable harbor bounds
    const clampedX = THREE.MathUtils.clamp(controls.target.x, -52, 52);
    const clampedZ = THREE.MathUtils.clamp(controls.target.z, -48, 52);
    if (clampedX !== controls.target.x || clampedZ !== controls.target.z) {
      const dx = clampedX - controls.target.x;
      const dz = clampedZ - controls.target.z;
      controls.target.x = clampedX;
      controls.target.z = clampedZ;
      camera.position.x += dx;
      camera.position.z += dz;
    }

    // Broadcast live camera azimuth to the UI compass (zero React re-renders)
    const offsetX = camera.position.x - controls.target.x;
    const offsetZ = camera.position.z - controls.target.z;
    emitCameraHeading((Math.atan2(offsetX, offsetZ) * 180) / Math.PI);

    if (isDrifting && !reducedMotion) {
      const t = state.clock.elapsedTime;
      controls.target.x += Math.sin(t * 0.25) * delta * 0.35;
      controls.target.z += Math.cos(t * 0.2) * delta * 0.25;
      controls.update();
    }

    const keys = keysPressedRef.current;
    if (keys.size > 0) {
      invalidate();
      delta = Math.min(delta, 0.1);
      camera.getWorldDirection(CAM_FWD);
      CAM_FWD.y = 0;
      if (CAM_FWD.lengthSq() > 0.0001) CAM_FWD.normalize();
      CAM_RIGHT.crossVectors(CAM_FWD, ORBIT_UP).normalize();
      const panSpeed = delta * 18;
      CAM_MOVE.set(0, 0, 0);

      if (keys.has('w') || keys.has('arrowup')) CAM_MOVE.addScaledVector(CAM_FWD, panSpeed);
      if (keys.has('s') || keys.has('arrowdown')) CAM_MOVE.addScaledVector(CAM_FWD, -panSpeed);
      if (keys.has('d') || keys.has('arrowright')) CAM_MOVE.addScaledVector(CAM_RIGHT, panSpeed);
      if (keys.has('a') || keys.has('arrowleft')) CAM_MOVE.addScaledVector(CAM_RIGHT, -panSpeed);

      if (CAM_MOVE.lengthSq() > 0) {
        controls.target.add(CAM_MOVE);
        camera.position.add(CAM_MOVE);
      }

      if (keys.has('q') || keys.has('e')) {
        const dir = keys.has('q') ? 1 : -1;
        CAM_OFFSET.copy(camera.position).sub(controls.target);
        CAM_OFFSET.applyAxisAngle(ORBIT_UP, dir * delta * 1.4);
        camera.position.copy(controls.target).add(CAM_OFFSET);
      }

      controls.update();
    }
  });

  useEffect(() => {
    if (!flyRequest || !controlsRef.current) return;
    invalidate();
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
      minZoom={4.5}
      maxZoom={96}
      rotateSpeed={0.72}
      panSpeed={0.95}
      zoomSpeed={0.95}
      screenSpacePanning={false}
      touches={{
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      }}
    />
  );
};

function CameraDetail({ enabled, children }: React.PropsWithChildren<{ enabled: boolean }>) {
  const [near, setNear] = useState(false);
  useFrame(({ camera }) => {
    if (!enabled) return;
    // Hysteresis avoids swapping meshes repeatedly around the zoom boundary.
    if (!near && camera.zoom > 36) setNear(true);
    else if (near && camera.zoom < 28) setNear(false);
  });
  return <OverviewGeometry.Provider value={enabled && !near}>{children}</OverviewGeometry.Provider>;
}

// Demand mode still renders immediately on input. Pace ambient animation
// independently so idle maps don't compete with controls on mobile GPUs.
function PacedFrames({ fps }: { fps: number }) {
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    const interval = 1000 / fps;
    let next = performance.now();
    let frame: number;
    const tick = (now: number) => {
      if (now + 0.5 >= next) {
        invalidate();
        next = Math.max(next + interval, now + interval * 0.5);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [fps, invalidate]);
  return null;
}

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
    sceneTransforms,
    customizeMode,
    selectedWorldItem,
    setSelectedWorldItem,
    isDraggingWorldItem,
    setIsDraggingWorldItem,
    addWorldElement,
    moveWorldItem,
    flyToPlot,
    canvasWrapperRef,
    activateWebGLFallback,
  } = useCity();

  const [showcaseDrag, setShowcaseDrag] = useState<DragTargetRef | null>(null);
  const showcaseDragRef = useRef(showcaseDrag);
  showcaseDragRef.current = showcaseDrag;
  useEffect(() => {
    const end = () => {
      if (showcaseDragRef.current) {
        setShowcaseDrag(null);
        setIsDraggingWorldItem(false);
        document.body.style.cursor = 'auto';
      }
    };
    window.addEventListener('pointerup', end);
    return () => window.removeEventListener('pointerup', end);
  }, [setIsDraggingWorldItem]);

  const draggableSceneItems = useMemo(
    () =>
      !user && customizeMode
        ? collectDraggableSceneItems({
            districts,
            customPlots,
            customBridges,
            buildings,
            landmarks,
            sceneTransforms,
          })
        : [],
    [user, customizeMode, districts, customPlots, customBridges, buildings, landmarks, sceneTransforms]
  );

  const [dropActive, setDropActive] = useState(false);
  const projectDropPointRef = useRef<
    ((clientX: number, clientY: number) => { x: number; z: number } | null) | null
  >(null);

  const reducedMotion = useReducedMotionPreference();
  const treeSettingsQuery = useTreeSettingsQuery(user?.id ?? null);

  const [tabHidden, setTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1280, h: 720 }
  );
  const isMobileViewport = viewport.w < 768 || (viewport.h < 500 && viewport.w < 960);

  // Pace secondary ambient hydration cleanly once the user enters the city so Entrance boot/reload is instant
  // and heavy shader/GLB waves spread over settled frames instead of freezing the main thread.
  const [ambientStage, setAmbientStage] = useState(0);
  const hdrReady = ambientStage >= 3;
  const ambientReady = ambientStage >= 2;

  useEffect(() => {
    if (!enteredCity) {
      setAmbientStage(0);
      return undefined;
    }
    if (tabHidden || listViewOpen || authModalOpen || route !== '/' || ambientStage >= 3) return;
    // Wait for sustained frame headroom before adding another batch of scenery.
    const started = performance.now();
    let previous = started;
    let stableMs = 0;
    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = now - previous;
      previous = now;
      stableMs = elapsed <= 55 ? stableMs + elapsed : 0;
      if (stableMs >= [250, 500, 800][ambientStage] || now - started > 3500) {
        setAmbientStage(ambientStage + 1);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [enteredCity, tabHidden, listViewOpen, authModalOpen, route, ambientStage]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return undefined;
    const onVisibility = () => setTabHidden(document.visibilityState === 'hidden');
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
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
  const perf = usePerformanceProfile();
  const envState = useEnvironmentStore();
  const isRealistic = qualityTierValue === 'realistic';
  const paused = tabHidden || listViewOpen || authModalOpen || route !== '/';
  const paced = perf.activeProfile === 'fallback' && !walkActive && !treeWalking &&
    !risingBuilding && !isDraggingWorldItem && !customizeMode;
  const highFxEnabled = perf.spec.postProcessing && !autoLowFpsDisabled;
  const shadowEnabled = perf.spec.shadows;
  const fixedShadowMapSize = perf.spec.shadowMapSize;
  const isRainyWeather = weatherLayerOn && computedWeather.preset.particleKind === 'rain';
  const activeEnvPresetId = resolveEnvironmentPresetId(
    envState.selection,
    activeDistrictId,
    themeMode
  );
  const activeEnvPreset = getEnvironmentPreset(activeEnvPresetId);
  const activeEnvLighting = themeMode === 'light' ? activeEnvPreset.day : activeEnvPreset.night;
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
            excludeParkedCars: true,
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
  const resetTarget = useMemo<[number, number, number]>(
    () => (user ? [starterPlot.centerX, 0, starterPlot.centerZ] : [0, 0, 2]),
    [user, starterPlot.centerX, starterPlot.centerZ]
  );
  // Continuously adapt orthographic zoom to viewport width, height, and aspect ratio
  // so mobile portrait, tablet, laptop, desktop, and ultrawide frame the entire city cleanly.
  const targetSpanW = user ? 34 : 74;
  const targetSpanH = user ? 28 : 44;
  const fitZoom = Math.min(viewport.w / targetSpanW, viewport.h / targetSpanH);
  const resetZoom = Number(Math.max(5.2, Math.min(user ? 28 : 22, fitZoom)).toFixed(2));

  return (
    <div
      ref={canvasWrapperRef}
      tabIndex={-1}
      className={`fixed inset-0 z-0 select-none outline-none transition-shadow ${
        dropActive ? 'ring-4 ring-inset ring-gold/75' : ''
      }`}
      style={{ backgroundColor: themeMode === 'light' ? '#D5E5EE' : '#101820' }}
      aria-label="Interactive 3D isometric city of memories. Drag to pan, scroll to zoom, click any building to read its story."
      onDragOver={(e) => {
        if (
          e.dataTransfer.types.includes('application/x-city-element') ||
          e.dataTransfer.types.includes('text/plain')
        ) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (!dropActive) setDropActive(true);
        }
      }}
      onDragLeave={() => {
        if (dropActive) setDropActive(false);
      }}
      onDrop={(e) => {
        setDropActive(false);
        const kind = (
          e.dataTransfer.getData('application/x-city-element') ||
          e.dataTransfer.getData('text/plain')
        ).trim() as WorldElementKind;
        if (!kind) return;
        e.preventDefault();
        const coords = projectDropPointRef.current?.(e.clientX, e.clientY) ?? undefined;
        addWorldElement(kind, undefined, coords);
      }}
    >
      {dropActive && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-30 -translate-x-1/2 rounded-full border border-gold/70 bg-midnight/90 px-4 py-1.5 font-ui-label text-xs text-gold shadow-lg">
          Drop element anywhere on the 3D map to place it
        </div>
      )}
      <Canvas
        orthographic
        shadows={shadowEnabled ? { type: THREE.PCFShadowMap } : false}
        frameloop={paused || paced ? 'demand' : 'always'}
        dpr={perf.currentDpr}
        gl={{
          powerPreference: 'high-performance',
          antialias: perf.spec.antialias,
          alpha: false,
          preserveDrawingBuffer: false,
          toneMapping: THREE.ACESFilmicToneMapping,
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
          zoom: Math.max(4.8, Math.round(resetZoom * 0.82 * 10) / 10),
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
        {paced && !paused && <PacedFrames fps={perf.spec.targetFps} />}
        <AdaptivePerformanceGovernor
          active={!tabHidden && !listViewOpen && !authModalOpen && route === '/'}
          onFallbackLowFps={reportLowFpsFallback}
        />
        <CameraDetail enabled={!walkActive && !treeWalking && !(isRealistic && perf.detectedProfile === 'high')}>
        <MapDropProjector projectorRef={projectDropPointRef} />
        <ProceduralEnvironment
          isLight={themeMode === 'light'}
          presetId={activeEnvPresetId}
          weatherId={weatherLayerOn ? computedWeather.preset.id : 'peace'}
          timeTravelActive={timeTravelLayerOn}
          timeTravelMidYear={midYear}
          isMobile={isMobileViewport}
          reducedMotion={reducedMotion}
          enabled={hdrReady && !tabHidden && !listViewOpen && route === '/'}
        />
        <CityAtmosphere
          themeMode={themeMode}
          presetId={activeEnvPresetId}
          enteredCity={enteredCity}
          reducedMotion={reducedMotion}
          weatherEnabled={weatherLayerOn}
          weatherPreset={computedWeather.preset}
          calmMode={calmMode}
          festivalLightsActive={festivalLightsActive}
          timeTravelActive={timeTravelLayerOn}
          timeTravelMidYear={midYear}
          autoLowFpsDisabled={autoLowFpsDisabled}
          shadowMapSize={fixedShadowMapSize}
          onLowFpsTrigger={reportLowFpsFallback}
        />

        {!walkActive && (
          <CameraRig
            flyRequest={cameraFlyRequest}
            enteredCity={enteredCity}
            isDrifting={createWizardOpen}
            dragLocked={isDraggingWorldItem}
            reducedMotion={reducedMotion}
            resetTarget={resetTarget}
            resetZoom={resetZoom}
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
          planarReflections={false}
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
          <>
            <DistrictIslands
              themeMode={themeMode}
              isRainy={isRainyWeather}
              ambientStage={ambientStage}
              districts={districts}
              buildings={buildings}
              customPlots={customPlots}
              customBridges={customBridges}
              activeDistrictId={activeDistrictId}
              reducedMotion={reducedMotion}
              calmMode={calmMode}
              elementLights={elementLights}
              lightSwitchMode={lightSwitchMode}
              customizeMode={customizeMode}
              sceneTransforms={sceneTransforms}
              selectedPlotId={
                selectedWorldItem?.kind === 'plot' ? selectedWorldItem.id : null
              }
              onSelectDistrict={flyToDistrict}
              onSelectCustomPlot={flyToPlot}
              onStartDragPlot={(plotId, plotName) => {
                const target: DragTargetRef = { kind: 'plot', id: plotId, label: plotName };
                setShowcaseDrag(target);
                setSelectedWorldItem(target);
                setIsDraggingWorldItem(true);
                document.body.style.cursor = 'grabbing';
              }}
              onSelectMemory={(memoryId) => selectBuildingByMemoryId(memoryId)}
              onToggleLight={toggleElementLight}
            />
            <PlacedElementsAndDragLayer
              themeMode={themeMode}
              reducedMotion={reducedMotion}
              worldElements={worldElements}
              buildings={buildings}
              draggableSceneItems={draggableSceneItems}
              elementLights={elementLights}
              lightSwitchMode={lightSwitchMode}
              customizeMode={customizeMode}
              selectedWorldItem={selectedWorldItem}
              onSelectWorldItem={setSelectedWorldItem}
              onDraggingChange={setIsDraggingWorldItem}
              onMoveItem={moveWorldItem}
              onToggleLight={toggleElementLight}
              activeDrag={showcaseDrag}
              onStartExternalDrag={(target) => {
                setShowcaseDrag(target);
                setSelectedWorldItem(target);
                setIsDraggingWorldItem(true);
                document.body.style.cursor = 'grabbing';
              }}
              onEndExternalDrag={() => {
                setShowcaseDrag(null);
                setIsDraggingWorldItem(false);
                document.body.style.cursor = 'auto';
              }}
            />
          </>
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
          sceneTransforms={sceneTransforms}
          onSelect={(memoryId) => {
            if (customizeMode) {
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
          showLabels={enteredCity && !listViewOpen}
          buildings={buildings}
          landmarks={user ? [] : landmarks}
          selectedMemoryId={selectedMemoryId}
          hoveredBuildingId={hoveredBuildingId}
          matchedMemoryIds={matchedMemoryIds}
          sceneTransforms={sceneTransforms}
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
            sceneTransforms={sceneTransforms}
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

        {user ? (
          <DrivableCarsLayer
            parkedCars={[]}
            buildings={buildings}
            includeTraffic={false}
            reducedMotion={reducedMotion}
            isLight={themeMode === 'light'}
          />
        ) : ambientReady ? (
          <StreetDetails
            buildings={buildings}
            reducedMotion={reducedMotion}
            isLight={themeMode === 'light'}
            sceneTransforms={sceneTransforms}
          />
        ) : null}
        {!user && hdrReady && <AnimalLife buildings={buildings} reducedMotion={reducedMotion} />}

        {neonFx && (
          <>
            <FuturisticLayer
              buildings={buildings}
              reducedMotion={reducedMotion}
              calmMode={calmMode}
              isLight={themeMode === 'light'}
            />
            {highFxEnabled && (
              <EffectComposer multisampling={0} enableNormalPass={false}>
                <Bloom
                  intensity={
                    themeMode === 'light'
                      ? activeEnvLighting.bloomIntensity
                      : calmMode
                        ? activeEnvLighting.bloomIntensity * 0.7
                        : activeEnvLighting.bloomIntensity + 0.1
                  }
                  luminanceThreshold={themeMode === 'light' ? 0.94 : 0.85}
                  luminanceSmoothing={0.3}
                  mipmapBlur
                />
                <Vignette eskil={false} offset={0.28} darkness={themeMode === 'light' ? 0.3 : 0.65} />
                <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
              </EffectComposer>
            )}
          </>
        )}
        </CameraDetail>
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
