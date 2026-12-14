import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createBuildingBlueprints } from '@/components/city/buildingBlueprints';
import { createCityTextureSet } from '@/components/city/cityTextures';
import { useCity } from '@/context/CityContext';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import type { BuildingType } from '@/lib/api/types';

const RotatingBlueprintModel: React.FC<{
  buildingType: BuildingType;
  reducedMotion: boolean;
  isLight: boolean;
}> = ({ buildingType, reducedMotion, isLight }) => {
  const groupRef = useRef<THREE.Group>(null);
  const blueprints = useMemo(() => createBuildingBlueprints(), []);
  const textures = useMemo(() => createCityTextureSet(), []);
  const bp = blueprints[buildingType];

  useEffect(() => {
    return () => {
      textures?.dispose();
      Object.values(blueprints).forEach((item) => {
        item.walls.dispose();
        item.roof.dispose();
        item.windows.dispose();
      });
    };
  }, [blueprints, textures]);

  useFrame((_, delta) => {
    if (!groupRef.current || reducedMotion) return;
    groupRef.current.rotation.y += delta * 0.45;
  });

  return (
    <group ref={groupRef} position={[0, -0.78, 0]}>
      <mesh geometry={bp.walls}>
        <meshStandardMaterial
          map={textures?.plasterMap ?? null}
          color={bp.wallColor}
          roughness={0.82}
          metalness={0.06}
        />
      </mesh>
      <mesh geometry={bp.roof}>
        <meshStandardMaterial
          map={textures?.roofTileMap ?? null}
          color={bp.roofColor}
          roughness={0.62}
          metalness={0.18}
        />
      </mesh>
      {bp.accent && (
        <mesh geometry={bp.accent}>
          <meshStandardMaterial
            color={bp.accentColor ?? '#4E7D54'}
            roughness={0.78}
            metalness={0.08}
          />
        </mesh>
      )}
      <mesh geometry={bp.windows}>
        <meshStandardMaterial
          color="#F7D88A"
          emissive="#D6B574"
          emissiveIntensity={isLight ? 0.3 : 1.65}
          roughness={0.25}
        />
      </mesh>
    </group>
  );
};

export const LiveBuildingPreview3D: React.FC<{
  buildingType: BuildingType;
  label: string;
}> = ({ buildingType, label }) => {
  const reducedMotion = useReducedMotionPreference();
  const { themeMode } = useCity();
  const isLight = themeMode === 'light';

  return (
    <div className="relative h-48 w-full overflow-hidden rounded-2xl border border-gold/25 bg-midnight/85">
      <Canvas
        orthographic
        dpr={[1, 1.5]}
        camera={{ position: [5.4, 4.6, 5.4], zoom: 48, near: 0.1, far: 45 }}
      >
        <color attach="background" args={[isLight ? '#DDEAF2' : '#101820']} />
        <ambientLight intensity={isLight ? 0.95 : 0.75} color={isLight ? '#FFF5E0' : '#F1E7D0'} />
        <directionalLight
          position={[6, 10, 5]}
          intensity={isLight ? 1.85 : 1.35}
          color={isLight ? '#FFF1D2' : '#D6B574'}
        />
        <directionalLight
          position={[-5, 4, -5]}
          intensity={0.55}
          color={isLight ? '#CFE4F4' : '#849BAA'}
        />
        <pointLight
          position={[0, 1.6, 1.8]}
          intensity={isLight ? 0.45 : 1.5}
          color="#F7D88A"
          distance={8}
        />
        <RotatingBlueprintModel
          buildingType={buildingType}
          reducedMotion={reducedMotion}
          isLight={isLight}
        />
      </Canvas>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-midnight/90 to-transparent px-4 py-2.5">
        <span className="font-serif-editorial text-lg text-cream">{label}</span>
        <span className="font-ui-label text-[11px] text-gold/85">Live 3D view</span>
      </div>
    </div>
  );
};

/**
 * Lightweight cached static SVG silhouettes for non-focused building cards
 * so mid-range phones render only 1 WebGL preview canvas at a time.
 */
export const CachedBuildingThumbnail: React.FC<{ buildingType: BuildingType }> = ({
  buildingType,
}) => {
  const paths: Record<BuildingType, React.ReactNode> = {
    house: (
      <>
        <polygon points="10,24 24,11 38,24" fill="#8B594B" />
        <rect x="13" y="23" width="22" height="16" fill="#374854" />
        <rect x="21" y="27" width="6" height="7" fill="#F4C86A" />
      </>
    ),
    garden: (
      <>
        <rect x="12" y="18" width="24" height="3" fill="#5B4638" />
        <rect x="14" y="20" width="2.5" height="17" fill="#5B4638" />
        <rect x="31.5" y="20" width="2.5" height="17" fill="#5B4638" />
        <circle cx="19" cy="27" r="6" fill="#2E5649" />
        <circle cx="29" cy="28" r="5.5" fill="#2E5649" />
        <circle cx="24" cy="23" r="2.6" fill="#F4C86A" />
      </>
    ),
    lighthouse: (
      <>
        <polygon points="19,39 21,16 27,16 29,39" fill="#3D4F5C" />
        <rect x="20.5" y="11" width="7" height="5" fill="#F4C86A" />
        <polygon points="19,11 24,5 29,11" fill="#C29B59" />
      </>
    ),
    observatory: (
      <>
        <rect x="15" y="23" width="18" height="16" fill="#2A3A47" />
        <path d="M15,23 A9,9 0 0,1 33,23 Z" fill="#B8935A" />
        <rect x="22" y="29" width="4" height="6" fill="#F4C86A" />
      </>
    ),
    cafe: (
      <>
        <rect x="11" y="18" width="26" height="21" fill="#3A4A56" />
        <polygon points="9,23 39,23 36,28 12,28" fill="#8B5449" />
        <rect x="15" y="29" width="6" height="6" fill="#F4C86A" />
        <rect x="27" y="29" width="6" height="6" fill="#F4C86A" />
      </>
    ),
    lantern: (
      <>
        <rect x="22" y="18" width="4" height="21" fill="#2C323B" />
        <path d="M18,18 L30,18 L28,11 L20,11 Z" fill="#F4C86A" />
        <polygon points="17,11 24,6 31,11" fill="#2C323B" />
      </>
    ),
    fountain: (
      <>
        <ellipse cx="24" cy="34" rx="13" ry="4.5" fill="#9A7C62" />
        <ellipse cx="24" cy="24" rx="8" ry="3" fill="#B59678" />
        <rect x="22.5" y="15" width="3" height="19" fill="#9A7C62" />
        <ellipse cx="24" cy="17" rx="4.5" ry="2" fill="#D4F2FF" />
      </>
    ),
    school: (
      <>
        <polygon points="9,20 24,10 39,20" fill="#1E2C36" />
        <rect x="11" y="20" width="26" height="19" fill="#3E4F5B" />
        <circle cx="24" cy="15" r="2.2" fill="#F4C86A" />
        <rect x="15" y="25" width="4" height="9" fill="#F4C86A" />
        <rect x="22" y="25" width="4" height="9" fill="#F4C86A" />
        <rect x="29" y="25" width="4" height="9" fill="#F4C86A" />
      </>
    ),
    station: (
      <>
        <path d="M10,22 A14,9 0 0,1 38,22 Z" fill="#202D37" />
        <rect x="12" y="22" width="20" height="15" fill="#364652" />
        <rect x="16" y="26" width="10" height="6" fill="#F4C86A" />
        <circle cx="35" cy="25" r="2.2" fill="#F4C86A" />
      </>
    ),
    monument: (
      <>
        <rect x="14" y="34" width="20" height="5" fill="#384A57" />
        <polygon points="20,34 22,12 26,12 28,34" fill="#384A57" />
        <circle cx="24" cy="9" r="3" fill="#F4C86A" />
      </>
    ),
    lake: (
      <>
        <ellipse cx="24" cy="31" rx="14" ry="6" fill="#193545" stroke="#2B3D49" strokeWidth="2" />
        <circle cx="16" cy="22" r="5" fill="#2B5347" />
        <circle cx="25" cy="30" r="2.2" fill="#F4C86A" />
      </>
    ),
    college: (
      <>
        <rect x="10" y="21" width="28" height="17" fill="#A94F42" />
        <path d="M18,21 A6,6 0 0,1 30,21 Z" fill="#EDE6D8" />
        <rect x="21" y="27" width="6" height="9" fill="#F4C86A" />
      </>
    ),
    university: (
      <>
        <rect x="9" y="23" width="30" height="15" fill="#DEC9AA" />
        <path d="M17,23 A7,7 0 0,1 31,23 Z" fill="#4B746C" />
        <rect x="22" y="28" width="4" height="8" fill="#F4C86A" />
      </>
    ),
    mosque: (
      <>
        <rect x="13" y="24" width="22" height="14" fill="#F5F2EA" />
        <path d="M17,24 A7,8 0 0,1 31,24 Z" fill="#E8DEC8" />
        <rect x="10" y="13" width="3" height="25" fill="#EAE2D2" />
        <rect x="35" y="13" width="3" height="25" fill="#EAE2D2" />
        <circle cx="24" cy="31" r="2.5" fill="#F4C86A" />
      </>
    ),
    playground: (
      <>
        <ellipse cx="24" cy="33" rx="15" ry="5" fill="#4E8F56" />
        <line x1="14" y1="30" x2="17" y2="17" stroke="#E5DAC2" strokeWidth="2" />
        <line x1="34" y1="30" x2="31" y2="17" stroke="#E5DAC2" strokeWidth="2" />
        <line x1="16" y1="17" x2="32" y2="17" stroke="#E5DAC2" strokeWidth="2" />
      </>
    ),
    bazaar: (
      <>
        <rect x="11" y="22" width="26" height="16" fill="#E5B470" />
        <polygon points="8,22 40,22 36,15 12,15" fill="#C94D46" />
        <rect x="16" y="27" width="16" height="5" fill="#F4C86A" />
      </>
    ),
    shaheed_monument: (
      <>
        <circle cx="24" cy="23" r="6" fill="#D6413C" />
        <rect x="13" y="34" width="22" height="4" fill="#F4F1EA" />
        <rect x="20" y="12" width="2.4" height="22" fill="#F4F1EA" />
        <rect x="25.6" y="12" width="2.4" height="22" fill="#F4F1EA" />
        <rect x="15" y="18" width="2.4" height="16" fill="#F4F1EA" />
        <rect x="30.6" y="18" width="2.4" height="16" fill="#F4F1EA" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 48 48"
      className="h-10 w-10 shrink-0 rounded-lg border border-gold/15 bg-midnight/80 p-1"
      aria-hidden="true"
    >
      {paths[buildingType]}
    </svg>
  );
};
