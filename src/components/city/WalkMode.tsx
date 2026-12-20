import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { walkInput, walkMode } from '@/lib/walkMode';
import { AnimatedGlbActor, type RigClipIntent } from '@/components/city/AnimatedGlbActor';
import { useAssetAvailable } from '@/components/city/RealModel';
import { useQualityTier } from '@/lib/qualityTier';
import {
  GROUND_Y,
  findSpawn,
  groundHeightAt,
  isClearOfColliders,
  isWalkable,
  resolveColliders,
  type WalkArea,
} from '@/components/city/walkableMap';

const NO_RAYCAST: THREE.Mesh['raycast'] = () => undefined;
const PLAYER_RADIUS = 0.14;
const WALK_SPEED = 1.25;
const RUN_SPEED = 2.7;

interface WalkModeProps {
  area: WalkArea;
  reducedMotion: boolean;
  onInteract: (memoryId: string) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** Third-person "roam as a person" controller: WASD / joystick to move, drag to look, E to read a memory. */
export const WalkMode: React.FC<WalkModeProps> = ({ area, reducedMotion, onInteract }) => {
  const { camera, gl } = useThree();
  const { tier } = useQualityTier();
  const playerAvail = useAssetAvailable(tier === 'realistic' ? 'player' : null);
  const useRealPlayer = tier === 'realistic' && (playerAvail.high || playerAvail.low);
  const [playerClip, setPlayerClip] = useState<RigClipIntent>('idle');
  const playerClipRef = useRef<RigClipIntent>('idle');
  const avatar = useRef<THREE.Group>(null);
  const limbs = useRef<{ lLeg?: THREE.Object3D; rLeg?: THREE.Object3D; lArm?: THREE.Object3D; rArm?: THREE.Object3D; torso?: THREE.Object3D } | null>(null);
  const onInteractRef = useRef(onInteract);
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
      dist: 2.0,
      phase: 0,
      speed: 0,
      nearId: null as string | null,
      prompt: null as string | null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Keyboard, mouse-look, wheel zoom. */
  useEffect(() => {
    const keys = new Set<string>();
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    const refresh = () => {
      walkInput.kbForward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
      walkInput.kbStrafe = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
      walkInput.run = keys.has('shift');
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === 'e' || k === 'enter') walkInput.interact = true;
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        keys.add(k);
        if (k.startsWith('arrow')) e.preventDefault();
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
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const pMove = (e: PointerEvent) => {
      if (dragId !== e.pointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      sim.yaw -= dx * 0.0055;
      sim.pitch = clamp(sim.pitch + dy * 0.004, 0.03, 1.25);
    };
    const pUp = (e: PointerEvent) => {
      if (dragId === e.pointerId) dragId = null;
    };
    const wheel = (e: WheelEvent) => {
      sim.dist = clamp(sim.dist + e.deltaY * 0.0018, 1.1, 4.2);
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
      walkMode.setPrompt(null);
    };
  }, [gl, sim]);

  useFrame((state, delta) => {
    const cam = state.camera as THREE.PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    const dt = Math.min(delta, 0.05);
    const s = sim;

    /* movement relative to the camera */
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
      resolveColliders(area, p, PLAYER_RADIUS);
      if (isWalkable(area, p.x, p.z)) {
        s.x = p.x;
        s.z = p.z;
      }
      s.heading = lerpAngle(s.heading, Math.atan2(ix, iz), Math.min(1, dt * 12));
      s.speed = speed;
      s.phase += dt * speed * 6.2;
    } else {
      s.speed *= 0.8;
    }
    const nextClip: RigClipIntent = s.speed > 1.85 ? 'run' : s.speed > 0.14 ? 'walk' : 'idle';
    if (useRealPlayer && playerClipRef.current !== nextClip) {
      playerClipRef.current = nextClip;
      setPlayerClip(nextClip);
    }
    s.y += (groundHeightAt(area, s.x, s.z) - s.y) * Math.min(1, dt * 14);

    /* nearest memory + interaction */
    let near: { id: string; title: string; d: number } | null = null;
    for (const it of area.interactables) {
      const d = Math.hypot(it.x - s.x, it.z - s.z);
      if (d < it.r && (!near || d < near.d)) near = { id: it.memoryId, title: it.title, d };
    }
    const nextId = near?.id ?? null;
    if (nextId !== s.nearId) {
      s.nearId = nextId;
      walkMode.setPrompt(near ? `Read “${near.title}”` : null);
    }
    if (walkInput.interact) {
      walkInput.interact = false;
      if (s.nearId) onInteractRef.current(s.nearId);
    }

    /* avatar */
    const g = avatar.current;
    if (g) {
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

    /* follow camera with simple obstacle avoidance */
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
    const bob = moving && !reducedMotion ? Math.sin(s.phase * 2) * 0.006 : 0;
    const targetPos = new THREE.Vector3(tx + dirX * dist, Math.max(0.14, ty + dirY * dist) + bob, tz + dirZ * dist);
    cam.position.lerp(targetPos, Math.min(1, dt * 16));
    cam.lookAt(tx, ty, tz);
  });

  const skin = '#C99A78';
  const proceduralAvatar = (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} raycast={NO_RAYCAST}>
        <circleGeometry args={[0.14, 16]} />
        <meshBasicMaterial color="#05090D" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={`leg-${side}`} name={side < 0 ? 'wLegL' : 'wLegR'} position={[side * 0.034, 0.31, 0]}>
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
        <group key={`arm-${side}`} name={side < 0 ? 'wArmL' : 'wArmR'} position={[side * 0.086, 0.5, 0]}>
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
      <PerspectiveCamera makeDefault fov={52} near={0.03} far={320} position={[sim.x + 1, 1.2, sim.z + 1.5]} />
      <group ref={avatar} position={[sim.x, GROUND_Y, sim.z]}>
        {useRealPlayer ? (
          <AnimatedGlbActor
            id="player"
            activeClip={playerClip}
            timeScale={playerClip === 'run' ? 1.18 : 1}
            reducedMotion={reducedMotion}
            fallback={proceduralAvatar}
          />
        ) : (
          proceduralAvatar
        )}
      </group>
    </>
  );
};
