import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { loadPbrMapSet } from '@/components/city/pbrMaterials';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import { useQualityTier } from '@/lib/qualityTier';

interface ReflectiveWaterProps {
  themeMode?: 'dark' | 'light';
  tintColor: string;
  shimmerColor: string;
  reducedMotion: boolean;
  /** Enable desktop planar reflections (walk mode only, disabled on mobile & low FPS). */
  planarReflections?: boolean;
}

const RealisticPlanarWater: React.FC<{
  isLight: boolean;
  tintColor: string;
  normalMap: THREE.Texture;
  reducedMotion: boolean;
}> = ({ isLight, tintColor, normalMap, reducedMotion }) => {
  const normalRef = useRef<THREE.Texture>(normalMap);
  const secondaryOffsetRef = useRef(0);

  const clonedNormal = useMemo(() => {
    const tex = normalMap.clone();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [normalMap]);

  normalRef.current = clonedNormal;

  useEffect(() => {
    return () => {
      clonedNormal.dispose();
    };
  }, [clonedNormal]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    const dt = Math.min(delta, 0.05);
    secondaryOffsetRef.current += dt;
    // Scroll wave normal diagonally with subtle cross-current oscillation
    clonedNormal.offset.x += dt * 0.032;
    clonedNormal.offset.y += dt * 0.021 + Math.sin(secondaryOffsetRef.current * 0.45) * dt * 0.008;
  });

  return (
    <mesh position={[0, -0.05, 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[170, 170, 1, 1]} />
      <MeshReflectorMaterial
        resolution={512}
        blur={[220, 80]}
        mixBlur={0.45}
        mixStrength={isLight ? 0.55 : 0.72}
        roughness={0.22}
        metalness={0.45}
        mirror={isLight ? 0.55 : 0.68}
        depthScale={0.6}
        minDepthThreshold={0.45}
        maxDepthThreshold={1.2}
        color={isLight ? '#2D7DA5' : tintColor || '#0E1C28'}
        normalMap={clonedNormal}
        normalScale={new THREE.Vector2(0.45, 0.45)}
        envMapIntensity={isLight ? 1.1 : 0.85}
      />
    </mesh>
  );
};

export const ReflectiveWater: React.FC<ReflectiveWaterProps> = ({
  themeMode = 'dark',
  tintColor,
  shimmerColor,
  reducedMotion,
  planarReflections = false,
}) => {
  const { gl } = useThree();
  const { tier } = useQualityTier();
  const perf = usePerformanceProfile();
  const waterMode = perf.spec.waterMode;
  const [waterNormalMap, setWaterNormalMap] = useState<THREE.Texture | null>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const isLight = themeMode === 'light';

  useEffect(() => {
    if (waterMode !== 'shader') {
      setWaterNormalMap(null);
      return;
    }
    let alive = true;
    void loadPbrMapSet(gl, 'tex-water-normal', [8, 8], {
      prefer1k: perf.spec.prefer1kTextures,
    }).then((set) => {
      if (alive) setWaterNormalMap(set?.normal ?? null);
    });
    return () => {
      alive = false;
    };
  }, [gl, waterMode, perf.spec.prefer1kTextures]);

  const defaultNormal = useMemo(() => {
    const tex = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      defaultNormal.dispose();
    };
  }, [defaultNormal]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(isLight ? '#2D7DA5' : '#0B131B') },
      uTintColor: { value: new THREE.Color(isLight ? '#4FA6C8' : tintColor) },
      uShimmerColor: { value: new THREE.Color(isLight ? '#FFF7DF' : shimmerColor) },
      uHorizonColor: { value: new THREE.Color(isLight ? '#D0E4F0' : '#0A1017') },
      uCanalColor: { value: new THREE.Color(isLight ? '#6EC3DE' : '#1F6185') },
      uIsLight: { value: isLight ? 1 : 0 },
      uNormalMap: { value: defaultNormal as THREE.Texture },
      uHasNormalMap: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const targetBase = useMemo(() => new THREE.Color(isLight ? '#2D7DA5' : '#0B131B'), [isLight]);
  const targetTint = useMemo(
    () => new THREE.Color(isLight ? '#53A8C9' : tintColor),
    [isLight, tintColor]
  );
  const targetShimmer = useMemo(
    () => new THREE.Color(isLight ? '#FFF8E2' : shimmerColor),
    [isLight, shimmerColor]
  );
  const targetHorizon = useMemo(() => new THREE.Color(isLight ? '#D4E6F1' : '#0A1017'), [isLight]);
  const targetCanal = useMemo(() => new THREE.Color(isLight ? '#78CAE2' : '#1F6185'), [isLight]);

  useFrame((_, delta) => {
    if (!materialRef.current) return;
    if (!reducedMotion) {
      materialRef.current.uniforms.uTime.value += delta;
    }
    const lerpSpeed = reducedMotion ? 1 : Math.min(1, delta * 3.0);
    materialRef.current.uniforms.uBaseColor.value.lerp(targetBase, lerpSpeed);
    materialRef.current.uniforms.uTintColor.value.lerp(targetTint, lerpSpeed);
    materialRef.current.uniforms.uShimmerColor.value.lerp(targetShimmer, lerpSpeed);
    materialRef.current.uniforms.uHorizonColor.value.lerp(targetHorizon, lerpSpeed);
    materialRef.current.uniforms.uCanalColor.value.lerp(targetCanal, lerpSpeed);
    materialRef.current.uniforms.uIsLight.value = THREE.MathUtils.lerp(
      materialRef.current.uniforms.uIsLight.value,
      isLight ? 1 : 0,
      lerpSpeed
    );
    materialRef.current.uniforms.uNormalMap.value = waterNormalMap ?? defaultNormal;
    materialRef.current.uniforms.uHasNormalMap.value = waterNormalMap ? 1 : 0;
  });

  if (waterMode === 'flat') {
    return (
      <mesh position={[0, -0.05, 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={false}>
        <planeGeometry args={[170, 170, 1, 1]} />
        <meshStandardMaterial
          color={isLight ? '#4A9FC4' : '#0E2030'}
          roughness={0.32}
          metalness={0.28}
        />
      </mesh>
    );
  }

  if (tier === 'realistic' && planarReflections && waterNormalMap && perf.activeProfile === 'high') {
    return (
      <RealisticPlanarWater
        isLight={isLight}
        tintColor={tintColor}
        normalMap={waterNormalMap}
        reducedMotion={reducedMotion}
      />
    );
  }

  const waterSegments = waterMode === 'lite' ? 14 : perf.activeProfile === 'balanced' ? 24 : 32;

  return (
    <mesh position={[0, -0.05, 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={perf.spec.shadows}>
      <planeGeometry args={[170, 170, waterSegments, waterSegments]} />
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={`
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            float swell = sin(worldPos.x * 0.42 + worldPos.z * 0.18 + uTime * 1.15) * 0.022
                        + cos(worldPos.z * 0.36 - worldPos.x * 0.22 - uTime * 0.92) * 0.018;
            worldPos.y += swell;
            vWorldPos = worldPos.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `}
        fragmentShader={`
          uniform float uTime;
          uniform vec3 uBaseColor;
          uniform vec3 uTintColor;
          uniform vec3 uShimmerColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uCanalColor;
          uniform float uIsLight;
          uniform sampler2D uNormalMap;
          uniform float uHasNormalMap;
          varying vec2 vUv;
          varying vec3 vWorldPos;

          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                       mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          float islandEdge(vec2 p) {
            float d = length(p - vec2(0.0, -1.0)) - 5.2;
            d = min(d, length(p - vec2(-19.0, -15.0)) - 12.6);
            d = min(d, length(p - vec2(1.0, -17.0)) - 12.6);
            d = min(d, length(p - vec2(21.0, -9.0)) - 12.6);
            d = min(d, length(p - vec2(-20.0, 12.0)) - 12.6);
            d = min(d, length(p - vec2(19.0, 15.0)) - 12.6);
            d = min(d, length(p - vec2(-1.0, 14.0)) - 12.6);
            d = min(d, length(p - vec2(-1.0, 31.0)) - 7.4);
            return d;
          }

          void main() {
            vec2 p = vWorldPos.xz;
            float t = uTime;

            // Analytic dual-swell height + slope for smooth 60fps waves everywhere
            float ph1 = p.x * 0.55 + p.y * 0.28 + t * 1.12;
            float ph2 = p.x * -0.34 + p.y * 0.64 - t * 0.90;
            float h0 = 0.5 + 0.26 * sin(ph1) + 0.22 * sin(ph2);
            vec2 swellSlope = vec2(
              0.55 * 0.26 * cos(ph1) - 0.34 * 0.22 * cos(ph2),
              0.28 * 0.26 * cos(ph1) + 0.64 * 0.22 * cos(ph2)
            );
            vec3 N = normalize(vec3(-swellSlope.x * 0.95, 1.0, -swellSlope.y * 0.95));

            vec2 texSlope = vec2(0.0);
            if (uHasNormalMap > 0.5) {
              vec3 n1 = texture2D(uNormalMap, p * 0.095 + vec2(t * 0.028, t * 0.019)).xyz * 2.0 - 1.0;
              vec3 n2 = texture2D(uNormalMap, p * 0.225 + vec2(-t * 0.031, t * 0.026)).xyz * 2.0 - 1.0;
              texSlope = n1.xy * 0.55 + n2.xy * 0.45;
              N = normalize(N + vec3(texSlope.x * 0.56, 0.0, texSlope.y * 0.56));
            } else {
              float nAlt = noise(p * 1.6 + vec2(t * 0.22, -t * 0.16));
              N = normalize(N + vec3((nAlt - 0.5) * 0.25, 0.0, (nAlt - 0.5) * 0.25));
            }

            vec3 V = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
            vec3 L = normalize(vec3(32.0, 42.0, 26.0));

            float edge = islandEdge(p);
            float shallow = smoothstep(7.5, 0.15, max(edge, 0.0));
            vec3 deep = mix(uBaseColor, uCanalColor * 0.38, 0.28);
            vec3 shallowCol = mix(uTintColor, uCanalColor, 0.62);
            vec3 body = mix(deep, shallowCol, shallow * 0.85);

            // Subsurface wave crest scatter
            float waveCrest = smoothstep(0.48, 1.15, h0 + length(texSlope) * 0.6);
            vec3 crestTint = mix(vec3(0.11, 0.32, 0.46), vec3(0.32, 0.72, 0.84), uIsLight);
            body = mix(body, crestTint, waveCrest * 0.38);

            // Sky reflection with Fresnel
            vec3 R = reflect(-V, N);
            float fres = 0.06 + 0.94 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.6);
            vec3 skyLow = mix(vec3(0.055, 0.09, 0.13), vec3(0.64, 0.81, 0.92), uIsLight);
            vec3 skyHigh = mix(vec3(0.11, 0.20, 0.30), vec3(0.34, 0.60, 0.85), uIsLight);
            vec3 sky = mix(skyLow, skyHigh, clamp(R.y * 1.35, 0.0, 1.0));
            vec3 col = mix(body, sky, clamp(fres * 1.25, 0.0, 0.86));

            // Sun & moonlit wave glints + crisp capillary sparkle
            vec3 H = normalize(L + V);
            float specBroad = pow(max(dot(N, H), 0.0), 110.0);
            float specCrisp = pow(max(dot(N, H), 0.0), 340.0);
            vec3 sunCol = mix(vec3(1.0, 0.84, 0.58), vec3(1.0, 0.98, 0.90), uIsLight);
            col += sunCol * (specBroad * 0.34 + specCrisp * mix(1.45, 2.2, uIsLight));

            // Soft warm reflections of harbor lamps near shorelines
            float warm = smoothstep(5.8, 0.35, max(edge, 0.0)) * (0.55 + 0.45 * sin(p.x * 1.7 + p.y * 1.4 + t * 0.8));
            col += vec3(1.0, 0.72, 0.42) * warm * 0.075 * (1.0 - uIsLight);
            col += uShimmerColor * smoothstep(0.52, 1.0, h0) * shallow * 0.075;

            // Animated lapping shoreline foam ripples
            float foamBand = smoothstep(1.35, 0.0, max(edge, 0.0)) * (1.0 - step(0.0, -edge));
            float lapWave = 0.5 + 0.5 * sin(edge * 4.8 - t * 2.1 + p.x * 0.9);
            float foamNoise = noise(p * 4.4 + vec2(t * 0.55, -t * 0.38));
            float foamMask = foamBand * smoothstep(0.32, 0.78, foamNoise * 0.72 + lapWave * 0.38);
            col = mix(col, vec3(0.89, 0.95, 0.98) * mix(0.56, 1.0, uIsLight), foamMask * 0.62);

            float harborDist = length(p - vec2(0.0, 2.0));
            float outerFade = smoothstep(80.0, 34.0, harborDist);
            col = mix(uHorizonColor, col, outerFade);
            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  );
};
