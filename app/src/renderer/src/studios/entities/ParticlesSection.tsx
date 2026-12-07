/**
 * The Mob Studio's **Particles** (ADR 0142 D8; B1011): `msm:particles` on or off, one to four
 * emitters (particle, rate, offset, spread, motion and when), the bone they follow, and the live
 * preview within the target's `client.emitters.maxPerTick`. Try it spawns the same particles.
 *
 * @packageDocumentation
 */

import { SelectField } from '../structures/pickers';
import { Section } from '../worldgen/parts';
import { EmitterList, EmitterPreviewCanvas } from './EmitterEditor';
import { newEmitter } from './emitter-model';
import { mobBoneNames } from './HeldItemsSection';
import { componentTools, FieldProblems } from './MobKindSection';
import type { MobSectionProps } from './mob-kinds';

const PARTICLES = 'msm:particles';
/** At most four emitters on a mob (ADR 0142 D8). */
export const MAX_MOB_EMITTERS = 4;

/** Props of {@link ParticlesSection}. */
export interface ParticlesSectionProps extends MobSectionProps {
  /** The target's `client.emitters.maxPerTick`. */
  maxPerTick?: number | undefined;
}

/** The "Particles" section. */
export function ParticlesSection(props: ParticlesSectionProps) {
  const tools = componentTools(props, PARTICLES);
  const { value } = tools;
  const bones = mobBoneNames(props.project, props.data);
  return (
    <Section title="Particles" testId="mob-particles">
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          data-testid="mob-particles-enabled"
          checked={tools.on}
          onChange={(event) =>
            tools.toggle(event.target.checked, () => ({ emitters: [newEmitter()] }))
          }
        />
        Gives off particles
      </label>
      {tools.on ? (
        <>
          <EmitterPreviewCanvas
            project={props.project}
            emitters={value.emitters}
            maxPerTick={props.maxPerTick}
            testId="mob-particles-preview"
          />
          <EmitterList
            list={value.emitters}
            max={MAX_MOB_EMITTERS}
            when
            suggest={props.suggest}
            testId="mob-particles-emitter"
            onChange={(next, typing) => tools.setField('emitters', next, typing === true)}
          />
          <SelectField
            label="Follows the bone"
            value={typeof value.bone === 'string' ? value.bone : undefined}
            choices={bones}
            emptyLabel="(the mob's feet)"
            testId="mob-particles-bone"
            onChange={(bone) => tools.setField('bone', bone)}
          />
          <p className="text-muted text-xs">
            Offsets start at the bone, or at the mob's feet. Particles need the Fabric mod jar.
          </p>
        </>
      ) : (
        <p className="text-muted text-xs">It gives off no particles of its own.</p>
      )}
      <FieldProblems problems={props.problems} component={PARTICLES} keys={['emitters', 'bone']} />
    </Section>
  );
}

export default ParticlesSection;
