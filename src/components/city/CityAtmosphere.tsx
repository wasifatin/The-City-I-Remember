import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  WEATHER_PRESETS,
  type WeatherAtmospherePreset,
  type WeatherCategory,
} from '@/config/weatherConfig';
import { getSunDirectionForHdri, resolveHdriMood } from '@/components/city/RealismKit';
import { ASSET_BUDGETS } from '@/config/assetManifest';
import { qualityTier, useQualityTier } from '@/lib/qualityTier';

const LIGHT_MODE_ATMOSPHERE: Record<
  WeatherCategory,
  {
    bgColor: string;
    fogColor: string;
    ambientColor: string;
    ambientIntensity: number;
    keyLightColor: string;
    keyLightIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
  }
> = {
  happiness: {
    bgColor: '#D6E8F2',
    fogColor: '#DCEBF4',
    ambientColor: '#FFF4DC',
    ambientIntensity: 0.92,
    keyLightColor: '#FFF1CF',
    keyLightIntensity: 1.95,
    hemiSky: '#DCF0FF',
    hemiGround: '#8B9A9E',
    hemiIntensity: 0.88,
  },
  nostalgia: {
    bgColor: '#EADACA',
    fogColor: '#EFE1D2',
    ambientColor: '#FDE8C8',
    ambientIntensity: 0.88,
    keyLightColor: '#FAD7A2',
    keyLightIntensity: 1.78,
    hemiSky: '#F7E7D2',
    hemiGround: '#8C8173',
    hemiIntensity: 0.82,
  },
  sadness: {
    bgColor: '#BCCAD4',
    fogColor: '#C5D2DC',
    ambientColor: '#DCE5EC',
    ambientIntensity: 0.84,
    keyLightColor: '#E5EEF5',
    keyLightIntensity: 1.38,
    hemiSky: '#D2DFE8',
    hemiGround: '#72808C',
    hemiIntensity: 0.8,
  },
  hope: {
    bgColor: '#E8DFEB',
    fogColor: '#ECE4F0',
    ambientColor: '#FDE6DA',
    ambientIntensity: 0.9,
    keyLightColor: '#FFE0CB',
    keyLightIntensity: 1.82,
    hemiSky: '#F3E5EE',
    hemiGround: '#898691',
    hemiIntensity: 0.84,
  },
  peace: {
    bgColor: '#D5E5EE',
    fogColor: '#DDEBF3',
    ambientColor: '#F2F6EC',
    ambientIntensity: 0.9,
    keyLightColor: '#FFF5DF',
    keyLightIntensity: 1.85,
    hemiSky: '#DDF0FC',
    hemiGround: '#7F939C',
    hemiIntensity: 0.86,
  },
  mixed: {
    bgColor: '#DCE2EB',
    fogColor: '#E2E7F0',
    ambientColor: '#F2EAF4',
    ambientIntensity: 0.88,
    keyLightColor: '#FCE8D2',
    keyLightIntensity: 1.72,
    hemiSky: '#E6E9F5',
    hemiGround: '#828794',
    hemiIntensity: 0.82,
  },
};

interface CityAtmosphereProps {
  themeMode?: 'dark' | 'light';
  enteredCity: boolean;
  reducedMotion: boolean;
  weatherEnabled: boolean;
  weatherPreset: WeatherAtmospherePreset;
  calmMode: boolean;
  festivalLightsActive: boolean;
  timeTravelActive: boolean;
  timeTravelMidYear: number;
  autoLowFpsDisabled: boolean;
  shadowMapSize?: number;
  onLowFpsTrigger: () => void;
}

export const CityAtmosphere: React.FC<CityAtmosphereProps> = ({
  themeMode = 'dark',
  enteredCity,
  reducedMotion,
  weatherEnabled,
  weatherPreset,
  calmMode,
  festivalLightsActive,
  timeTravelActive,
  timeTravelMidYear,
  autoLowFpsDisabled,
  shadowMapSize = 2048,
  onLowFpsTrigger,
}) => {
  const { scene } = useThree();
  const activePreset = weatherEnabled ? weatherPreset : WEATHER_PRESETS.peace;
  const isLight = themeMode === 'light';
  const { tier } = useQualityTier();
  const isRealistic = tier === 'realistic';
  const mood = useMemo(
    () =>
      resolveHdriMood({
        isLight,
        weatherId: activePreset.id,
        timeTravelActive,
        timeTravelMidYear,
      }),
    [isLight, activePreset.id, timeTravelActive, timeTravelMidYear]
  );
  const targetSunPos = useMemo(
    () =>
      new THREE.Vector3(
        ...(isRealistic ? getSunDirectionForHdri(mood) : ([32, 42, 26] as [number, number, number]))
      ),
    [isRealistic, mood]
  );
  const lightPalette = LIGHT_MODE_ATMOSPHERE[activePreset.id] ?? LIGHT_MODE_ATMOSPHERE.peace;

  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const starsRef = useRef<THREE.Points>(null);
  const rainRef = useRef<THREE.Points>(null);
  const lanternsRef = useRef<THREE.Group>(null);

  const bgColorRef = useRef(new THREE.Color(isLight ? lightPalette.bgColor : '#101820'));
  const targetBgColor = useMemo(() => new THREE.Color(), []);
  const targetFogColor = useMemo(() => new THREE.Color(), []);
  const targetAmbColor = useMemo(() => new THREE.Color(), []);
  const targetKeyColor = useMemo(() => new THREE.Color(), []);
  const targetHemiSky = useMemo(() => new THREE.Color(), []);
  const targetHemiGround = useMemo(() => new THREE.Color(), []);
  const vintageTint = useMemo(() => new THREE.Color('#F2C57C'), []);
  const vintageFog = useMemo(() => new THREE.Color('#232024'), []);
  const modernTint = useMemo(() => new THREE.Color('#D5E3EE'), []);

  // Rolling FPS tracker for automatic low-FPS particle fallback (<24fps for 3+ seconds)
  const lowFpsAccumRef = useRef(0);
  const triggeredFallbackRef = useRef(false);

  const starPositions = useMemo(() => {
    const count = 200;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      arr[i * 3] = (Math.random() - 0.5) * 110;
      arr[i * 3 + 1] = 8 + Math.random() * 24;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 110;
    }
    return arr;
  }, []);

  const rainPositions = useMemo(() => {
    const count = 260;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      arr[i * 3] = (Math.random() - 0.5) * 76;
      arr[i * 3 + 1] = Math.random() * 16;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 76;
    }
    return arr;
  }, []);

  const lanternSeeds = useMemo(
    () =>
      Array.from({ length: 42 }).map((_, i) => ({
        x: ((i * 19) % 58) - 29,
        y: 1.5 + ((i * 7) % 14),
        z: ((i * 23) % 58) - 29,
        speed: 0.45 + (i % 5) * 0.12,
        sway: i * 0.7,
      })),
    []
  );

  useFrame((state, delta) => {
    // Auto downgrade realistic tier & particle effects when frame time stays > 22 ms for 3+ seconds
    const downgradeSec = ASSET_BUDGETS.downgradeFrameMsThreshold / 1000;
    const sustainedSec = ASSET_BUDGETS.downgradeSustainedMs / 1000;
    if (enteredCity && !triggeredFallbackRef.current && delta > downgradeSec && delta < 0.5) {
      lowFpsAccumRef.current += delta;
      if (lowFpsAccumRef.current >= sustainedSec) {
        triggeredFallbackRef.current = true;
        if (qualityTier.isRealistic()) {
          qualityTier.downgrade(
            'Switched to Standard graphics to keep frame rate smooth (frame time stayed above 22 ms for 3s).'
          );
        }
        onLowFpsTrigger();
      }
    } else {
      lowFpsAccumRef.current = Math.max(0, lowFpsAccumRef.current - delta * 0.5);
    }

    // Smooth ~2.5s atmosphere interpolation + subtle Time Travel decade tint
    const alpha = reducedMotion ? 1 : Math.min(1, delta * 1.4);

    if (isLight) {
      targetBgColor.set(lightPalette.bgColor);
      targetFogColor.set(lightPalette.fogColor);
      targetAmbColor.set(lightPalette.ambientColor);
      targetKeyColor.set(lightPalette.keyLightColor);
      targetHemiSky.set(lightPalette.hemiSky);
      targetHemiGround.set(lightPalette.hemiGround);
    } else {
      targetBgColor.set(activePreset.bgColor);
      targetFogColor.set(activePreset.fogColor);
      targetAmbColor.set(activePreset.ambientColor);
      targetKeyColor.set(activePreset.keyLightColor);
      targetHemiSky.set('#A99CC7');
      targetHemiGround.set('#121C26');
    }

    if (timeTravelActive) {
      if (timeTravelMidYear < 2005) {
        targetKeyColor.lerp(vintageTint, isLight ? 0.22 : 0.35);
        if (!isLight) targetFogColor.lerp(vintageFog, 0.25);
      } else if (timeTravelMidYear >= 2020) {
        targetKeyColor.lerp(modernTint, isLight ? 0.2 : 0.3);
      }
    }

    bgColorRef.current.lerp(targetBgColor, alpha);
    scene.background = bgColorRef.current;

    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.lerp(targetFogColor, alpha);
      const desiredNear = enteredCity
        ? isLight
          ? activePreset.fogNear + 20
          : activePreset.fogNear
        : isLight
          ? 56
          : 34;
      const desiredFar = enteredCity
        ? isLight
          ? activePreset.fogFar + 34
          : activePreset.fogFar
        : isLight
          ? 138
          : 88;
      scene.fog.near = THREE.MathUtils.lerp(scene.fog.near, desiredNear, alpha);
      scene.fog.far = THREE.MathUtils.lerp(scene.fog.far, desiredFar, alpha);
    }

    if (ambientRef.current) {
      ambientRef.current.color.lerp(targetAmbColor, alpha);
      ambientRef.current.intensity = THREE.MathUtils.lerp(
        ambientRef.current.intensity,
        isLight ? lightPalette.ambientIntensity : activePreset.ambientIntensity,
        alpha
      );
    }

    if (hemiRef.current) {
      hemiRef.current.color.lerp(targetHemiSky, alpha);
      hemiRef.current.groundColor.lerp(targetHemiGround, alpha);
      hemiRef.current.intensity = THREE.MathUtils.lerp(
        hemiRef.current.intensity,
        isLight ? lightPalette.hemiIntensity : 0.56,
        alpha
      );
    }

    if (keyLightRef.current) {
      keyLightRef.current.color.lerp(targetKeyColor, alpha);
      keyLightRef.current.intensity = THREE.MathUtils.lerp(
        keyLightRef.current.intensity,
        isLight ? lightPalette.keyLightIntensity : activePreset.keyLightIntensity,
        alpha
      );
      keyLightRef.current.position.lerp(targetSunPos, alpha);
    }

    if (reducedMotion || calmMode || autoLowFpsDisabled) return;

    const t = state.clock.elapsedTime;
    if (starsRef.current) {
      starsRef.current.rotation.y += delta * 0.005;
    }

    if (rainRef.current && weatherEnabled && activePreset.particleKind === 'rain') {
      const pos = rainRef.current.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 1) {
        let y = pos.getY(i) - delta * 8.2;
        if (y < 0) y = 16;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    if (lanternsRef.current && festivalLightsActive) {
      lanternsRef.current.children.forEach((child, idx) => {
        const seed = lanternSeeds[idx];
        if (!seed) return;
        child.position.y += delta * seed.speed;
        child.position.x = seed.x + Math.sin(t * 0.6 + seed.sway) * 0.55;
        if (child.position.y > 19) child.position.y = 0.9;
      });
    }
  });

  const showParticles = !calmMode && !autoLowFpsDisabled && !reducedMotion;
  const showDuskShafts = isRealistic && mood === 'dusk' && showParticles;

  return (
    <>
      <color attach="background" args={[isLight ? lightPalette.bgColor : '#101820']} />
      <fog
        attach="fog"
        args={[isLight ? lightPalette.fogColor : '#141E28', isLight ? 56 : 34, isLight ? 138 : 88]}
      />

      <ambientLight ref={ambientRef} color="#D6B574" intensity={0.72} />
      <hemisphereLight ref={hemiRef} color="#A99CC7" groundColor="#121C26" intensity={0.56} />
      <directionalLight
        ref={keyLightRef}
        position={[32, 42, 26]}
        color="#F0C682"
        intensity={1.48}
        castShadow
        shadow-bias={isRealistic ? -0.00035 : -0.0005}
        shadow-normalBias={isRealistic ? 0.025 : 0.035}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-near={5}
        shadow-camera-far={135}
        shadow-camera-left={-48}
        shadow-camera-right={48}
        shadow-camera-top={48}
        shadow-camera-bottom={-48}
      />
      <directionalLight
        position={[-28, 22, -24]}
        color={isLight ? '#CFE4F4' : '#7EA8C8'}
        intensity={isLight ? 0.54 : 0.62}
      />

      {/* Ambient dust & fireflies/stars (stars fade gently in daylight mode) */}
      {showParticles && (!isLight || activePreset.particleKind === 'dust') && (
        <points ref={starsRef}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[starPositions, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color={
              isLight
                ? '#F7E7C6'
                : activePreset.particleKind === 'fireflies'
                  ? '#F7D88A'
                  : '#F1E7D0'
            }
            size={activePreset.particleKind === 'fireflies' ? 0.16 : 0.12}
            transparent
            opacity={isLight ? 0.35 : 0.55}
            depthWrite={false}
          />
        </points>
      )}

      {/* Rain when weather mood is tender & rainy */}
      {showParticles && weatherEnabled && activePreset.particleKind === 'rain' && (
        <points ref={rainRef}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[rainPositions, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color={isLight ? '#7E9AA8' : '#9BB4C4'}
            size={0.12}
            transparent
            opacity={0.42}
            depthWrite={false}
          />
        </points>
      )}

      {/* Subtle volumetric light shafts at dusk (soft feathered edges, skipped in reduced-motion) */}
      {showDuskShafts && (
        <group position={[18, 9, 8]} rotation={[0.18, -0.45, 0.72]}>
          {[
            { pos: [0, 0, -6] as [number, number, number], r: 4.4, op: 0.045 },
            { pos: [-2.8, 0.8, 3.5] as [number, number, number], r: 5.2, op: 0.038 },
            { pos: [3.2, -0.5, 11.5] as [number, number, number], r: 3.9, op: 0.04 },
          ].map((shaft, idx) => (
            <mesh key={idx} position={shaft.pos} raycast={() => undefined}>
              <coneGeometry args={[shaft.r, 28, 28, 1, true]} />
              <shaderMaterial
                transparent
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
                uniforms={{
                  uColor: { value: new THREE.Color('#FFD39A') },
                  uOpacity: { value: shaft.op },
                }}
                vertexShader={`
                  varying vec2 vUv;
                  varying vec3 vNormalView;
                  varying vec3 vViewPos;
                  void main() {
                    vUv = uv;
                    vNormalView = normalize(normalMatrix * normal);
                    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                    vViewPos = -mvPos.xyz;
                    gl_Position = projectionMatrix * mvPos;
                  }
                `}
                fragmentShader={`
                  uniform vec3 uColor;
                  uniform float uOpacity;
                  varying vec2 vUv;
                  varying vec3 vNormalView;
                  varying vec3 vViewPos;
                  void main() {
                    float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.8);
                    float vertical = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
                    float alpha = edge * vertical * uOpacity;
                    gl_FragColor = vec4(uColor, alpha);
                  }
                `}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* Festival of Lights rising lanterns */}
      {festivalLightsActive && (
        <group ref={lanternsRef}>
          {lanternSeeds.map((seed, idx) => (
            <mesh key={idx} position={[seed.x, seed.y, seed.z]}>
              <cylinderGeometry args={[0.14, 0.1, 0.25, 6]} />
              <meshStandardMaterial
                color="#FFF2CE"
                emissive="#D6B574"
                emissiveIntensity={2.1}
              />
            </mesh>
          ))}
        </group>
      )}
    </>
  );
};
