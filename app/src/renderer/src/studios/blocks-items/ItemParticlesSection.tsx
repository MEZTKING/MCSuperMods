/**
 * The Item Studio's particles (ADR 0142 D8; B1011): **Particles in the hand** (`msm:held_particles`,
 * one or two emitters at the hand of whoever holds the item, in the hand it must be in) and, for
 * a throwable, **Trail** (`msm:throwable.trail`, one emitter following the thrown item). Both
 * with the live preview of the shared emitter editor, within the target's
 * `client.emitters.maxPerTick`; Try it spawns the same particles.
 *
 * @packageDocumentation
 */

import type { Json, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { HELD_PARTICLES_COMPONENT } from '@msm/plugin-blocks-items';
import type { FormProblem } from '../../forms';
import { EmitterList, EmitterPreviewCanvas } from '../entities/EmitterEditor';
import { newEmitter } from '../entities/emitter-model';
import { ChoiceField } from '../entities/MobKindSection';
import { Section } from '../worldgen/parts';
import { asObject, pointerOf } from './blocks-items-model';
import { CheckField, ProblemsAt } from './parts';

/** At most two emitters in the hand (ADR 0142 D8). */
export const MAX_HELD_EMITTERS = 2;

const HAND_LABELS: Readonly<Record<string, string>> = Object.freeze({
  either: 'Either hand',
  main: 'The main hand',
  off: 'The off hand',
});

const HELD_PATH = ['components', HELD_PARTICLES_COMPONENT] as const;
const TRAIL_PATH = ['components', 'msm:throwable', 'trail'] as const;

/** Props of {@link ItemParticlesSection}. */
export interface ItemParticlesSectionProps {
  project: Project;
  data: Json;
  target?: Target | undefined;
  problems: readonly FormProblem[];
  suggest(registry: string, prefix: string): string[];
  set(path: readonly (string | number)[], value: Json | undefined, coalesce?: string): void;
}

/** The two sections; the trail only for a throwable item. */
export function ItemParticlesSection(props: ItemParticlesSectionProps) {
  const { project, data, problems, suggest, set } = props;
  const components = asObject(asObject(data).components);
  const held = components[HELD_PARTICLES_COMPONENT];
  const heldOn = held !== undefined;
  const fields = asObject(held);
  const throwable = components['msm:throwable'];
  const trail = asObject(throwable).trail;
  const maxPerTick = props.target?.client?.emitters.maxPerTick;
  const at = (path: readonly (string | number)[]) => (
    <ProblemsAt problems={problems} pointer={pointerOf(path)} />
  );
  return (
    <>
      <Section title="Particles in the hand" testId="item-held-particles">
        <CheckField
          label="Gives off particles while held"
          checked={heldOn}
          testId="item-held-particles-on"
          onChange={(checked) => set(HELD_PATH, checked ? { emitters: [newEmitter()] } : undefined)}
        />
        {heldOn && (
          <>
            <EmitterPreviewCanvas
              project={project}
              emitters={fields.emitters}
              maxPerTick={maxPerTick}
              testId="item-held-particles-preview"
            />
            <EmitterList
              list={fields.emitters}
              max={MAX_HELD_EMITTERS}
              when={false}
              suggest={suggest}
              testId="item-held-particles-emitter"
              onChange={(next) => set([...HELD_PATH, 'emitters'], next)}
            />
            <ChoiceField
              label="Held in"
              value={
                typeof fields.hand === 'string' && fields.hand !== 'either'
                  ? fields.hand
                  : undefined
              }
              choices={['main', 'off']}
              labels={HAND_LABELS}
              emptyLabel="Either hand"
              testId="item-held-particles-hand"
              onChange={(value) => set([...HELD_PATH, 'hand'], value)}
            />
            <p className="text-muted text-xs">
              Drawn at the hand of a player, in first and third person, and of a mob with hand
              bones. They need the Fabric mod jar.
            </p>
          </>
        )}
        {at(HELD_PATH)}
        {at([...HELD_PATH, 'emitters'])}
        {at([...HELD_PATH, 'hand'])}
      </Section>
      {throwable !== undefined && (
        <Section title="Trail" testId="item-trail">
          <CheckField
            label="Leaves a trail when thrown"
            checked={trail !== undefined}
            testId="item-trail-on"
            onChange={(checked) => set(TRAIL_PATH, checked ? newEmitter() : undefined)}
          />
          {trail !== undefined && (
            <>
              <EmitterPreviewCanvas
                project={project}
                emitters={[trail]}
                maxPerTick={maxPerTick}
                thrown
                testId="item-trail-preview"
              />
              <EmitterList
                list={[trail]}
                max={1}
                when={false}
                suggest={suggest}
                testId="item-trail-emitter"
                onChange={(next) => set(TRAIL_PATH, next[0])}
              />
            </>
          )}
          {at(TRAIL_PATH)}
        </Section>
      )}
    </>
  );
}

export default ItemParticlesSection;
