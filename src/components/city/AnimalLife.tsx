import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CityBuilding } from '@/lib/api/types';
import { futureFx } from '@/lib/futureFx';
import { playAnimalSound } from '@/lib/animalSounds';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import {
  UploadedCatModel,
  UploadedCowModel,
  UploadedDogModel,
  UploadedGoatModel,
  UploadedPigeonModel,
  type CatAnimState,
  type CowAnimState,
  type DogAnimState,
  type GoatAnimState,
  type PigeonAnimState,
} from '@/components/city/UploadedCityAssets';
import type { CatSkinId } from '@/components/city/rigCatMesh';
import {
  buildWorldColliders,
  clampToDistrictOrLand,
  isOnLandOrBridge,
  isPointClearOfWorld,
  liveActorRegistry,
  resolvePointAgainstWorld,
  type WorldColliders,
} from '@/components/city/worldColliders';

type Species = 'cat' | 'dog' | 'pigeon' | 'cow' | 'goat';
type Mode = 'walk' | 'idle' | 'petted' | 'scatter';

const NOOP_RAYCAST: THREE.Mesh['raycast'] = () => undefined;
const GROUND_Y = 0.29;
const WANDER_RADIUS = 8.4;
const FACE_CAMERA = Math.PI / 4;

interface AnimalDef {
  id: string;
  species: Species;
  name: string;
  ax: number;
  az: number;
  coat: string;
  accent: string;
  catSkin?: CatSkinId;
}

/* Anchors are district centres: cats and dogs live in town, pigeons in the squares, the farm sits in the Quiet Gardens. */
const DEFS: AnimalDef[] = [
  { id: 'cat-1', species: 'cat', name: 'Mishti', ax: 1, az: -17, coat: '#B3793F', accent: '#E8DCC6', catSkin: 'sumpi' },
  { id: 'cat-2', species: 'cat', name: 'Mini', ax: 1, az: -17, coat: '#7C8189', accent: '#E8E4DC', catSkin: 'realistic' },
  { id: 'cat-3', species: 'cat', name: 'Tuni', ax: 21, az: -9, coat: '#25272C', accent: '#25272C', catSkin: 'sumpi' },
  { id: 'cat-4', species: 'cat', name: 'Puti', ax: 21, az: -9, coat: '#B3793F', accent: '#E8DCC6', catSkin: 'realistic' },
  { id: 'dog-1', species: 'dog', name: 'Bruno', ax: -19, az: -15, coat: '#B58A55', accent: '#E3D3B6' },
  { id: 'dog-2', species: 'dog', name: 'Tiger', ax: -19, az: -15, coat: '#5E4331', accent: '#C9A67C' },
  { id: 'dog-3', species: 'dog', name: 'Lalu', ax: -20, az: 12, coat: '#CDBB9C', accent: '#F0E7D6' },
  ...Array.from({ length: 4 }, (_, i): AnimalDef => ({ id: `pg-a-${i}`, species: 'pigeon', name: 'Pigeon', ax: 21, az: -9, coat: i % 2 ? '#8D949D' : '#A5ABB2', accent: '#5E7F78' })),
  ...Array.from({ length: 4 }, (_, i): AnimalDef => ({ id: `pg-b-${i}`, species: 'pigeon', name: 'Pigeon', ax: -20, az: 12, coat: i % 2 ? '#7E858E' : '#9AA0A8', accent: '#6A7F86' })),
  { id: 'cow-1', species: 'cow', name: 'Gouri', ax: -1, az: 14, coat: '#E9E5DA', accent: '#26221F' },
  { id: 'cow-2', species: 'cow', name: 'Dhola', ax: -1, az: 14, coat: '#6A4A36', accent: '#3A281D' },
  { id: 'cow-3', species: 'cow', name: 'Kalo', ax: -1, az: 14, coat: '#D9D1C1', accent: '#5A3E2B' },
  { id: 'goat-1', species: 'goat', name: 'Chagoli', ax: -1, az: 14, coat: '#D2C7AE', accent: '#B4A58A' },
  { id: 'goat-2', species: 'goat', name: 'Moti', ax: -1, az: 14, coat: '#8B6B4B', accent: '#5E4630' },
  { id: 'goat-3', species: 'goat', name: 'Bhuri', ax: -1, az: 14, coat: '#E6E1D4', accent: '#C9C1AE' },
];

const SCALE: Record<Species, number> = { cat: 1.7, dog: 1.5, pigeon: 1.9, cow: 1.25, goat: 1.45 };
const SPEED: Record<Species, number> = { cat: 0.34, dog: 0.55, pigeon: 0.22, cow: 0.12, goat: 0.2 };
const HIT: Record<Species, { r: number; y: number }> = {
  cat: { r: 0.3, y: 0.08 },
  dog: { r: 0.3, y: 0.12 },
  pigeon: { r: 0.22, y: 0.07 },
  cow: { r: 0.5, y: 0.3 },
  goat: { r: 0.3, y: 0.16 },
};

const ANIMAL_RADIUS: Record<Species, number> = {
  cat: 0.14,
  dog: 0.18,
  pigeon: 0.12,
  cow: 0.34,
  goat: 0.22,
};

interface Runtime {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  start: THREE.Vector3;
  heading: number;
  mode: Mode;
  timer: number;
  modeT: number;
  phase: number;
}

function rand(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function pickWaypoint(
  def: AnimalDef,
  from: THREE.Vector3,
  world: WorldColliders,
  radius: number,
  seed: number,
  out: THREE.Vector3
): boolean {
  const skipLowProps = def.species === 'pigeon';
  for (let k = 0; k < 24; k++) {
    const a = rand(seed + k * 3.1) * Math.PI * 2;
    const d = 1.1 + rand(seed + k * 7.7) * 4.2;
    const x = from.x + Math.cos(a) * d;
    const z = from.z + Math.sin(a) * d;
    if ((x - def.ax) ** 2 + (z - def.az) ** 2 > WANDER_RADIUS ** 2) continue;
    if (!isOnLandOrBridge(world, x, z, 0.42)) continue;
    let clear = true;
    for (const f of [0.25, 0.5, 0.75, 1.0]) {
      const px = from.x + (x - from.x) * f;
      const pz = from.z + (z - from.z) * f;
      if (!isPointClearOfWorld(world, px, pz, radius + 0.08, { skipLowProps })) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    out.set(x, GROUND_Y, z);
    return true;
  }
  return false;
}

let heartTex: THREE.CanvasTexture | null = null;
function heartTexture(): THREE.CanvasTexture {
  if (heartTex) return heartTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#FF8FA8';
    g.shadowColor = 'rgba(255,143,168,0.9)';
    g.shadowBlur = 8;
    g.beginPath();
    g.moveTo(32, 54);
    g.bezierCurveTo(6, 34, 10, 10, 32, 22);
    g.bezierCurveTo(54, 10, 58, 34, 32, 54);
    g.fill();
  }
  heartTex = new THREE.CanvasTexture(c);
  heartTex.colorSpace = THREE.SRGBColorSpace;
  return heartTex;
}

/* ------------------------------ models ------------------------------ */

const Leg: React.FC<{ name: string; pos: [number, number, number]; len: number; r: number; color: string; hoof: string }> = ({
  name,
  pos,
  len,
  r,
  color,
  hoof,
}) => (
  <group name={name} position={pos}>
    <mesh position={[0, -len / 2, 0]} castShadow raycast={NOOP_RAYCAST}>
      <cylinderGeometry args={[r, r * 0.68, len, 7]} />
      <meshStandardMaterial color={color} roughness={0.92} />
    </mesh>
    <mesh position={[0, -len + r * 0.3, r * 0.3]} raycast={NOOP_RAYCAST}>
      <boxGeometry args={[r * 1.35, r * 0.7, r * 1.9]} />
      <meshStandardMaterial color={hoof} roughness={0.6} />
    </mesh>
  </group>
);

interface QuadSpec {
  L: number;
  W: number;
  Hb: number;
  leg: number;
  legR: number;
  neck: number;
  headS: number;
  snout: number;
  ear: 'point' | 'floppy' | 'round' | 'goat';
  tail: 'long' | 'dog' | 'cow' | 'short';
  hoof: string;
  nose: string;
  horns?: boolean;
  beard?: boolean;
  patches?: boolean;
}

const QUAD: Record<'cat' | 'dog' | 'cow' | 'goat', QuadSpec> = {
  cat: { L: 0.22, W: 0.05, Hb: 0.05, leg: 0.055, legR: 0.014, neck: 0.02, headS: 0.036, snout: 0.012, ear: 'point', tail: 'long', hoof: '#EADFCF', nose: '#C98A8A' },
  dog: { L: 0.34, W: 0.075, Hb: 0.08, leg: 0.13, legR: 0.02, neck: 0.05, headS: 0.05, snout: 0.034, ear: 'floppy', tail: 'dog', hoof: '#2B2622', nose: '#1B1A1A' },
  cow: { L: 0.72, W: 0.15, Hb: 0.17, leg: 0.27, legR: 0.036, neck: 0.1, headS: 0.095, snout: 0.06, ear: 'round', tail: 'cow', hoof: '#2A2521', nose: '#D9A9A4', horns: true, patches: true },
  goat: { L: 0.38, W: 0.075, Hb: 0.085, leg: 0.17, legR: 0.02, neck: 0.07, headS: 0.055, snout: 0.04, ear: 'goat', tail: 'short', hoof: '#2A2521', nose: '#2B2622', horns: true, beard: true },
};

const Quadruped: React.FC<{ species: 'cat' | 'dog' | 'cow' | 'goat'; coat: string; accent: string }> = ({ species, coat, accent }) => {
  const s = QUAD[species];
  const bodyY = s.leg + s.Hb * 0.85;
  const hs = s.headS;
  const mat = <meshStandardMaterial color={coat} roughness={0.92} />;
  const legPos = (sx: number, sz: number): [number, number, number] => [sx * s.W * 0.62, s.leg, sz * s.L * 0.3];
  return (
    <group>
      <Leg name="legFL" pos={legPos(-1, 1)} len={s.leg} r={s.legR} color={species === 'cat' || species === 'dog' ? accent : coat} hoof={s.hoof} />
      <Leg name="legFR" pos={legPos(1, 1)} len={s.leg} r={s.legR} color={species === 'cat' || species === 'dog' ? accent : coat} hoof={s.hoof} />
      <Leg name="legBL" pos={legPos(-1, -1)} len={s.leg} r={s.legR} color={coat} hoof={s.hoof} />
      <Leg name="legBR" pos={legPos(1, -1)} len={s.leg} r={s.legR} color={coat} hoof={s.hoof} />
      <group name="body" position={[0, bodyY, 0]}>
        <mesh castShadow scale={[s.W, s.Hb, s.L / 2]} raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[1, 18, 14]} />
          {mat}
        </mesh>
        <mesh position={[0, s.Hb * 0.1, s.L * 0.22]} scale={[s.W * 1.03, s.Hb * 1.05, s.L * 0.22]} castShadow raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[1, 14, 10]} />
          {mat}
        </mesh>
        {s.patches &&
          ([
            [s.W * 0.55, s.Hb * 0.3, s.L * 0.12, 0.62, 0.55, 0.15],
            [-s.W * 0.5, s.Hb * 0.2, -s.L * 0.18, 0.58, 0.6, 0.17],
            [0, s.Hb * 0.78, -s.L * 0.05, 0.5, 0.35, 0.16],
          ] as const).map((p, i) => (
            <mesh key={i} position={[p[0], p[1], p[2]]} scale={[s.W * p[3], s.Hb * p[4], s.L * p[5]]} raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color={accent} roughness={0.95} />
            </mesh>
          ))}
        {species === 'cow' && (
          <mesh position={[0, -s.Hb * 0.8, -s.L * 0.22]} scale={[s.W * 0.4, s.Hb * 0.22, s.L * 0.08]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshStandardMaterial color="#E3B5AE" roughness={0.8} />
          </mesh>
        )}
        <mesh position={[0, s.Hb * 0.35 + s.neck * 0.3, s.L / 2 - s.W * 0.15 + s.neck * 0.15]} rotation={[0.85, 0, 0]} castShadow raycast={NOOP_RAYCAST}>
          <capsuleGeometry args={[hs * 0.42, s.neck + hs * 0.4, 4, 10]} />
          {mat}
        </mesh>
        <group name="head" position={[0, s.Hb * 0.55 + s.neck * 0.7, s.L / 2 + s.neck * 0.45]}>
          <mesh scale={[0.86, 0.82, 1]} castShadow raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[hs, 16, 12]} />
            {mat}
          </mesh>
          <mesh position={[0, -hs * 0.22, hs * 0.78]} scale={[0.62, 0.55, 1]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[s.snout, 12, 10]} />
            <meshStandardMaterial color={species === 'cow' ? '#E7C5BE' : species === 'cat' ? accent : coat} roughness={0.85} />
          </mesh>
          <mesh position={[0, -hs * 0.12, hs * 0.78 + s.snout * 0.9]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[Math.max(0.006, s.snout * 0.22), 8, 6]} />
            <meshStandardMaterial color={s.nose} roughness={0.5} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={`eye-${side}`} position={[side * hs * 0.46, hs * 0.18, hs * 0.6]} raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[Math.max(0.005, hs * 0.1), 8, 6]} />
              <meshStandardMaterial color="#14110F" roughness={0.2} metalness={0.2} />
            </mesh>
          ))}
          {[-1, 1].map((side) => {
            if (s.ear === 'point')
              return (
                <mesh key={`ear-${side}`} position={[side * hs * 0.48, hs * 0.82, -hs * 0.1]} rotation={[0, 0, -side * 0.15]} raycast={NOOP_RAYCAST}>
                  <coneGeometry args={[hs * 0.3, hs * 0.55, 4]} />
                  {mat}
                </mesh>
              );
            if (s.ear === 'floppy')
              return (
                <mesh key={`ear-${side}`} position={[side * hs * 0.78, hs * 0.2, -hs * 0.12]} rotation={[0, 0, side * 0.35]} raycast={NOOP_RAYCAST}>
                  <boxGeometry args={[hs * 0.14, hs * 0.62, hs * 0.38]} />
                  <meshStandardMaterial color={accent === coat ? coat : accent} roughness={0.92} />
                </mesh>
              );
            if (s.ear === 'round')
              return (
                <mesh key={`ear-${side}`} position={[side * hs * 0.92, hs * 0.3, -hs * 0.15]} scale={[1.3, 0.55, 0.9]} raycast={NOOP_RAYCAST}>
                  <sphereGeometry args={[hs * 0.3, 8, 6]} />
                  {mat}
                </mesh>
              );
            return (
              <mesh key={`ear-${side}`} position={[side * hs * 0.85, hs * 0.35, -hs * 0.1]} rotation={[0, 0, side * 1.1]} raycast={NOOP_RAYCAST}>
                <boxGeometry args={[hs * 0.55, hs * 0.1, hs * 0.3]} />
                {mat}
              </mesh>
            );
          })}
          {s.horns &&
            [-1, 1].map((side) => (
              <mesh
                key={`horn-${side}`}
                position={[side * hs * 0.38, hs * 0.92, -hs * 0.1]}
                rotation={species === 'goat' ? [-0.7, 0, -side * 0.25] : [0, 0, -side * 0.7]}
                raycast={NOOP_RAYCAST}
              >
                <coneGeometry args={[hs * 0.13, species === 'goat' ? hs * 1.1 : hs * 0.5, 6]} />
                <meshStandardMaterial color="#D9CFB8" roughness={0.5} />
              </mesh>
            ))}
          {s.beard && (
            <mesh position={[0, -hs * 0.78, hs * 0.5]} rotation={[Math.PI, 0, 0]} raycast={NOOP_RAYCAST}>
              <coneGeometry args={[hs * 0.14, hs * 0.5, 6]} />
              {mat}
            </mesh>
          )}
        </group>
        <group name="tail" position={[0, s.Hb * 0.3, -s.L / 2]}>
          {s.tail === 'long' && (
            <mesh position={[0, 0.07, -0.04]} rotation={[-0.75, 0, 0]} raycast={NOOP_RAYCAST}>
              <capsuleGeometry args={[0.009, 0.15, 4, 8]} />
              {mat}
            </mesh>
          )}
          {s.tail === 'dog' && (
            <mesh position={[0, 0.05, -0.04]} rotation={[-0.9, 0, 0]} raycast={NOOP_RAYCAST}>
              <capsuleGeometry args={[0.012, 0.1, 4, 8]} />
              {mat}
            </mesh>
          )}
          {s.tail === 'cow' && (
            <>
              <mesh position={[0, -0.15, -0.02]} rotation={[0.12, 0, 0]} raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[0.008, 0.006, 0.34, 6]} />
                {mat}
              </mesh>
              <mesh position={[0, -0.33, -0.03]} raycast={NOOP_RAYCAST}>
                <sphereGeometry args={[0.022, 8, 6]} />
                <meshStandardMaterial color={accent} roughness={0.95} />
              </mesh>
            </>
          )}
          {s.tail === 'short' && (
            <mesh position={[0, 0.025, -0.012]} rotation={[-0.6, 0, 0]} raycast={NOOP_RAYCAST}>
              <coneGeometry args={[0.014, 0.06, 6]} />
              {mat}
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
};

const Pigeon: React.FC<{ coat: string; accent: string }> = ({ coat, accent }) => (
  <group>
    {[-1, 1].map((side) => (
      <group key={side} name={side < 0 ? 'legL' : 'legR'} position={[side * 0.014, 0.05, 0]}>
        <mesh position={[0, -0.025, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.004, 0.0035, 0.05, 5]} />
          <meshStandardMaterial color="#C27481" roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.049, 0.006]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.012, 0.004, 0.02]} />
          <meshStandardMaterial color="#C27481" roughness={0.7} />
        </mesh>
      </group>
    ))}
    <group name="body" position={[0, 0.078, 0]}>
      <mesh castShadow scale={[0.042, 0.04, 0.07]} raycast={NOOP_RAYCAST}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshStandardMaterial color={coat} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.006, 0.042]} scale={[0.036, 0.034, 0.036]} raycast={NOOP_RAYCAST}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshStandardMaterial color={accent} roughness={0.5} metalness={0.25} />
      </mesh>
      <group name="head" position={[0, 0.048, 0.058]}>
        <mesh castShadow raycast={NOOP_RAYCAST}>
          <sphereGeometry args={[0.024, 12, 10]} />
          <meshStandardMaterial color={accent} roughness={0.55} metalness={0.2} />
        </mesh>
        <mesh position={[0, -0.003, 0.03]} rotation={[Math.PI / 2, 0, 0]} raycast={NOOP_RAYCAST}>
          <coneGeometry args={[0.006, 0.02, 6]} />
          <meshStandardMaterial color="#D9C9A8" roughness={0.6} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.016, 0.006, 0.014]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[0.004, 6, 5]} />
            <meshStandardMaterial color="#E39A3B" roughness={0.3} />
          </mesh>
        ))}
      </group>
      {[-1, 1].map((side) => (
        <group key={side} name={side < 0 ? 'wingL' : 'wingR'} position={[side * 0.036, 0.012, 0.0]}>
          <mesh position={[side * 0.005, 0, -0.036]} scale={[0.006, 0.028, 0.07]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#666D75" roughness={0.9} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.002, -0.078]} rotation={[0.18, 0, 0]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[0.04, 0.007, 0.05]} />
        <meshStandardMaterial color="#555B63" roughness={0.9} />
      </mesh>
    </group>
  </group>
);

/* ------------------------------ controller ------------------------------ */

interface Parts {
  body?: THREE.Object3D;
  head?: THREE.Object3D;
  tail?: THREE.Object3D;
  legs: THREE.Object3D[];
  wings: THREE.Object3D[];
  hearts?: THREE.Object3D;
}

function findParts(root: THREE.Object3D): Parts {
  const get = (n: string) => root.getObjectByName(n) ?? undefined;
  return {
    body: get('body'),
    head: get('head'),
    tail: get('tail'),
    legs: ['legFL', 'legBR', 'legFR', 'legBL', 'legL', 'legR'].map(get).filter(Boolean) as THREE.Object3D[],
    wings: ['wingL', 'wingR'].map(get).filter(Boolean) as THREE.Object3D[],
    hearts: get('hearts'),
  };
}

export const AnimalLife: React.FC<{ buildings: CityBuilding[]; reducedMotion: boolean }> = ({ buildings, reducedMotion }) => {
  const groupRefs = useRef<Array<THREE.Group | null>>([]);
  const partsRef = useRef<Array<Parts | null>>([]);
  const placedRef = useRef<boolean[]>([]);
  const world = useMemo(
    () => buildWorldColliders({ buildings, includeDoorways: false }),
    [buildings]
  );

  useEffect(() => {
    placedRef.current = [];
  }, [world]);

  useEffect(() => {
    return () => {
      DEFS.forEach((def) => liveActorRegistry.remove(def.id));
    };
  }, []);

  const runtime = useMemo<Runtime[]>(
    () =>
      DEFS.map((def, i) => {
        const pos = new THREE.Vector3(def.ax, GROUND_Y, def.az);
        const probe = new THREE.Vector3();
        for (let k = 0; k < 40; k++) {
          const a = rand(i * 17 + k) * Math.PI * 2;
          const d = rand(i * 31 + k * 5) * 6;
          probe.set(def.ax + Math.cos(a) * d, GROUND_Y, def.az + Math.sin(a) * d);
          pos.copy(probe);
          break;
        }
        return {
          pos,
          target: pos.clone(),
          start: pos.clone(),
          heading: rand(i + 3) * Math.PI * 2,
          mode: 'idle' as Mode,
          timer: 0.5 + rand(i + 9) * 3,
          modeT: 0,
          phase: rand(i + 21) * 6.28,
        };
      }),
    []
  );

  const petAnimal = (i: number) => {
    const def = DEFS[i];
    const rt = runtime[i];
    rt.start.copy(rt.pos);
    rt.modeT = 0;
    if (def.species === 'pigeon') {
      rt.mode = 'scatter';
      rt.timer = 3.4;
      // the rest of the flock takes off too
      DEFS.forEach((d, j) => {
        if (j !== i && d.species === 'pigeon' && d.ax === def.ax && d.az === def.az && runtime[j].mode !== 'scatter') {
          runtime[j].start.copy(runtime[j].pos);
          runtime[j].mode = 'scatter';
          runtime[j].modeT = -rand(j) * 0.4;
          runtime[j].timer = 3.4;
        }
      });
    } else {
      rt.mode = 'petted';
      rt.timer = 3.4;
    }
    playAnimalSound(def.species);
    futureFx.registerPet(def.name, def.species);
  };

  const catAnimRef = useRef<CatAnimState[]>(
    DEFS.map((_, i) => ({ mode: 'idle', trotPhase: (i * 0.37) % 1 }))
  );
  const pigeonAnimRef = useRef<PigeonAnimState[]>(
    DEFS.map((_, i) => ({ mode: 'idle', phase: i * 1.13 }))
  );
  const cowAnimRef = useRef<CowAnimState[]>(
    DEFS.map((_, i) => ({ mode: 'idle', phase: i * 1.47 }))
  );
  const dogAnimRef = useRef<DogAnimState[]>(
    DEFS.map((_, i) => ({ mode: 'idle', phase: i * 1.29, restPose: i % 2 === 0 ? 'sit' : 'lie' }))
  );
  const goatAnimRef = useRef<GoatAnimState[]>(
    DEFS.map((_, i) => ({ mode: 'idle', phase: i * 1.53 }))
  );

  const perf = usePerformanceProfile();
  const maxAnimals = perf.activeProfile === 'fallback'
    ? 6
    : perf.activeProfile === 'performance'
      ? 12
      : DEFS.length;
  const animTickRef = useRef(0);
  const animAccumRef = useRef(0);

  useFrame((state, delta) => {
    animAccumRef.current += Math.min(delta, 0.05);
    animTickRef.current = (animTickRef.current + 1) % perf.spec.animationTickDivisor;
    if (animTickRef.current !== 0 && state.clock.elapsedTime > 0.1) return;
    const dt = Math.min(animAccumRef.current, 0.12);
    animAccumRef.current = 0;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < maxAnimals; i++) {
      const def = DEFS[i];
      const g = groupRefs.current[i];
      const rt = runtime[i];
      if (!g) return;
      if (!partsRef.current[i]) partsRef.current[i] = findParts(g);
      const parts = partsRef.current[i] as Parts;
      const radius = ANIMAL_RADIUS[def.species];
      const skipLowProps = def.species === 'pigeon';

      if (!placedRef.current[i]) {
        placedRef.current[i] = true;
        let placed = false;
        for (let k = 0; k < 42; k++) {
          const a = rand(i * 13 + k * 2.3) * Math.PI * 2;
          const d = 0.8 + rand(i * 29 + k * 4.1) * 6.5;
          const x = def.ax + Math.cos(a) * d;
          const z = def.az + Math.sin(a) * d;
          if (
            isOnLandOrBridge(world, x, z, 0.45) &&
            isPointClearOfWorld(world, x, z, radius + 0.16, { skipLowProps })
          ) {
            rt.pos.set(x, GROUND_Y, z);
            rt.start.copy(rt.pos);
            placed = true;
            break;
          }
        }
        if (!placed) {
          resolvePointAgainstWorld(world, rt.pos, radius + 0.06, { skipLowProps });
          clampToDistrictOrLand(world, rt.pos, 0.35);
          rt.start.copy(rt.pos);
        }
      }

      const speed = SPEED[def.species];
      let moving = false;
      let lift = 0;

      if (rt.mode === 'idle') {
        rt.timer -= dt;
        if (rt.timer <= 0 && !reducedMotion) {
          if (pickWaypoint(def, rt.pos, world, radius, i * 100 + Math.floor(t), rt.target)) rt.mode = 'walk';
          else rt.timer = 1.6;
        } else if (rt.timer <= 0) rt.timer = 4;
      } else if (rt.mode === 'walk') {
        const dx = rt.target.x - rt.pos.x;
        const dz = rt.target.z - rt.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.1) {
          rt.mode = 'idle';
          rt.timer = 1.5 + rand(i * 7 + Math.floor(t)) * 4.5;
        } else {
          const want = Math.atan2(dx, dz);
          let diff = want - rt.heading;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          rt.heading += diff * Math.min(1, dt * 4);
          if (Math.abs(diff) < 0.9) {
            const prevX = rt.pos.x;
            const prevZ = rt.pos.z;
            const intended = speed * dt;
            rt.pos.x += Math.sin(rt.heading) * intended;
            rt.pos.z += Math.cos(rt.heading) * intended;
            resolvePointAgainstWorld(world, rt.pos, radius, {
              includeDynamicCars: true,
              skipLowProps,
            });
            clampToDistrictOrLand(world, rt.pos, 0.28);
            const moved = Math.hypot(rt.pos.x - prevX, rt.pos.z - prevZ);
            if (moved < intended * 0.28) {
              // Steer away cleanly when encountering a wall, tree, lamp, or vehicle
              if (!pickWaypoint(def, rt.pos, world, radius, i * 131 + Math.floor(t * 3), rt.target)) {
                rt.mode = 'idle';
                rt.timer = 1.2;
              } else {
                rt.heading += (i % 2 === 0 ? 1 : -1) * 0.9;
              }
            } else {
              moving = true;
            }
          }
        }
      } else if (rt.mode === 'petted') {
        rt.timer -= dt;
        rt.modeT += dt;
        let diff = FACE_CAMERA - rt.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        rt.heading += diff * Math.min(1, dt * 3);
        if (rt.timer <= 0) {
          rt.mode = 'idle';
          rt.timer = 1.2;
        }
      } else {
        rt.modeT += dt;
        const prog = Math.max(0, Math.min(1, rt.modeT / 3.2));
        const a = prog * Math.PI * 2;
        rt.pos.x = rt.start.x + (Math.cos(a) - 1) * 1.5;
        rt.pos.z = rt.start.z + Math.sin(a) * 1.5;
        rt.heading = Math.atan2(-Math.sin(a), Math.cos(a)) + 0;
        lift = Math.sin(prog * Math.PI) * 1.5;
        if (prog >= 1) {
          rt.pos.copy(rt.start);
          rt.mode = 'idle';
          rt.timer = 2 + rand(i) * 3;
        }
      }

      if (rt.mode !== 'scatter') {
        resolvePointAgainstWorld(world, rt.pos, radius, {
          includeDynamicCars: true,
          skipLowProps,
        });
        clampToDistrictOrLand(world, rt.pos, 0.28);
      }

      liveActorRegistry.upsert(
        def.id,
        'animal',
        rt.pos.x,
        rt.pos.z,
        radius,
        rt.mode !== 'scatter'
      );

      g.position.set(rt.pos.x, rt.pos.y + lift, rt.pos.z);
      g.rotation.y = rt.heading;

      if (def.species === 'cat') {
        const cs = catAnimRef.current[i];
        cs.mode = moving ? 'walk' : rt.mode === 'petted' ? 'petted' : 'idle';
        if (!reducedMotion && moving) {
          cs.trotPhase = (cs.trotPhase + dt * (speed * 4.1)) % 1;
        }
      } else if (def.species === 'pigeon') {
        const ps = pigeonAnimRef.current[i];
        ps.mode = rt.mode === 'scatter' ? 'fly' : moving ? 'walk' : 'idle';
        if (!reducedMotion && moving) {
          ps.phase += dt * 14.5;
        }
      } else if (def.species === 'cow') {
        const ks = cowAnimRef.current[i];
        ks.mode = moving ? 'walk' : rt.mode === 'petted' ? 'petted' : 'idle';
        if (!reducedMotion && moving) {
          ks.phase += dt * (speed * 22);
        }
      } else if (def.species === 'dog') {
        const ds = dogAnimRef.current[i];
        ds.mode = moving ? 'walk' : rt.mode === 'petted' ? 'petted' : 'idle';
        if (!reducedMotion && moving) {
          ds.phase += dt * (speed * 18);
        }
      } else if (def.species === 'goat') {
        const gs = goatAnimRef.current[i];
        gs.mode = moving ? 'walk' : rt.mode === 'petted' ? 'petted' : 'idle';
        if (!reducedMotion && moving) {
          gs.phase += dt * (speed * 20);
        }
      }

      if (parts.hearts) {
        const show = rt.mode === 'petted';
        parts.hearts.visible = show;
        if (show) {
          parts.hearts.children.forEach((child, k) => {
            const age = (rt.modeT * 0.55 + k * 0.33) % 1;
            child.position.set((k - 1) * 0.1, HIT[def.species].y * 2 + age * 0.5, 0);
            const mat = (child as THREE.Sprite).material as THREE.SpriteMaterial;
            mat.opacity = Math.sin(age * Math.PI);
          });
        }
      }
    }
  });

  return (
    <group>
      {DEFS.slice(0, maxAnimals).map((def, i) => {
        const scale = SCALE[def.species] * (0.94 + rand(i + 5) * 0.12);
        const hit = HIT[def.species];
        return (
          <group
            key={def.id}
            ref={(el) => {
              groupRefs.current[i] = el;
            }}
            scale={scale}
            position={[runtime[i].pos.x, GROUND_Y, runtime[i].pos.z]}
          >
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} raycast={NOOP_RAYCAST}>
              <circleGeometry args={[def.species === 'cow' ? 0.3 : def.species === 'pigeon' ? 0.05 : 0.12, 14]} />
              <meshBasicMaterial color="#0A1016" transparent opacity={0.28} depthWrite={false} />
            </mesh>
            {def.species === 'cat' ? (
              <UploadedCatModel
                skin={def.catSkin ?? 'sumpi'}
                animStateRef={catAnimRef}
                actorIndex={i}
                actorSeed={i * 1.73}
                reducedMotion={reducedMotion}
                fallback={<Quadruped species="cat" coat={def.coat} accent={def.accent} />}
              />
            ) : def.species === 'pigeon' ? (
              <UploadedPigeonModel
                animStateRef={pigeonAnimRef}
                actorIndex={i}
                actorSeed={i * 2.11}
                reducedMotion={reducedMotion}
                fallback={<Pigeon coat={def.coat} accent={def.accent} />}
              />
            ) : def.species === 'cow' ? (
              <UploadedCowModel
                animStateRef={cowAnimRef}
                actorIndex={i}
                actorSeed={i * 1.91}
                reducedMotion={reducedMotion}
                fallback={<Quadruped species="cow" coat={def.coat} accent={def.accent} />}
              />
            ) : def.species === 'dog' ? (
              <UploadedDogModel
                animStateRef={dogAnimRef}
                actorIndex={i}
                actorSeed={i * 1.63}
                reducedMotion={reducedMotion}
                fallback={<Quadruped species="dog" coat={def.coat} accent={def.accent} />}
              />
            ) : def.species === 'goat' ? (
              <UploadedGoatModel
                animStateRef={goatAnimRef}
                actorIndex={i}
                actorSeed={i * 1.77}
                coatTint={def.id === 'goat-2' ? '#C9A984' : def.id === 'goat-3' ? '#F3ECE0' : undefined}
                reducedMotion={reducedMotion}
                fallback={<Quadruped species="goat" coat={def.coat} accent={def.accent} />}
              />
            ) : (
              <Quadruped species={def.species} coat={def.coat} accent={def.accent} />
            )}
            <group name="hearts" visible={false}>
              {[0, 1, 2].map((k) => (
                <sprite key={k} scale={[0.34, 0.34, 0.34]} raycast={NOOP_RAYCAST}>
                  <spriteMaterial map={heartTexture()} transparent depthWrite={false} toneMapped={false} />
                </sprite>
              ))}
            </group>
            <mesh
              position={[0, hit.y, 0]}
              onClick={(e) => {
                e.stopPropagation();
                petAnimal(i);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                document.body.style.cursor = 'auto';
              }}
            >
              <sphereGeometry args={[hit.r, 10, 8]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};
