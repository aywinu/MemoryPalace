import { memo, type RefObject } from 'react';
import type { AssetId } from '@memory-palace/shared';
import { getAsset } from '../registry/asset-registry';
import { ASSET_PARTS, sharedPartMaterial } from './asset-parts';
import { Model, ModelFallback, type ModelMotion } from '../models/Model';

interface AssetMeshProps {
  assetId: AssetId;
  color?: string | undefined;
  highlighted?: boolean;
  highlightColor?: string | undefined;
  motion?: RefObject<ModelMotion>;
  low?: boolean;
}

export const ProceduralAssetMesh = memo(function ProceduralAssetMesh({ assetId, color, highlighted = false, highlightColor }: AssetMeshProps) {
  const base = color ?? getAsset(assetId).defaultColor;
  return (
    <group>
      {ASSET_PARTS[assetId].map((part, index) => (
        <mesh
          key={index}
          geometry={part.geometry}
          material={sharedPartMaterial(part, base, highlighted && (!part.color || part.highlight) ? (highlightColor ?? '#ffe066') : undefined)}
          matrix={part.matrix}
          matrixAutoUpdate={false}
          castShadow={part.shadow ?? false}
          receiveShadow={assetId === 'platform'}
        />
      ))}
    </group>
  );
});

export const AssetMesh = memo(function AssetMesh(props: AssetMeshProps) {
  const asset = getAsset(props.assetId);
  const model = asset.model;
  const fallback = <ProceduralAssetMesh {...props} />;
  if (asset.source !== 'glb' || !model) return fallback;
  return <ModelFallback fallback={fallback}>
    <Model model={model} height={asset.height} maxFootprint={props.assetId === 'tree' ? 1.9 : undefined} shadows={!props.low} tint={props.color} glow={props.highlighted ? props.highlightColor ?? '#ffe066' : undefined} motion={props.motion} />
  </ModelFallback>;
});
