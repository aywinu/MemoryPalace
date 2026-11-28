import { CozyStudy } from './CozyStudy';
import { RelationLayer } from '../relations/RelationLayer';
import { TextSprite } from '../labels/TextSprite';
import { CreativeSceneLayer } from './CreativeSceneLayer';
import { isCreativeObject } from './creative-object';
import { ObjectBoundary } from './ObjectBoundary';
import { objectBounds } from '../primitives/placement';
import { partWorldPosition } from '../commands/creative-reducer';
import { useMemo } from 'react';

import type { SceneLabel, SceneObject, SceneSnapshot } from '@memory-palace/shared';
import { CountingGroup } from './CountingGroup';
import { countingBatches } from './counting-groups';
import type { PalaceTheme } from '../palaces/themes';
import { PalaceGuide } from '../characters/PalaceGuide';
import type { GuideState } from '../characters/guide-behavior';
import { StudyDetails } from './StudyDetails';

/**
 * A learning room is its own small scene (not the inside of the exterior
 * mesh): a cozy "dollhouse" corner — floor, two walls, window, rug, props —
 * plus whatever the scene snapshot contains.
 */




function labelPosition(label: SceneLabel, objects: SceneObject[]): [number, number, number] {
  if (label.targetId) {
    const [modelId, partId] = label.targetId.split('/');
    const model = objects.find(o => o.id === modelId), part = model?.model?.parts.find(p => p.id === partId);
    if (model && part) { const p = partWorldPosition(model, part); return [p.x, p.y + 0.3, p.z]; }
    const targets = objects.filter((object) => object.id === label.targetId || object.groupId === label.targetId);
    if (targets.length) {
      const top = Math.max(...targets.map((object) => objectBounds(object).max.y));
      const x = targets.reduce((sum, object) => sum + object.position.x, 0) / targets.length;
      const z = targets.reduce((sum, object) => sum + object.position.z, 0) / targets.length;
      return [x, top + 0.7, z];
    }
  }
  const p = label.position ?? { x: 0, y: 2, z: 0 };
  return [p.x, p.y, p.z];
}

export function LearningRoom({ scene, theme, title, guideState = 'idle', quality = 'high', night = false }: { scene: SceneSnapshot; theme: PalaceTheme; title: string; guideState?: GuideState; quality?: 'high' | 'low'; night?: boolean }) {
  const batches = useMemo(() => countingBatches(scene.objects.filter(o => !isCreativeObject(o))), [scene.objects]);
  const labels = useMemo(() => scene.labels.map((label) => ({ label, position: labelPosition(label, scene.objects) })), [scene.labels, scene.objects]);
  return (
    <group>
      <CozyStudy night={night} theme={theme} low={quality === 'low'} />
      <StudyDetails theme={theme} low={quality === 'low'} />
      <PalaceGuide scene={scene} state={guideState} low={quality === 'low'} />
      <TextSprite text={title} variant="sign" billboard={false} overlay={false} position={[0, 2.95, -4.72]} height={0.42} />
      <CreativeSceneLayer scene={scene} low={quality === 'low'} />
      {batches.map((batch) => (
        <ObjectBoundary key={batch.key} name={batch.key}><CountingGroup objects={batch.objects} instanced={batch.instanced && !scene.links?.some(l=>[l.from,l.to].some(e=>'targetId' in e && batch.objects.some(o=>o.id===e.targetId)))} gravity={scene.environment.gravity} low={quality === 'low'} /></ObjectBoundary>
      ))}
      <RelationLayer scene={scene} low={quality === 'low'} />
      {labels.map(({ label, position }) => (
        <TextSprite key={label.id} text={label.text} variant="title" position={position} height={0.42} />
      ))}
    </group>
  );
}
