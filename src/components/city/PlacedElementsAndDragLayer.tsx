import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { getWorldElementCatalogItem } from '@/config/worldElementsRegistry';
import type { DraggableSceneItemSpec } from '@/config/draggableSceneCatalog';
import type { PlacedWorldElement } from '@/config/expansionPlots';
import { createVariantBuildingBlueprints } from '@/components/city/buildingBlueprints';
import { LivingWaterfallFountain } from '@/components/city/LivingWorldProps';
import {
  UploadedBoyCyclistModel,
  UploadedCatModel,
  UploadedChildModel,
  UploadedCitizenModel,
  UploadedCowModel,
  UploadedDogModel,
  UploadedFountainModel,
  UploadedGenericAssetModel,
  UploadedGoatModel,
  UploadedPalmTreeModel,
  UploadedPigeonModel,
  UploadedPlayerModel,
  UploadedPlaysetModel,
  UploadedShaheedMinarModel,
  UploadedShopModel,
  UploadedStationModel,
  UploadedStatueModel,
  UploadedTrainCarModel,
  UploadedTreeSingle,
  UploadedWoodenBoatModel,
  UploadedWoodenBridgeModel,
  type CatAnimState,
  type CitizenAnimState,
  type CowAnimState,
  type CyclistPhysicsState,
  type DogAnimState,
  type GoatAnimState,
  type PigeonAnimState,
  type PlayerAnimState,
} from '@/components/city/UploadedCityAssets';
import { playAnimalSound } from '@/lib/animalSounds';
import type { CityBuilding } from '@/lib/api/types';

export interface DragTargetRef {
  kind: 'element' | 'plot' | 'building' | 'scene';
  id: string;
  label?: string;
  x?: number;
  z?: number;
}

interface PlacedElementsAndDragLayerProps {
  themeMode: 'dark' | 'light';
  reducedMotion: boolean;
  worldElements: PlacedWorldElement[];
  buildings: CityBuilding[];
  draggableSceneItems?: DraggableSceneItemSpec[];
  elementLights: Record<string, boolean>;
  lightSwitchMode: boolean;
  customizeMode: boolean;
  selectedWorldItem: DragTargetRef | null;
  onSelectWorldItem: (item: DragTargetRef | null) => void;
  onDraggingChange: (dragging: boolean) => void;
  onMoveItem: (kind: DragTargetRef['kind'], id: string, x: number, z: number) => void;
  onToggleLight: (elementId: string) => void;
  /** Optional external drag starter when parent (PersonalWorldLayer / CityCanvas) also drags plots */
  activeDrag?: DragTargetRef | null;
  onStartExternalDrag?: (target: DragTargetRef) => void;
  onEndExternalDrag?: () => void;
}

const PlacedCitizenElement: React.FC<{
  variant: 0 | 1 | 2 | 3 | 4 | 5;
  gender: 'male' | 'female';
  reducedMotion: boolean;
}> = ({ variant, gender, reducedMotion }) => {
  const animRef = useRef<CitizenAnimState[]>([{ mode: 'idle', walkPhase: 0.4 }]);
  return (
    <UploadedCitizenModel
      variant={variant}
      gender={gender}
      animStateRef={animRef}
      actorIndex={0}
      actorSeed={variant * 1.1 + 0.5}
      reducedMotion={reducedMotion}
      fallback={
        <mesh position={[0, 0.32, 0]} castShadow>
          <capsuleGeometry args={[0.1, 0.34, 4, 8]} />
          <meshStandardMaterial color="#8DA3B5" roughness={0.75} />
        </mesh>
      }
    />
  );
};

const PlacedPlayerElement: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const animRef = useRef<PlayerAnimState>({ mode: 'idle', walkPhase: 0 });
  return (
    <UploadedPlayerModel
      animStateRef={animRef}
      reducedMotion={reducedMotion}
      fallback={
        <mesh position={[0, 0.34, 0]} castShadow>
          <capsuleGeometry args={[0.11, 0.38, 4, 8]} />
          <meshStandardMaterial color="#2C3E50" roughness={0.65} />
        </mesh>
      }
    />
  );
};

const PlacedBoyCyclistElement: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const phyRef = useRef<CyclistPhysicsState[]>([{ wheelAngle: 0, crankAngle: 0, steerLean: 0 }]);
  useFrame((_, delta) => {
    if (reducedMotion) return;
    const s = phyRef.current[0];
    s.wheelAngle += delta * 2.2;
    s.crankAngle += delta * 1.6;
  });
  return (
    <UploadedBoyCyclistModel
      physicsRef={phyRef}
      actorIndex={0}
      fallback={
        <mesh position={[0, 0.3, 0]} castShadow>
          <boxGeometry args={[0.28, 0.45, 0.72]} />
          <meshStandardMaterial color="#C86D51" roughness={0.75} />
        </mesh>
      }
    />
  );
};

const PlacedCatElement: React.FC<{ skin: 'sumpi' | 'realistic'; reducedMotion: boolean }> = ({
  skin,
  reducedMotion,
}) => {
  const animRef = useRef<CatAnimState[]>([{ mode: 'walk', trotPhase: 0 }]);
  useFrame((_, delta) => {
    if (reducedMotion) return;
    animRef.current[0].trotPhase += delta * 1.5;
  });
  return (
    <UploadedCatModel
      skin={skin}
      animStateRef={animRef}
      actorIndex={0}
      actorSeed={skin === 'sumpi' ? 0.3 : 1.7}
      reducedMotion={reducedMotion}
      fallback={
        <mesh position={[0, 0.16, 0]} castShadow>
          <sphereGeometry args={[0.15, 10, 10]} />
          <meshStandardMaterial color="#D28A49" roughness={0.8} />
        </mesh>
      }
    />
  );
};

const PlacedDogElement: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const animRef = useRef<DogAnimState[]>([{ mode: 'idle', phase: 0, restPose: 'sit' }]);
  useFrame((_, delta) => {
    if (reducedMotion) return;
    animRef.current[0].phase += delta * 1.8;
  });
  return (
    <UploadedDogModel
      animStateRef={animRef}
      actorIndex={0}
      actorSeed={0.9}
      reducedMotion={reducedMotion}
      fallback={
        <mesh position={[0, 0.22, 0]} castShadow>
          <sphereGeometry args={[0.19, 10, 10]} />
          <meshStandardMaterial color="#B58A55" roughness={0.8} />
        </mesh>
      }
    />
  );
};

const PlacedPigeonElement: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const animRef = useRef<PigeonAnimState[]>([{ mode: 'idle', phase: 0 }]);
  useFrame((_, delta) => {
    if (reducedMotion) return;
    animRef.current[0].phase += delta * 2.2;
  });
  return (
    <UploadedPigeonModel
      animStateRef={animRef}
      actorIndex={0}
      actorSeed={1.2}
      reducedMotion={reducedMotion}
      fallback={
        <mesh position={[0, 0.1, 0]} castShadow>
          <sphereGeometry args={[0.1, 8, 8]} />
          <meshStandardMaterial color="#9AA0A8" roughness={0.8} />
        </mesh>
      }
    />
  );
};

const PlacedCowElement: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const animRef = useRef<CowAnimState[]>([{ mode: 'idle', phase: 0 }]);
  useFrame((_, delta) => {
    if (reducedMotion) return;
    animRef.current[0].phase += delta * 1.2;
  });
  return (
    <UploadedCowModel
      animStateRef={animRef}
      actorIndex={0}
      actorSeed={0.4}
      reducedMotion={reducedMotion}
      fallback={
        <mesh position={[0, 0.34, 0]} castShadow>
          <boxGeometry args={[0.42, 0.48, 0.72]} />
          <meshStandardMaterial color="#ECE8DD" roughness={0.8} />
        </mesh>
      }
    />
  );
};

const PlacedGoatElement: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const animRef = useRef<GoatAnimState[]>([{ mode: 'idle', phase: 0 }]);
  useFrame((_, delta) => {
    if (reducedMotion) return;
    animRef.current[0].phase += delta * 1.5;
  });
  return (
    <UploadedGoatModel
      animStateRef={animRef}
      actorIndex={0}
      actorSeed={2.1}
      reducedMotion={reducedMotion}
      fallback={
        <mesh position={[0, 0.22, 0]} castShadow>
          <sphereGeometry args={[0.18, 8, 8]} />
          <meshStandardMaterial color="#D5C8AC" roughness={0.8} />
        </mesh>
      }
    />
  );
};

export const WorldElementMesh: React.FC<{
  el: PlacedWorldElement;
  isLight: boolean;
  reducedMotion: boolean;
  isLit: boolean;
  isSelected: boolean;
  customizeMode: boolean;
  culturalBlueprints: ReturnType<typeof createVariantBuildingBlueprints>;
  onSelectOrToggle: () => void;
  onPointerDownItem: (e: { stopPropagation: () => void }) => void;
}> = ({
  el,
  isLight,
  reducedMotion,
  isLit,
  isSelected,
  customizeMode,
  culturalBlueprints,
  onSelectOrToggle,
  onPointerDownItem,
}) => {
  const catalogItem = getWorldElementCatalogItem(el.kind);

  const renderVisual = () => {
    switch (el.kind) {
      case 'tree-spruce':
        return (
          <UploadedTreeSingle
            species={0}
            fallback={
              <group>
                <mesh position={[0, 0.32, 0]} castShadow>
                  <cylinderGeometry args={[0.09, 0.13, 0.64, 10]} />
                  <meshStandardMaterial color="#6A4A35" roughness={0.9} />
                </mesh>
                {[0.65, 1.05, 1.42].map((y, idx) => (
                  <mesh key={idx} position={[0, y, 0]} castShadow>
                    <coneGeometry args={[0.62 - idx * 0.15, 0.72 - idx * 0.1, 10]} />
                    <meshStandardMaterial color={idx % 2 === 0 ? '#3E6E52' : '#4C7E60'} roughness={0.85} />
                  </mesh>
                ))}
              </group>
            }
          />
        );
      case 'tree-oak':
      case 'tree-maple':
        return (
          <UploadedTreeSingle
            species={el.kind === 'tree-oak' ? 1 : 2}
            fallback={
              <group>
                <mesh position={[0, 0.42, 0]} castShadow>
                  <cylinderGeometry args={[0.1, 0.15, 0.84, 10]} />
                  <meshStandardMaterial color="#6A4D38" roughness={0.9} />
                </mesh>
                <mesh position={[0, 1.08, 0]} castShadow>
                  <dodecahedronGeometry args={[0.56, 1]} />
                  <meshStandardMaterial color={el.kind === 'tree-oak' ? '#D99D44' : '#C95D42'} roughness={0.82} />
                </mesh>
              </group>
            }
          />
        );
      case 'tree-blossom':
        return (
          <group>
            <mesh position={[0, 0.42, 0]} castShadow>
              <cylinderGeometry args={[0.1, 0.15, 0.84, 10]} />
              <meshStandardMaterial color="#6A4D38" roughness={0.9} />
            </mesh>
            <mesh position={[0, 1.08, 0]} castShadow>
              <dodecahedronGeometry args={[0.56, 1]} />
              <meshStandardMaterial color="#F4A6BE" roughness={0.82} />
            </mesh>
            <mesh position={[0.25, 1.24, 0.18]} castShadow>
              <dodecahedronGeometry args={[0.36, 1]} />
              <meshStandardMaterial color="#FAD0DF" roughness={0.82} />
            </mesh>
          </group>
        );
      case 'palm':
        return (
          <UploadedPalmTreeModel
            scale={0.92}
            phase={el.x * 0.3 + el.z * 0.2}
            reducedMotion={reducedMotion}
            fallback={
              <mesh position={[0, 0.6, 0]} castShadow>
                <cylinderGeometry args={[0.075, 0.12, 1.2, 10]} />
                <meshStandardMaterial color="#755840" roughness={0.9} />
              </mesh>
            }
          />
        );
      case 'lantern':
        return (
          <group>
            <mesh position={[0, 0.62, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.075, 1.24, 10]} />
              <meshStandardMaterial color="#2C353D" metalness={0.5} roughness={0.4} />
            </mesh>
            <mesh position={[0, 1.3, 0]}>
              <sphereGeometry args={[0.16, 12, 12]} />
              <meshStandardMaterial
                color={isLit ? '#FFF0C2' : '#53606B'}
                emissive={isLit ? '#F4C86A' : '#000000'}
                emissiveIntensity={isLit ? 2.2 : 0}
              />
            </mesh>
          </group>
        );
      case 'lamp-moscow':
        return (
          <group>
            <UploadedGenericAssetModel
              url="/assets/models/props/lamp-moscow.glb"
              lit={isLit}
              isLight={isLight}
              fallback={
                <mesh position={[0, 0.72, 0]} castShadow>
                  <cylinderGeometry args={[0.05, 0.09, 1.44, 8]} />
                  <meshStandardMaterial color="#283138" metalness={0.55} roughness={0.45} />
                </mesh>
              }
            />
            {isLit && !isLight && (
              <pointLight position={[0, 1.5, 0]} color="#FFE29E" intensity={1.1} distance={6.5} decay={2} />
            )}
          </group>
        );
      case 'fountain':
        return (
          <UploadedFountainModel
            fallback={
              <LivingWaterfallFountain
                position={[0, 0, 0]}
                scale={0.95}
                reducedMotion={reducedMotion}
                isLight={isLight}
                memoryId={el.id}
                onSelectMemory={() => onSelectOrToggle()}
              />
            }
          />
        );
      case 'statue-dream':
        return (
          <UploadedStatueModel
            fallback={
              <mesh position={[0, 1.1, 0]} castShadow>
                <cylinderGeometry args={[0.25, 0.42, 2.2, 8]} />
                <meshStandardMaterial color="#C8C2B4" roughness={0.78} />
              </mesh>
            }
          />
        );
      case 'station-sholashahar':
        return (
          <UploadedStationModel
            isLight={isLight}
            fallback={
              <mesh position={[0, 0.85, 0]} castShadow>
                <boxGeometry args={[4.2, 1.7, 2.4]} />
                <meshStandardMaterial color="#C7B8A5" roughness={0.82} />
              </mesh>
            }
          />
        );
      case 'boat':
        return (
          <group position={[0, -0.16, 0]}>
            <UploadedWoodenBoatModel
              fallback={
                <mesh scale={[0.56, 0.36, 1.42]} castShadow>
                  <sphereGeometry args={[0.56, 14, 10]} />
                  <meshStandardMaterial color="#694B35" roughness={0.8} />
                </mesh>
              }
            />
            <mesh position={[0, 0.28, -0.78]}>
              <sphereGeometry args={[0.068, 10, 10]} />
              <meshStandardMaterial color="#FFF0C8" emissive="#F2B863" emissiveIntensity={1.9} />
            </mesh>
          </group>
        );
      case 'wooden-bridge':
        return (
          <UploadedWoodenBridgeModel
            length={3.4}
            width={1.7}
            fallback={
              <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
                <boxGeometry args={[1.65, 0.18, 3.4]} />
                <meshStandardMaterial color="#8A6344" roughness={0.85} />
              </mesh>
            }
          />
        );
      case 'bazaar':
        return (
          <UploadedShopModel
            variant="shop-01"
            lit={isLit}
            isLight={isLight}
            fallback={
              <mesh position={[0, 0.6, 0]} castShadow>
                <boxGeometry args={[1.6, 1.2, 1.2]} />
                <meshStandardMaterial color="#BA7D54" roughness={0.8} />
              </mesh>
            }
          />
        );
      case 'plaza-store':
        return (
          <UploadedShopModel
            variant="shop-02"
            lit={isLit}
            isLight={isLight}
            fallback={
              <mesh position={[0, 0.7, 0]} castShadow>
                <boxGeometry args={[1.8, 1.4, 1.6]} />
                <meshStandardMaterial color="#D9C5A8" roughness={0.78} />
              </mesh>
            }
          />
        );
      case 'playground':
        return (
          <UploadedPlaysetModel
            fallback={
              <mesh position={[0, 0.6, 0]} castShadow>
                <boxGeometry args={[1.6, 1.2, 1.2]} />
                <meshStandardMaterial color="#C8804C" roughness={0.75} />
              </mesh>
            }
          />
        );
      case 'train-steam-loco':
      case 'train-heritage-wagon':
      case 'train-pack-loco':
      case 'train-pack-wagon-1': {
        const variantMap = {
          'train-steam-loco': 'steam-loco',
          'train-heritage-wagon': 'heritage-wagon',
          'train-pack-loco': 'pack-loco',
          'train-pack-wagon-1': 'pack-wagon-1',
        } as const;
        return (
          <UploadedTrainCarModel
            variant={variantMap[el.kind]}
            isLight={isLight}
            fallback={
              <mesh position={[0, 0.32, 0]} castShadow>
                <boxGeometry args={[0.7, 0.6, 2.2]} />
                <meshStandardMaterial color="#465564" roughness={0.6} />
              </mesh>
            }
          />
        );
      }
      case 'shaheed_monument':
        return (
          <UploadedShaheedMinarModel
            isLight={isLight}
            scale={0.72}
            fallback={
              <mesh position={[0, 0.9, 0]} castShadow>
                <boxGeometry args={[2.2, 1.8, 1.8]} />
                <meshStandardMaterial color="#E6E1D6" roughness={0.75} />
              </mesh>
            }
          />
        );
      case 'mosque':
      case 'college': {
        const bp = culturalBlueprints[el.kind];
        return (
          <group scale={0.78}>
            <mesh geometry={bp.walls} castShadow receiveShadow>
              <meshStandardMaterial color={bp.wallColor} roughness={0.78} />
            </mesh>
            <mesh geometry={bp.roof} castShadow>
              <meshStandardMaterial color={bp.roofColor} roughness={0.62} />
            </mesh>
            {bp.accent && (
              <mesh geometry={bp.accent} castShadow>
                <meshStandardMaterial color={bp.accentColor ?? '#4E7D54'} roughness={0.82} />
              </mesh>
            )}
            <mesh geometry={bp.windows}>
              <meshStandardMaterial
                color="#FFE7A6"
                emissive="#D6B574"
                emissiveIntensity={isLit ? 1.5 : 0.2}
              />
            </mesh>
          </group>
        );
      }
      case 'torii':
        return (
          <group>
            <mesh position={[-0.7, 0.68, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.09, 1.36, 10]} />
              <meshStandardMaterial color="#A83C34" roughness={0.6} />
            </mesh>
            <mesh position={[0.7, 0.68, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.09, 1.36, 10]} />
              <meshStandardMaterial color="#A83C34" roughness={0.6} />
            </mesh>
            <mesh position={[0, 1.34, 0]} castShadow>
              <boxGeometry args={[1.95, 0.14, 0.22]} />
              <meshStandardMaterial color="#B8443A" roughness={0.55} />
            </mesh>
            <mesh position={[0, 1.08, 0]}>
              <boxGeometry args={[1.55, 0.08, 0.16]} />
              <meshStandardMaterial color="#252D35" />
            </mesh>
          </group>
        );
      case 'clock-tower':
        return (
          <group>
            <mesh position={[0, 0.85, 0]} castShadow>
              <cylinderGeometry args={[0.24, 0.42, 1.7, 6]} />
              <meshStandardMaterial color="#B9B0A0" />
            </mesh>
            <mesh position={[0, 1.82, 0]}>
              <sphereGeometry args={[0.19, 12, 12]} />
              <meshStandardMaterial color="#D6B574" emissive="#D6B574" emissiveIntensity={1.6} />
            </mesh>
          </group>
        );
      case 'observatory-spire':
        return (
          <group>
            <mesh position={[0, 0.35, 0]} castShadow>
              <cylinderGeometry args={[0.65, 0.8, 0.7, 8]} />
              <meshStandardMaterial color="#7E8D9B" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.92, 0]}>
              <cylinderGeometry args={[0.24, 0.34, 0.55, 8]} />
              <meshStandardMaterial color="#DCD4C6" />
            </mesh>
            <mesh position={[0, 1.38, 0]}>
              <octahedronGeometry args={[0.24, 0]} />
              <meshStandardMaterial color="#C8BBE4" emissive="#A99CC7" emissiveIntensity={1.7} />
            </mesh>
          </group>
        );
      case 'citizen-01':
        return <PlacedCitizenElement variant={0} gender="male" reducedMotion={reducedMotion} />;
      case 'citizen-02':
        return <PlacedCitizenElement variant={1} gender="female" reducedMotion={reducedMotion} />;
      case 'citizen-03':
        return <PlacedCitizenElement variant={2} gender="male" reducedMotion={reducedMotion} />;
      case 'player-bodyguard':
        return <PlacedPlayerElement reducedMotion={reducedMotion} />;
      case 'boy-rider':
        return <PlacedBoyCyclistElement reducedMotion={reducedMotion} />;
      case 'child-boy-hoodie':
        return <UploadedChildModel variant="boy-hoodie" mode="run" reducedMotion={reducedMotion} fallback={null} />;
      case 'child-girl-dress':
        return <UploadedChildModel variant="girl-dress" mode="run" reducedMotion={reducedMotion} fallback={null} />;
      case 'cat':
        return <PlacedCatElement skin="sumpi" reducedMotion={reducedMotion} />;
      case 'cat-realistic':
        return <PlacedCatElement skin="realistic" reducedMotion={reducedMotion} />;
      case 'dog':
        return <PlacedDogElement reducedMotion={reducedMotion} />;
      case 'pigeon':
        return <PlacedPigeonElement reducedMotion={reducedMotion} />;
      case 'cow':
        return <PlacedCowElement reducedMotion={reducedMotion} />;
      case 'goat':
        return <PlacedGoatElement reducedMotion={reducedMotion} />;
      default: {
        if (catalogItem?.modelUrl) {
          return (
            <UploadedGenericAssetModel
              url={catalogItem.modelUrl}
              lit={isLit}
              isLight={isLight}
              fallback={
                <mesh position={[0, 0.5, 0]} castShadow>
                  <boxGeometry args={[1.0, 1.0, 1.0]} />
                  <meshStandardMaterial color="#9BA8B4" roughness={0.78} />
                </mesh>
              }
            />
          );
        }
        return null;
      }
    }
  };

  const ringInner = Math.max(0.55, (catalogItem?.colliderRadius ?? 0.65) + 0.14);
  const ringOuter = ringInner + 0.2;

  return (
    <group
      position={[el.x, 0.29, el.z]}
      rotation={[0, el.rotation, 0]}
      scale={el.scale}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = customizeMode ? 'grab' : 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
      }}
      onPointerDown={(e) => {
        onPointerDownItem(e);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 6) return;
        onSelectOrToggle();
      }}
    >
      {renderVisual()}
      {/* Subtle hit proxy so slender props & small animals are easy to click/drag anywhere */}
      {customizeMode && (
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[ringInner, ringInner, 0.9, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
      {(isSelected || customizeMode) && (
        <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={8}>
          <ringGeometry args={[ringInner, ringOuter, 28]} />
          <meshBasicMaterial
            color={isSelected ? '#F4C86A' : '#85C4D4'}
            transparent
            opacity={isSelected ? 0.92 : 0.42}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
};

export const PlacedElementsAndDragLayer: React.FC<PlacedElementsAndDragLayerProps> = ({
  themeMode,
  reducedMotion,
  worldElements,
  buildings,
  draggableSceneItems = [],
  elementLights,
  lightSwitchMode,
  customizeMode,
  selectedWorldItem,
  onSelectWorldItem,
  onDraggingChange,
  onMoveItem,
  onToggleLight,
  activeDrag,
  onStartExternalDrag,
  onEndExternalDrag,
}) => {
  const culturalBlueprints = useMemo(() => createVariantBuildingBlueprints(), []);
  const isLight = themeMode === 'light';
  const [internalDrag, setInternalDrag] = useState<DragTargetRef | null>(null);
  const dragging = activeDrag !== undefined ? activeDrag : internalDrag;
  const draggingRef = useRef(dragging);
  draggingRef.current = dragging;

  useEffect(() => {
    return () => {
      Object.values(culturalBlueprints).forEach((bp) => {
        bp.walls.dispose();
        bp.roof.dispose();
        bp.windows.dispose();
        bp.accent?.dispose();
      });
    };
  }, [culturalBlueprints]);

  useEffect(() => {
    if (activeDrag !== undefined) return undefined;
    const endDrag = () => {
      if (draggingRef.current) {
        setInternalDrag(null);
        onDraggingChange(false);
        document.body.style.cursor = 'auto';
      }
    };
    window.addEventListener('pointerup', endDrag);
    return () => window.removeEventListener('pointerup', endDrag);
  }, [activeDrag, onDraggingChange]);

  const beginDrag = (target: DragTargetRef) => {
    if (onStartExternalDrag) {
      onStartExternalDrag(target);
      return;
    }
    setInternalDrag(target);
    onSelectWorldItem(target);
    onDraggingChange(true);
    document.body.style.cursor = 'grabbing';
  };

  return (
    <group>
      {/* Placed Persistent City Elements (Trees, Houses, Cars, Stations, Lamps, Animals, Props) */}
      {worldElements.map((el) => {
        const stored = elementLights[el.id];
        const isLit = stored !== undefined ? stored : !isLight;
        const isSelected =
          selectedWorldItem?.kind === 'element' && selectedWorldItem.id === el.id;

        return (
          <WorldElementMesh
            key={el.id}
            el={el}
            isLight={isLight}
            reducedMotion={reducedMotion}
            isLit={isLit}
            isSelected={isSelected}
            customizeMode={customizeMode}
            culturalBlueprints={culturalBlueprints}
            onPointerDownItem={(e) => {
              if (!customizeMode) return;
              e.stopPropagation();
              beginDrag({ kind: 'element', id: el.id });
            }}
            onSelectOrToggle={() => {
              if (lightSwitchMode && !customizeMode) {
                onToggleLight(el.id);
                return;
              }
              if (
                el.kind === 'cat' ||
                el.kind === 'cat-realistic' ||
                el.kind === 'dog' ||
                el.kind === 'pigeon' ||
                el.kind === 'cow' ||
                el.kind === 'goat'
              ) {
                playAnimalSound(el.kind === 'cat-realistic' ? 'cat' : el.kind);
              } else if ((el.kind === 'lantern' || el.kind === 'lamp-moscow') && !customizeMode) {
                onToggleLight(el.id);
              }
              onSelectWorldItem({ kind: 'element', id: el.id });
            }}
          />
        );
      })}

      {/* Draggable Handles for Every City Building / Material when Drag / Edit mode is active */}
      {customizeMode &&
        buildings.map((b) => {
          const isSelected =
            selectedWorldItem?.kind === 'building' && selectedWorldItem.id === b.memoryId;
          return (
            <group key={`drag-bld-${b.id}`} position={[b.posX, 0.34, b.posZ]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={9}>
                <ringGeometry args={[1.05, 1.25, 24]} />
                <meshBasicMaterial
                  color={isSelected ? '#FFFFFF' : '#5ED6E8'}
                  transparent
                  opacity={isSelected ? 0.92 : 0.52}
                  depthWrite={false}
                />
              </mesh>
              <mesh
                position={[0, 0.65, 0]}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'grab';
                }}
                onPointerOut={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'auto';
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  beginDrag({ kind: 'building', id: b.memoryId });
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectWorldItem({ kind: 'building', id: b.memoryId, label: b.title });
                }}
              >
                <cylinderGeometry args={[1.22, 1.22, 1.9, 12]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </group>
          );
        })}

      {/* Draggable Handles for Every Showcase Landmark, Tree, Lamp, Garden Table, Station, Boat & Car */}
      {customizeMode &&
        draggableSceneItems.map((item) => {
          const isSelected =
            selectedWorldItem?.kind === 'scene' && selectedWorldItem.id === item.id;
          return (
            <group key={`drag-scene-${item.id}`} position={[item.x, item.y + 0.04, item.z]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={9}>
                <ringGeometry args={[item.radius, item.radius + 0.16, 20]} />
                <meshBasicMaterial
                  color={isSelected ? '#F4C86A' : '#5ED6E8'}
                  transparent
                  opacity={isSelected ? 0.94 : 0.42}
                  depthWrite={false}
                />
              </mesh>
              <mesh
                position={[0, item.height * 0.45, 0]}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'grab';
                }}
                onPointerOut={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'auto';
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  beginDrag({
                    kind: 'scene',
                    id: item.id,
                    label: item.label,
                    x: item.x,
                    z: item.z,
                  });
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectWorldItem({
                    kind: 'scene',
                    id: item.id,
                    label: item.label,
                    x: item.x,
                    z: item.z,
                  });
                }}
              >
                <cylinderGeometry args={[item.radius, item.radius, item.height, 10]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </group>
          );
        })}

      {/* Full-plane pointer capture overlay active while dragging an item in 3D */}
      {dragging && (
        <mesh
          position={[0, 0.3, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerMove={(e) => {
            e.stopPropagation();
            onMoveItem(dragging.kind, dragging.id, e.point.x, e.point.z);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            if (onEndExternalDrag) {
              onEndExternalDrag();
            } else {
              setInternalDrag(null);
              onDraggingChange(false);
              document.body.style.cursor = 'auto';
            }
          }}
        >
          <planeGeometry args={[280, 280]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
