import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CityHtml as Html } from '@/components/city/CityHtml';
import {
  type CustomPlot,
  type PlacedWorldElement,
  type PlotBridgeSpec,
} from '@/config/expansionPlots';
import { acquireSharedCityTextureSet } from '@/components/city/cityTextures';
import { usePbrMaterial } from '@/components/city/pbrMaterials';
import {
  TexturedBridgeMesh,
  TexturedPlotIslandMesh,
} from '@/components/city/TexturedPlotAndBridge';
import {
  PlacedElementsAndDragLayer,
  type DragTargetRef,
} from '@/components/city/PlacedElementsAndDragLayer';
import type { CityBuilding } from '@/lib/api/types';

interface PersonalWorldLayerProps {
  themeMode: 'dark' | 'light';
  reducedMotion: boolean;
  starterPlot: CustomPlot;
  customPlots: CustomPlot[];
  customBridges: PlotBridgeSpec[];
  worldElements: PlacedWorldElement[];
  buildings: CityBuilding[];
  elementLights: Record<string, boolean>;
  lightSwitchMode: boolean;
  customizeMode: boolean;
  selectedWorldItem: DragTargetRef | null;
  onSelectWorldItem: (item: DragTargetRef | null) => void;
  onDraggingChange: (dragging: boolean) => void;
  onMoveItem: (kind: DragTargetRef['kind'], id: string, x: number, z: number) => void;
  onToggleLight: (elementId: string) => void;
  onFlyToPlot: (plotId: string) => void;
}

export const PersonalWorldLayer: React.FC<PersonalWorldLayerProps> = ({
  themeMode,
  reducedMotion,
  starterPlot,
  customPlots,
  customBridges,
  worldElements,
  buildings,
  elementLights,
  lightSwitchMode,
  customizeMode,
  selectedWorldItem,
  onSelectWorldItem,
  onDraggingChange,
  onMoveItem,
  onToggleLight,
  onFlyToPlot,
}) => {
  const texLease = useMemo(() => acquireSharedCityTextureSet(), []);
  const textures = texLease.textures;
  const isLight = themeMode === 'light';
  const pbrMasonryMat = usePbrMaterial('tex-brick', {
    color: isLight ? '#7E8D9B' : '#5B6975',
    roughness: 0.88,
    repeat: [6, 1],
    macroNoise: true,
    macroStrength: 0.08,
  });
  const pbrCobbleMat = usePbrMaterial('tex-cobblestone', {
    color: isLight ? '#CED7DF' : '#8A99A6',
    roughness: 0.84,
    metalness: 0.04,
    worldSpaceUv: true,
    worldUvScale: 0.34,
    macroNoise: true,
    macroStrength: 0.09,
  });
  const pbrGrassMat = usePbrMaterial('tex-grass', {
    color: isLight ? '#C9DFBE' : '#8BA886',
    roughness: 0.96,
    skipRoughnessMap: true,
    normalScale: 0.28,
    envMapIntensity: 0.22,
    worldSpaceUv: true,
    worldUvScale: 0.42,
    macroNoise: true,
    macroStrength: 0.08,
  });
  const pbrWoodBridgeMat = usePbrMaterial('tex-wood', {
    color: isLight ? '#9E7554' : '#6F523C',
    roughness: 0.84,
    repeat: [2, 2],
  });

  const plotMaterials = useMemo(
    () => ({
      masonryMat: pbrMasonryMat,
      cobbleMat: pbrCobbleMat,
      grassMat: pbrGrassMat,
      woodBridgeMat: pbrWoodBridgeMat,
      masonryFallbackMap: textures?.masonryMap ?? null,
      cobbleFallbackMap: textures?.cobbleMap ?? null,
    }),
    [pbrMasonryMat, pbrCobbleMat, pbrGrassMat, pbrWoodBridgeMat, textures]
  );

  const [dragging, setDragging] = useState<DragTargetRef | null>(null);
  const draggingRef = useRef(dragging);
  draggingRef.current = dragging;

  useEffect(() => {
    return () => {
      texLease.release();
    };
  }, [texLease]);

  const startDrag = (kind: DragTargetRef['kind'], id: string, label?: string) => {
    setDragging({ kind, id, label });
    onSelectWorldItem({ kind, id, label });
    onDraggingChange(true);
    document.body.style.cursor = 'grabbing';
  };

  const isBlankStarterOnly =
    customPlots.length === 0 &&
    customBridges.length === 0 &&
    worldElements.length === 0 &&
    buildings.length === 0;

  return (
    <group>
      {/* Pure blank starting single plot with full city textures */}
      <TexturedPlotIslandMesh
        plot={starterPlot}
        isLight={isLight}
        isStarter
        isSelected={selectedWorldItem?.kind === 'plot' && selectedWorldItem.id === starterPlot.id}
        customizeMode={customizeMode}
        showDefaultGreenery={false}
        materials={plotMaterials}
        onPointerDownPlot={(e) => {
          if (!customizeMode) return;
          e.stopPropagation();
          startDrag('plot', starterPlot.id, starterPlot.name);
        }}
        onClickPlot={() => {
          if (customizeMode) {
            onSelectWorldItem({ kind: 'plot', id: starterPlot.id, label: starterPlot.name });
          } else {
            onFlyToPlot(starterPlot.id);
          }
        }}
      />

      {isBlankStarterOnly && !customizeMode && (
        <Html position={[starterPlot.centerX, 1.15, starterPlot.centerZ]} center style={{ pointerEvents: 'none' }}>
          <div className="diary-card rounded-full px-3.5 py-1 whitespace-nowrap">
            <span className="font-serif-editorial text-xs italic text-cream/85">
              Empty plot — add memories, elements, or new mindmap plots
            </span>
          </div>
        </Html>
      )}

      {/* User-Created Mindmap Plots with Full City Textures, Lawns, Trees & Lamps */}
      {customPlots.map((cp) => (
        <TexturedPlotIslandMesh
          key={cp.id}
          plot={cp}
          isLight={isLight}
          isSelected={selectedWorldItem?.kind === 'plot' && selectedWorldItem.id === cp.id}
          customizeMode={customizeMode}
          showDefaultGreenery
          greeneryDensity="full"
          elementLights={elementLights}
          materials={plotMaterials}
          onPointerDownPlot={(e) => {
            if (!customizeMode) return;
            e.stopPropagation();
            startDrag('plot', cp.id, cp.name);
          }}
          onClickPlot={() => {
            if (customizeMode) {
              onSelectWorldItem({ kind: 'plot', id: cp.id, label: cp.name });
            } else {
              onFlyToPlot(cp.id);
            }
          }}
        />
      ))}

      {/* User-Connected Bridges using Full Edited Textures & Bridgehead Lamps */}
      {customBridges.map((b) => (
        <TexturedBridgeMesh
          key={b.id}
          bridge={b}
          isLight={isLight}
          materials={plotMaterials}
          includeLamps
        />
      ))}

      <PlacedElementsAndDragLayer
        themeMode={themeMode}
        reducedMotion={reducedMotion}
        worldElements={worldElements}
        buildings={buildings}
        elementLights={elementLights}
        lightSwitchMode={lightSwitchMode}
        customizeMode={customizeMode}
        selectedWorldItem={selectedWorldItem}
        onSelectWorldItem={onSelectWorldItem}
        onDraggingChange={onDraggingChange}
        onMoveItem={onMoveItem}
        onToggleLight={onToggleLight}
        activeDrag={dragging}
        onStartExternalDrag={(target) => startDrag(target.kind, target.id, target.label)}
        onEndExternalDrag={() => {
          setDragging(null);
          onDraggingChange(false);
          document.body.style.cursor = 'auto';
        }}
      />
    </group>
  );
};
