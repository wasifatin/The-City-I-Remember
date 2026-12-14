import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import gsap from 'gsap';
import * as THREE from 'three';
import { createBuildingBlueprints } from '@/components/city/buildingBlueprints';
import type { CityBuilding } from '@/lib/api/types';

interface BuildingRiseSequenceProps {
  building: CityBuilding;
  reducedMotion: boolean;
}

export const BuildingRiseSequence: React.FC<BuildingRiseSequenceProps> = ({
  building,
  reducedMotion,
}) => {
  const buildingGroupRef = useRef<THREE.Group>(null);
  const foundationRingRef = useRef<THREE.Mesh>(null);
  const rippleRingRef = useRef<THREE.Mesh>(null);
  const windowMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const blueprints = useMemo(() => createBuildingBlueprints(), []);
  const bp = blueprints[building.buildingType];

  const particlePositions = useMemo(() => {
    const count = 48;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const rad = 0.6 + (i % 5) * 0.25;
      arr[i * 3] = Math.cos(angle) * rad;
      arr[i * 3 + 1] = (i % 7) * 0.14;
      arr[i * 3 + 2] = Math.sin(angle) * rad;
    }
    return arr;
  }, []);

  useEffect(() => {
    return () => {
      Object.values(blueprints).forEach((item) => {
        item.walls.dispose();
        item.roof.dispose();
        item.windows.dispose();
      });
    };
  }, [blueprints]);

  // Choreographed 4.2s GSAP sequence (or simple gentle fade when reducedMotion is enabled)
  useEffect(() => {
    const group = buildingGroupRef.current;
    const foundation = foundationRingRef.current;
    const ripple = rippleRingRef.current;
    const winMat = windowMatRef.current;
    if (!group || !foundation || !ripple || !winMat) return undefined;

    if (reducedMotion) {
      group.position.y = 0.25;
      group.scale.setScalar(building.scale);
      winMat.emissiveIntensity = 1.8;
      foundation.scale.setScalar(1);
      ripple.scale.setScalar(0.1);
      return undefined;
    }

    const tl = gsap.timeline();

    // Start buried below ground, unlit
    group.position.y = -1.85;
    group.scale.set(building.scale * 0.72, building.scale * 0.25, building.scale * 0.72);
    winMat.emissiveIntensity = 0.05;
    foundation.scale.setScalar(0.15);
    ripple.scale.setScalar(0.1);
    (ripple.material as THREE.MeshBasicMaterial).opacity = 0;

    // Step 1: Golden foundation outline draws on the plot (0.7s -> 1.4s)
    tl.to(
      foundation.scale,
      { x: 1, y: 1, z: 1, duration: 0.8, delay: 0.75, ease: 'power2.out' },
      0
    );

    // Step 2: Building rises from ground with gentle overshoot & settle (1.4s -> 3.0s)
    tl.to(
      group.position,
      { y: 0.25, duration: 1.45, ease: 'power3.out' },
      1.35
    );
    tl.to(
      group.scale,
      {
        x: building.scale,
        y: building.scale,
        z: building.scale,
        duration: 1.55,
        ease: 'back.out(1.25)',
      },
      1.35
    );

    // Step 3: Interior windows warm up sequentially (2.6s -> 3.4s)
    tl.to(winMat, { emissiveIntensity: 2.35, duration: 0.8, ease: 'power2.inOut' }, 2.55);

    // Step 4: Ripple of light travels outward across neighboring buildings (3.1s -> 4.2s)
    tl.to(ripple.material, { opacity: 0.75, duration: 0.2 }, 3.05);
    tl.to(ripple.scale, { x: 10, y: 10, z: 1, duration: 1.15, ease: 'power2.out' }, 3.05);
    tl.to(ripple.material, { opacity: 0, duration: 0.85, ease: 'power1.out' }, 3.35);

    return () => {
      tl.kill();
    };
  }, [building.id, building.scale, reducedMotion]);

  // Gentle rising gold dust particles around the plot
  useFrame((_, delta) => {
    if (!particlesRef.current || reducedMotion) return;
    const pos = particlesRef.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      let y = pos.getY(i) + delta * 0.95;
      if (y > 2.8) y = 0.05;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    particlesRef.current.rotation.y += delta * 0.5;
  });

  return (
    <group position={[building.posX, 0, building.posZ]}>
      {/* Foundation ring */}
      <mesh
        ref={foundationRingRef}
        position={[0, 0.295, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={6}
      >
        <ringGeometry args={[1.15, 1.38, 8]} />
        <meshBasicMaterial color="#D6B574" transparent opacity={0.85} depthWrite={false} />
      </mesh>

      {/* Outward light ripple ring */}
      <mesh ref={rippleRingRef} position={[0, 0.315, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={7}>
        <ringGeometry args={[0.9, 1.08, 36]} />
        <meshBasicMaterial color="#F7D88A" transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Rising golden dust */}
      {!reducedMotion && (
        <points ref={particlesRef} position={[0, 0.3, 0]}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[particlePositions, 3]} />
          </bufferGeometry>
          <pointsMaterial color="#F7D88A" size={0.14} transparent opacity={0.8} depthWrite={false} />
        </points>
      )}

      {/* Rising architectural building */}
      <group ref={buildingGroupRef} rotation={[0, building.rotationY, 0]}>
        <mesh geometry={bp.walls} castShadow receiveShadow>
          <meshStandardMaterial color={bp.wallColor} roughness={0.82} metalness={0.08} />
        </mesh>
        <mesh geometry={bp.roof} castShadow>
          <meshStandardMaterial color={bp.roofColor} roughness={0.68} metalness={0.18} />
        </mesh>
        <mesh geometry={bp.windows}>
          <meshStandardMaterial
            ref={windowMatRef}
            color="#FFF2CE"
            emissive="#D6B574"
            emissiveIntensity={0.2}
            roughness={0.2}
          />
        </mesh>
      </group>
    </group>
  );
};
