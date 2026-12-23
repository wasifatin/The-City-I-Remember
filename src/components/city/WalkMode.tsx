import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { walkInput, walkMode } from '@/lib/walkMode';
import { carForward, carRegistry, driveInput, driveMode, yawFromDirection, type CarRuntime } from '@/lib/driveMode';
import { CAR_VARIANT_LABELS } from '@/components/city/streetProps';
import { sampleRoadY } from '@/components/city/roadNetwork';
import { UploadedPlayerModel, type PlayerAnimState } from '@/components/city/UploadedCityAssets';
import {
  GROUND_Y,
  findSpawn,
  groundHeightAt,
  isClearOfColliders,
  isWalkable,
  resolveCarColliders,
  resolveColliders,
  type WalkArea,
} from '@/components/city/walkableMap';
import { doorwayRegistry, liveActorRegistry } from '@/components/city/worldColliders';

const NO_RAYCAST: THREE.Mesh['raycast'] = () => undefined;
const PLAYER_RADIUS = 0.14;
const CAR_CAPSULE_RADIUS = 0.36;
const CAR_ENTER_RADIUS = 1.95;
const WALK_SPEED = 1.25;
const RUN_SPEED = 2.7;
const CAM_TARGET = new THREE.Vector3();

interface WalkModeProps {
  area: WalkArea;
  reducedMotion: boolean;
  onInteract: (memoryId: string) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerpAngle = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

function resolveCarLiveActors(
  pos: { x: number; z: number },
  yaw: number,
  radius: number
): boolean {
  const [fx, fz] = carForward(yaw);
  let blocked = false;
  for (const actor of liveActorRegistry.values()) {
    if (!actor.active || actor.id === 'walk-player') continue;
    const min = radius + actor.radius;
    const min2 = min * min;
    for (const off of [-0.46, 0, 0.46]) {
      const cx = pos.x + fx * off;
      const cz = pos.z + fz * off;
      const dx = cx - actor.x;
      const dz = cz - actor.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < min2) {
        const d = Math.sqrt(d2) || 0.0001;
        const push = min - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
        blocked = true;
      }
    }
  }
  return blocked;
}

function resolveLiveActors(pos: { x: number; z: number }, radius: number) {
  for (const actor of liveActorRegistry.values()) {
    if (!actor.active || actor.id === 'walk-player') continue;
    const dx = pos.x - actor.x;
    const dz = pos.z - actor.z;
    const min = actor.radius + radius;
    const d2 = dx * dx + dz * dz;
    if (d2 < min * min) {
      const d = Math.sqrt(d2) || 0.0001;
      pos.x = actor.x + (dx / d) * min;
      pos.z = actor.z + (dz / d) * min;
    }
  }
}

function findCarExitSpot(area: WalkArea, car: CarRuntime): { x: number; z: number } {
  const [fx, fz] = carForward(car.yaw);
  const rx = -fz;
  const rz = fx;
  const candidates: Array<[number, number]> = [
    [car.x - rx * 0.92, car.z - rz * 0.92], // left (driver) door
    [car.x + rx * 0.92, car.z + rz * 0.92], // right door
    [car.x - fx * 1.28, car.z - fz * 1.28], // rear
    [car.x + fx * 1.28, car.z + fz * 1.28], // front
  ];
  for (const [cx, cz] of candidates) {
    if (isWalkable(area, cx, cz) && isClearOfColliders(area, cx, cz, 0.22)) {
      return { x: cx, z: cz };
    }
  }
  return findSpawn(area, car.x, car.z);
}

/**
 * Third-person & first-person exploration controller with full car driving:
 * - WASD / arrows / joystick to walk or drive
 * - V toggles 1st-person / 3rd-person view
 * - E enters/exits ANY Zhiguli car (parked or road-crossing traffic) or reads nearby memories
 * - Space handbrake, Shift run/boost, F headlights
 */
export const WalkMode: React.FC<WalkModeProps> = ({ area, reducedMotion, onInteract }) => {
  const { camera, gl } = useThree();
  const playerAnimRef = useRef<PlayerAnimState>({ mode: 'idle', walkPhase: 0 });
  const avatar = useRef<THREE.Group>(null);
  const limbs = useRef<{
    lLeg?: THREE.Object3D;
    rLeg?: THREE.Object3D;
    lArm?: THREE.Object3D;
    rArm?: THREE.Object3D;
    torso?: THREE.Object3D;
  } | null>(null);
  const onInteractRef = useRef(onInteract);
  onInteractRef.current = onInteract;

  useEffect(() => {
    return () => {
      liveActorRegistry.remove('walk-player');
    };
  }, []);
  onInteractRef.current = onInteract;

  const sim = useMemo(() => {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    let gx = 0;
    let gz = 0;
    if (dir.y < -0.01) {
      const t = (GROUND_Y - camera.position.y) / dir.y;
      gx = camera.position.x + dir.x * t;
      gz = camera.position.z + dir.z * t;
    }
    const spawn = findSpawn(area, gx, gz);
    return {
      x: spawn.x,
      z: spawn.z,
      y: GROUND_Y,
      heading: Math.atan2(-dir.x, -dir.z) + Math.PI,
      yaw: Math.atan2(-dir.x, -dir.z),
      pitch: 0.36,
      prevViewMode: 'third' as 'third' | 'first',
      dist: 2.0,
      driveDist: 3.15,
      lookYawOffset: 0,
      lookPitchOffset: -0.06,
      phase: 0,
      speed: 0,
      nearId: null as string | null,
      nearCarId: null as string | null,
      dragging: false,
      lastPrompt: null as string | null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Keyboard, mouse-look, wheel zoom. */
  useEffect(() => {
    const keys = new Set<string>();
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (t.tagName === 'INPUT' ||
        t.tagName === 'TEXTAREA' ||
        t.tagName === 'SELECT' ||
        t.isContentEditable);
    const refresh = () => {
      walkInput.kbForward =
        (keys.has('w') || keys.has('arrowup') ? 1 : 0) -
        (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
      walkInput.kbStrafe =
        (keys.has('d') || keys.has('arrowright') ? 1 : 0) -
        (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
      walkInput.run = keys.has('shift');
      driveInput.brake = keys.has(' ');
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === 'v') {
        driveMode.toggleViewMode();
        return;
      }
      if (k === 'f' && driveMode.get().drivingCarId) {
        driveMode.toggleHeadlights();
        return;
      }
      if (k === 'e' || k === 'enter') walkInput.interact = true;
      if (
        ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' '].includes(
          k
        )
      ) {
        keys.add(k);
        if (k.startsWith('arrow') || k === ' ') e.preventDefault();
        refresh();
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
      refresh();
    };
    const blur = () => {
      keys.clear();
      refresh();
    };
    let dragId: number | null = null;
    let lastX = 0;
    let lastY = 0;
    const el = gl.domElement;
    const pDown = (e: PointerEvent) => {
      dragId = e.pointerId;
      sim.dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const pMove = (e: PointerEvent) => {
      if (dragId !== e.pointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const { drivingCarId, viewMode } = driveMode.get();
      if (drivingCarId) {
        sim.lookYawOffset = clamp(sim.lookYawOffset - dx * 0.005, -2.2, 2.2);
        sim.lookPitchOffset = clamp(
          sim.lookPitchOffset - dy * 0.0035,
          viewMode === 'first' ? -0.45 : -0.95,
          viewMode === 'first' ? 0.5 : 0.25
        );
      } else {
        sim.yaw -= dx * 0.0055;
        sim.pitch =
          viewMode === 'first'
            ? clamp(sim.pitch + dy * 0.004, -0.75, 0.85)
            : clamp(sim.pitch + dy * 0.004, 0.03, 1.25);
      }
    };
    const pUp = (e: PointerEvent) => {
      if (dragId === e.pointerId) {
        dragId = null;
        sim.dragging = false;
      }
    };
    const wheel = (e: WheelEvent) => {
      if (driveMode.get().drivingCarId) {
        sim.driveDist = clamp(sim.driveDist + e.deltaY * 0.0022, 1.9, 6.2);
      } else {
        sim.dist = clamp(sim.dist + e.deltaY * 0.0018, 1.1, 4.2);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    el.addEventListener('pointerdown', pDown);
    window.addEventListener('pointermove', pMove);
    window.addEventListener('pointerup', pUp);
    window.addEventListener('pointercancel', pUp);
    el.addEventListener('wheel', wheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      el.removeEventListener('pointerdown', pDown);
      window.removeEventListener('pointermove', pMove);
      window.removeEventListener('pointerup', pUp);
      window.removeEventListener('pointercancel', pUp);
      el.removeEventListener('wheel', wheel);
      driveMode.exitCar();
      walkMode.setPrompt(null);
    };
  }, [gl, sim]);

  useFrame((state, delta) => {
    const cam = state.camera as THREE.PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    const dt = Math.min(delta, 0.05);
    const s = sim;
    const dState = driveMode.get();
    const isFirstPerson = dState.viewMode === 'first';
    if (s.prevViewMode !== dState.viewMode) {
      s.prevViewMode = dState.viewMode;
      // Reset vertical pitch when switching between eye-level 1st-person and elevated 3rd-person
      s.pitch = isFirstPerson ? 0 : 0.36;
      s.lookPitchOffset = isFirstPerson ? -0.05 : -0.26;
      s.lookYawOffset = 0;
    }
    const drivenCar = carRegistry.getById(dState.drivingCarId) ?? null;

    if (driveInput.toggleHeadlights) {
      driveInput.toggleHeadlights = false;
      if (drivenCar) driveMode.toggleHeadlights();
    }

    // ------------------------------------------------------------------
    // DRIVING MODE (any parked or traffic Zhiguli car)
    // ------------------------------------------------------------------
    if (drivenCar) {
      if (walkInput.interact || driveInput.exitCar) {
        walkInput.interact = false;
        driveInput.exitCar = false;
        const exitSpot = findCarExitSpot(area, drivenCar);
        s.x = exitSpot.x;
        s.z = exitSpot.z;
        s.y = groundHeightAt(area, s.x, s.z);
        const [fx, fz] = carForward(drivenCar.yaw);
        s.yaw = Math.atan2(-fx, -fz);
        s.heading = Math.atan2(fx, fz);
        s.pitch = isFirstPerson ? 0 : 0.36;
        s.speed = 0;
        drivenCar.speed = 0;
        drivenCar.kind = 'parked';
        driveMode.exitCar();
        walkMode.setPrompt(null);
        s.lastPrompt = null;
        return;
      }

      const throttle = clamp(walkInput.kbForward + walkInput.joyForward, -1, 1);
      const steer = clamp(walkInput.kbStrafe + walkInput.joyStrafe, -1, 1);
      const maxFwd = walkInput.run ? 6.2 : 4.2;
      const maxRev = -2.4;

      if (driveInput.brake) {
        drivenCar.speed *= Math.pow(0.06, dt);
        if (Math.abs(drivenCar.speed) < 0.08) drivenCar.speed = 0;
      } else if (throttle > 0.05) {
        const accel = drivenCar.speed < 0 ? 11.0 : walkInput.run ? 7.2 : 5.0;
        drivenCar.speed = Math.min(maxFwd, drivenCar.speed + accel * throttle * dt);
      } else if (throttle < -0.05) {
        const brakeDecel = drivenCar.speed > 0 ? 11.0 : 4.2;
        drivenCar.speed = Math.max(maxRev, drivenCar.speed + brakeDecel * throttle * dt);
      } else {
        drivenCar.speed *= Math.pow(0.18, dt);
        if (Math.abs(drivenCar.speed) < 0.03) drivenCar.speed = 0;
      }

      // Natural velocity-coupled steering (reverses intuitively in reverse gear)
      const speedRatio = clamp(Math.abs(drivenCar.speed) / 1.4, 0, 1);
      const revSign = drivenCar.speed >= -0.02 ? 1 : -1;
      const targetSteer = -steer * revSign;
      drivenCar.steerAngle += (targetSteer - drivenCar.steerAngle) * Math.min(1, dt * 10);
      if (Math.abs(drivenCar.speed) > 0.05) {
        const turnRate = 2.35 * (0.45 + 0.55 * (1 - clamp(Math.abs(drivenCar.speed) / 9, 0, 0.5)));
        drivenCar.yaw += drivenCar.steerAngle * turnRate * speedRatio * dt;
      }

      const [fx, fz] = carForward(drivenCar.yaw);
      const nx = drivenCar.x + fx * drivenCar.speed * dt;
      const nz = drivenCar.z + fz * drivenCar.speed * dt;
      const p = { x: drivenCar.x, z: drivenCar.z };

      if (isWalkable(area, nx, nz)) {
        p.x = nx;
        p.z = nz;
      } else if (isWalkable(area, nx, drivenCar.z)) {
        p.x = nx;
        drivenCar.speed *= 0.85;
      } else if (isWalkable(area, drivenCar.x, nz)) {
        p.z = nz;
        drivenCar.speed *= 0.85;
      } else {
        drivenCar.speed *= -0.2;
      }

      const beforeX = p.x;
      const beforeZ = p.z;
      resolveCarColliders(area, p, drivenCar.yaw, CAR_CAPSULE_RADIUS, drivenCar.id);
      const hitActor = resolveCarLiveActors(p, drivenCar.yaw, CAR_CAPSULE_RADIUS);
      if (isWalkable(area, p.x, p.z)) {
        drivenCar.x = p.x;
        drivenCar.z = p.z;
      } else {
        drivenCar.speed *= -0.15;
      }
      if (
        hitActor ||
        (Math.abs(drivenCar.speed) > 0.35 &&
          Math.hypot(drivenCar.x - beforeX, drivenCar.z - beforeZ) > 0.015)
      ) {
        drivenCar.speed *= 0.68;
      }
      liveActorRegistry.upsert('walk-player', 'player', drivenCar.x, drivenCar.z, 0.3, false);

      const targetY = sampleRoadY(drivenCar.x, drivenCar.z);
      const yAhead = sampleRoadY(drivenCar.x + fx * 0.45, drivenCar.z + fz * 0.45);
      const yBehind = sampleRoadY(drivenCar.x - fx * 0.45, drivenCar.z - fz * 0.45);
      drivenCar.y += (targetY - drivenCar.y) * Math.min(1, dt * 16);
      drivenCar.pitch += (Math.atan2(yAhead - yBehind, 0.9) - drivenCar.pitch) * Math.min(1, dt * 12);

      // Keep player anchor synchronized with driven car
      s.x = drivenCar.x;
      s.y = drivenCar.y;
      s.z = drivenCar.z;

      driveMode.setSpeedKmh(Math.abs(drivenCar.speed) * 14);

      if (s.lastPrompt !== null) {
        s.lastPrompt = null;
        walkMode.setPrompt(null);
      }

      if (avatar.current) avatar.current.visible = false;

      // Gently recenter head look offset when moving forward without dragging
      if (!s.dragging && Math.abs(drivenCar.speed) > 0.35) {
        s.lookYawOffset *= Math.pow(0.2, dt);
        s.lookPitchOffset += ((isFirstPerson ? -0.05 : -0.26) - s.lookPitchOffset) * Math.min(1, dt * 2.5);
      }

      const speedKick = clamp(Math.abs(drivenCar.speed) / 6.2, 0, 1);
      const desiredFov = (isFirstPerson ? 65 : 56) + speedKick * 8;
      if (Math.abs(cam.fov - desiredFov) > 0.1) {
        cam.fov += (desiredFov - cam.fov) * Math.min(1, dt * 6);
        cam.updateProjectionMatrix();
      }

      if (isFirstPerson) {
        // Elevated hood/windshield driver view keeping the painted Zhiguli hood unmistakably visible
        const rx = -fz;
        const rz = fx;
        const eyeX = drivenCar.x + fx * 0.02 - rx * 0.05;
        const eyeY = drivenCar.y + 0.62 + Math.sin(drivenCar.pitch) * 0.02;
        const eyeZ = drivenCar.z + fz * 0.02 - rz * 0.05;
        const lookYaw = drivenCar.yaw + s.lookYawOffset;
        const [lx, lz] = carForward(lookYaw);
        const lookPitch = drivenCar.pitch * 0.8 + s.lookPitchOffset;
        cam.position.set(eyeX, eyeY, eyeZ);
        cam.lookAt(
          eyeX + lx * 4.5,
          eyeY + Math.sin(lookPitch) * 4.5,
          eyeZ + lz * 4.5
        );
      } else {
        // Crisp trailing chase camera showing the FULL Zhiguli car visiting every district & bridge
        const viewYaw = drivenCar.yaw + s.lookYawOffset;
        const [bx, bz] = carForward(viewYaw);
        const elev = clamp(0.46 - s.lookPitchOffset, 0.22, 1.15);
        CAM_TARGET.set(
          drivenCar.x - bx * s.driveDist,
          Math.max(0.32, drivenCar.y + 0.56 + Math.sin(elev) * s.driveDist * 0.62),
          drivenCar.z - bz * s.driveDist
        );
        cam.position.lerp(CAM_TARGET, Math.min(1, dt * 12));
        cam.lookAt(drivenCar.x + fx * 0.65, drivenCar.y + 0.34, drivenCar.z + fz * 0.65);
      }
      return;
    }

    // ------------------------------------------------------------------
    // ON-FOOT WALK MODE (third-person OR first-person)
    // ------------------------------------------------------------------
    driveInput.exitCar = false;
    const fwd = clamp(walkInput.kbForward + walkInput.joyForward, -1, 1);
    const str = clamp(walkInput.kbStrafe + walkInput.joyStrafe, -1, 1);
    let ix = fwd * -Math.sin(s.yaw) + str * Math.cos(s.yaw);
    let iz = fwd * -Math.cos(s.yaw) + str * -Math.sin(s.yaw);
    const mag = Math.min(1, Math.hypot(ix, iz));
    const moving = mag > 0.05;
    if (moving) {
      const norm = Math.hypot(ix, iz);
      ix /= norm;
      iz /= norm;
      const speed = (walkInput.run ? RUN_SPEED : WALK_SPEED) * mag;
      const nx = s.x + ix * speed * dt;
      const nz = s.z + iz * speed * dt;
      const p = { x: s.x, z: s.z };
      if (isWalkable(area, nx, nz)) {
        p.x = nx;
        p.z = nz;
      } else if (isWalkable(area, nx, s.z)) {
        p.x = nx;
      } else if (isWalkable(area, s.x, nz)) {
        p.z = nz;
      }

      let activeDoorId: string | null = null;
      const now = state.clock.elapsedTime;
      for (const dw of area.world.doorways) {
        if (Math.hypot(p.x - dw.x, p.z - dw.z) < 0.95) {
          doorwayRegistry.requestOpen(dw.colliderId, now, 0.7);
          if (doorwayRegistry.isOpen(dw.colliderId, now)) {
            activeDoorId = dw.colliderId;
          }
          break;
        }
      }

      resolveColliders(area, p, PLAYER_RADIUS, { bypassBoxId: activeDoorId });
      resolveLiveActors(p, PLAYER_RADIUS);
      if (isWalkable(area, p.x, p.z)) {
        s.x = p.x;
        s.z = p.z;
      }
      s.heading = lerpAngle(s.heading, Math.atan2(ix, iz), Math.min(1, dt * 12));
      s.speed = speed;
      s.phase += dt * speed * 6.2;
    } else {
      const p = { x: s.x, z: s.z };
      const now = state.clock.elapsedTime;
      let activeDoorId: string | null = null;
      for (const dw of area.world.doorways) {
        if (Math.hypot(p.x - dw.x, p.z - dw.z) < 0.95) {
          doorwayRegistry.requestOpen(dw.colliderId, now, 0.7);
          if (doorwayRegistry.isOpen(dw.colliderId, now)) activeDoorId = dw.colliderId;
          break;
        }
      }
      resolveColliders(area, p, PLAYER_RADIUS, { bypassBoxId: activeDoorId });
      resolveLiveActors(p, PLAYER_RADIUS);
      if (isWalkable(area, p.x, p.z)) {
        s.x = p.x;
        s.z = p.z;
      }
      s.speed *= 0.8;
    }
    liveActorRegistry.upsert('walk-player', 'player', s.x, s.z, PLAYER_RADIUS, true);
    playerAnimRef.current.mode = s.speed > 0.14 ? 'walk' : 'idle';
    if (!reducedMotion && s.speed > 0.14) {
      const cadence = clamp(s.speed * 0.98, 1.05, 1.85);
      playerAnimRef.current.walkPhase = (playerAnimRef.current.walkPhase + dt * cadence) % 1;
    }
    s.y += (groundHeightAt(area, s.x, s.z) - s.y) * Math.min(1, dt * 14);

    // Check quick-enter request from the WalkModeHud car picker ("drive any car you like")
    if (driveInput.enterNearestVariant !== null) {
      const want = driveInput.enterNearestVariant;
      driveInput.enterNearestVariant = null;
      let chosen =
        want === 'any'
          ? carRegistry.findNearest(s.x, s.z, 200)
          : carRegistry.findNearest(s.x, s.z, 200, null, want);
      // In a personal blank city with zero cars yet, spawn the chosen Zhiguli right beside you
      if (!chosen) {
        const variant: 0 | 1 | 2 | 3 = want === 'any' ? 3 : want;
        const spawned: CarRuntime = {
          id: `personal-${variant}-${Date.now()}`,
          variant,
          label: CAR_VARIANT_LABELS[variant],
          x: s.x,
          y: groundHeightAt(area, s.x, s.z) + 0.015,
          z: s.z,
          yaw: yawFromDirection(-Math.sin(s.yaw), -Math.cos(s.yaw)),
          pitch: 0,
          speed: 0,
          steerAngle: 0,
          headlightsOn: true,
          kind: 'parked',
        };
        carRegistry.init([...carRegistry.getAll(), spawned]);
        chosen = spawned;
      }
      if (chosen) {
        chosen.kind = 'parked';
        chosen.headlightsOn = true;
        // Default to 3rd-person chase view when entering a car so the full car is immediately visible!
        s.prevViewMode = 'third';
        s.lookYawOffset = 0;
        s.lookPitchOffset = -0.26;
        s.driveDist = 2.65;
        driveMode.setViewMode('third');
        driveMode.enterCar(chosen);
        return;
      }
    }

    // Check nearest driveable Zhiguli car OR memory building
    const nearCar = carRegistry.findNearest(s.x, s.z, CAR_ENTER_RADIUS);
    let nearMem: { id: string; title: string; d: number } | null = null;
    for (const it of area.interactables) {
      const d = Math.hypot(it.x - s.x, it.z - s.z);
      if (d < it.r && (!nearMem || d < nearMem.d)) nearMem = { id: it.memoryId, title: it.title, d };
    }
    const carDist = nearCar ? Math.hypot(nearCar.x - s.x, nearCar.z - s.z) : Infinity;
    const preferCar = Boolean(nearCar && (!nearMem || carDist <= nearMem.d + 0.6));

    const nextPrompt = preferCar && nearCar
      ? `Drive ${nearCar.label}`
      : nearMem
        ? `Read “${nearMem.title}”`
        : null;
    s.nearCarId = preferCar && nearCar ? nearCar.id : null;
    s.nearId = !preferCar && nearMem ? nearMem.id : null;

    if (nextPrompt !== s.lastPrompt) {
      s.lastPrompt = nextPrompt;
      walkMode.setPrompt(nextPrompt);
    }

    if (walkInput.interact) {
      walkInput.interact = false;
      if (s.nearCarId) {
        const car = carRegistry.getById(s.nearCarId);
        if (car) {
          car.kind = 'parked';
          car.headlightsOn = true;
          // Show the FULL Zhiguli car from chase cam immediately upon entering
          s.prevViewMode = 'third';
          s.lookYawOffset = 0;
          s.lookPitchOffset = -0.26;
          s.driveDist = 2.65;
          driveMode.setViewMode('third');
          driveMode.enterCar(car);
          return;
        }
      } else if (s.nearId) {
        onInteractRef.current(s.nearId);
      }
    }

    /* avatar visibility & limb animation */
    const g = avatar.current;
    if (g) {
      g.visible = !isFirstPerson;
      if (!isFirstPerson) {
        g.position.set(s.x, s.y, s.z);
        g.rotation.y = s.heading;
        if (!limbs.current) {
          limbs.current = {
            lLeg: g.getObjectByName('wLegL') ?? undefined,
            rLeg: g.getObjectByName('wLegR') ?? undefined,
            lArm: g.getObjectByName('wArmL') ?? undefined,
            rArm: g.getObjectByName('wArmR') ?? undefined,
            torso: g.getObjectByName('wTorso') ?? undefined,
          };
        }
        const L = limbs.current;
        const amp = moving && !reducedMotion ? Math.min(0.62, 0.3 + s.speed * 0.12) : 0;
        const swing = Math.sin(s.phase) * amp;
        if (L.lLeg) L.lLeg.rotation.x = swing;
        if (L.rLeg) L.rLeg.rotation.x = -swing;
        if (L.lArm) L.lArm.rotation.x = -swing * 0.9;
        if (L.rArm) L.rArm.rotation.x = swing * 0.9;
        if (L.torso) L.torso.scale.y = 1 + Math.sin(state.clock.elapsedTime * 1.8) * 0.01;
      }
    }

    /* walk camera (first-person eye-level vs third-person follow) */
    const desiredWalkFov = isFirstPerson ? 62 : 52;
    if (Math.abs(cam.fov - desiredWalkFov) > 0.1) {
      cam.fov += (desiredWalkFov - cam.fov) * Math.min(1, dt * 8);
      cam.updateProjectionMatrix();
    }
    const bob = moving && !reducedMotion ? Math.sin(s.phase * 2) * (isFirstPerson ? 0.012 : 0.006) : 0;

    if (isFirstPerson) {
      const clampedPitch = clamp(s.pitch, -0.75, 0.85);
      const eyeX = s.x;
      const eyeY = s.y + 0.56 + bob;
      const eyeZ = s.z;
      const lookX = -Math.sin(s.yaw) * Math.cos(clampedPitch);
      const lookY = Math.sin(clampedPitch);
      const lookZ = -Math.cos(s.yaw) * Math.cos(clampedPitch);
      cam.position.set(eyeX, eyeY, eyeZ);
      cam.lookAt(eyeX + lookX * 4, eyeY + lookY * 4, eyeZ + lookZ * 4);
    } else {
      const tx = s.x;
      const ty = s.y + 0.5;
      const tz = s.z;
      const cp = Math.cos(s.pitch);
      const dirX = Math.sin(s.yaw) * cp;
      const dirY = Math.sin(s.pitch);
      const dirZ = Math.cos(s.yaw) * cp;
      let dist = s.dist;
      for (let f = 1; f >= 0.3; f -= 0.1) {
        dist = s.dist * f;
        if (isClearOfColliders(area, tx + dirX * dist, tz + dirZ * dist, 0.16)) break;
      }
      CAM_TARGET.set(
        tx + dirX * dist,
        Math.max(0.14, ty + dirY * dist) + bob,
        tz + dirZ * dist
      );
      cam.position.lerp(CAM_TARGET, Math.min(1, dt * 16));
      cam.lookAt(tx, ty, tz);
    }
  });

  const skin = '#C99A78';
  const proceduralAvatar = (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} raycast={NO_RAYCAST}>
        <circleGeometry args={[0.14, 16]} />
        <meshBasicMaterial color="#05090D" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      {[-1, 1].map((side) => (
        <group
          key={`leg-${side}`}
          name={side < 0 ? 'wLegL' : 'wLegR'}
          position={[side * 0.034, 0.31, 0]}
        >
          <mesh position={[0, -0.15, 0]} castShadow raycast={NO_RAYCAST}>
            <capsuleGeometry args={[0.025, 0.25, 4, 10]} />
            <meshStandardMaterial color="#3A4658" roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.296, 0.015]} castShadow raycast={NO_RAYCAST}>
            <boxGeometry args={[0.04, 0.026, 0.088]} />
            <meshStandardMaterial color="#F0EEE8" roughness={0.6} />
          </mesh>
        </group>
      ))}
      <mesh name="wTorso" position={[0, 0.42, 0]} scale={[1, 1, 0.66]} castShadow raycast={NO_RAYCAST}>
        <capsuleGeometry args={[0.058, 0.13, 6, 14]} />
        <meshStandardMaterial color="#2B3946" roughness={0.85} />
      </mesh>
      {[-1, 1].map((side) => (
        <group
          key={`arm-${side}`}
          name={side < 0 ? 'wArmL' : 'wArmR'}
          position={[side * 0.086, 0.5, 0]}
        >
          <mesh position={[0, -0.065, 0]} castShadow raycast={NO_RAYCAST}>
            <capsuleGeometry args={[0.02, 0.09, 4, 8]} />
            <meshStandardMaterial color="#2B3946" roughness={0.85} />
          </mesh>
          <group position={[0, -0.13, 0]} rotation={[-0.28, 0, 0]}>
            <mesh position={[0, -0.055, 0]} castShadow raycast={NO_RAYCAST}>
              <capsuleGeometry args={[0.016, 0.08, 4, 8]} />
              <meshStandardMaterial color="#2B3946" roughness={0.85} />
            </mesh>
            <mesh position={[0, -0.122, 0]} raycast={NO_RAYCAST}>
              <sphereGeometry args={[0.0175, 10, 8]} />
              <meshStandardMaterial color={skin} roughness={0.6} />
            </mesh>
          </group>
        </group>
      ))}
      <group position={[0, 0.585, 0]}>
        <mesh position={[0, -0.05, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.02, 0.024, 0.05, 10]} />
          <meshStandardMaterial color={skin} roughness={0.6} />
        </mesh>
        <mesh scale={[0.92, 1.1, 1]} castShadow raycast={NO_RAYCAST}>
          <sphereGeometry args={[0.044, 18, 14]} />
          <meshStandardMaterial color={skin} roughness={0.58} />
        </mesh>
        <mesh position={[0, 0.012, -0.007]} scale={[0.95, 1.05, 1]} raycast={NO_RAYCAST}>
          <sphereGeometry args={[0.0475, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshStandardMaterial color="#2A1D17" roughness={0.9} />
        </mesh>
      </group>
    </>
  );

  return (
    <>
      <PerspectiveCamera
        makeDefault
        fov={52}
        near={0.03}
        far={320}
        position={[sim.x + 1, 1.2, sim.z + 1.5]}
      />
      <group ref={avatar} position={[sim.x, GROUND_Y, sim.z]}>
        <UploadedPlayerModel
          animStateRef={playerAnimRef}
          reducedMotion={reducedMotion}
          fallback={proceduralAvatar}
        />
      </group>
    </>
  );
};
