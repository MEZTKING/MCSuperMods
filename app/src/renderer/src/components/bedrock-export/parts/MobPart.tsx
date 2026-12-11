/**
 * A mob, a geo model or an animation set on Bedrock (ADR 0155 D12; B1313): the geometry in the
 * existing animated model view, a mob playing the walk or idle animation its Bedrock client
 * entity names. The geometry and animations are MSM's own Bedrock files, which the add-on
 * writes as they are.
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import {
  animationNames,
  type GeoPreviewKind,
  type GeoScene,
  resolveGeoScene,
} from '../../../preview/geo/subject';
import { definition, ON_BEDROCK_WORDS, playedAnimations } from '../on-bedrock-model';
import { CannotShow, GeoView, type PartProps } from './shared';

const PREVIEW_KINDS: Readonly<Record<string, GeoPreviewKind>> = {
  'msm:entity': 'entity',
  'msm:geo_model': 'geo_model',
  'msm:animation': 'animation',
};

/** The geometry of a mob, a geo model or an animation set, as Bedrock gets it. */
export default function MobPart(props: PartProps) {
  const { project, element, answer } = props;
  const previewKind = PREVIEW_KINDS[element.kind] ?? 'geo_model';
  const { scene, played } = useMemo(() => {
    const resolved = resolveGeoScene(project, {
      previewKind,
      id: element.id,
      data: element.data,
    });
    if (!resolved.ok || previewKind !== 'entity') return { scene: resolved, played: [] };
    const names = playedAnimations(
      definition(answer.files, 'minecraft:client_entity'),
      animationNames(resolved.animations),
    );
    const scene: GeoScene = {
      ...resolved,
      initialAnimation: names[0] ?? resolved.initialAnimation,
    };
    return { scene, played: names };
  }, [project, element, previewKind, answer]);
  return (
    <div className="flex flex-col gap-3" data-testid="on-bedrock-mob">
      <GeoView
        scene={scene}
        subjectId={element.id}
        folders={props.folders}
        readProjectAsset={props.readProjectAsset}
        webgl={props.webgl}
      />
      {played.length > 0 && (
        <p className="text-sm" data-testid="on-bedrock-plays">
          {ON_BEDROCK_WORDS.plays(played.join(' and '))}
        </p>
      )}
      {previewKind === 'entity' && <CannotShow />}
    </div>
  );
}
