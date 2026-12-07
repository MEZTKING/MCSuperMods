// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The client batch in the Mob Studio and the mob preview (ADR 0142 D6 to D8; B1011): **Held
 * items** with the hand bones from the model, **Particles** with the emitter editor and its
 * preview within the cap, a variant's own model, animations and size, and the preview's
 * **Aiming** pose from the target's `client.heldItems.aimPose`.
 */
import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { EntityPreviewOptions } from '../../../../src/renderer/src/preview/geo/EntityPreviewOptions';
import { withOverrides } from '../../../../src/renderer/src/preview/geo/GeoCanvas';
import {
  aimPoseOverrides,
  entityPreviewChoices,
  resolveGeoScene,
} from '../../../../src/renderer/src/preview/geo/subject';
import {
  EmitterPreview,
  emitterWords,
} from '../../../../src/renderer/src/studios/entities/emitter-model';
import {
  HeldItemsSection,
  heldWords,
} from '../../../../src/renderer/src/studios/entities/HeldItemsSection';
import type { MobSectionProps } from '../../../../src/renderer/src/studios/entities/mob-kinds';
import { ParticlesSection } from '../../../../src/renderer/src/studios/entities/ParticlesSection';
import { VariantsSection } from '../../../../src/renderer/src/studios/entities/VariantsSection';
import { element } from '../../fixtures';
import { expectPlain } from '../../plain-sweep';

afterEach(cleanup);

const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;
const aimPose = target.client?.heldItems.aimPose;

const GEO = {
  format_version: '1.12.0',
  'minecraft:geometry': [
    {
      description: { identifier: 'geometry.archer' },
      bones: [
        { name: 'body', pivot: [0, 12, 0] },
        { name: 'right_arm', parent: 'body', pivot: [-5, 22, 0], rotation: [10, 0, 0] },
        { name: 'left_arm', parent: 'body', pivot: [5, 22, 0] },
        { name: 'head', parent: 'body', pivot: [0, 24, 0] },
      ],
    },
  ],
};

function project(elements: Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: [target.id],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements, assets: [] }],
  };
}

const PROJECT = project([
  element('demo:entity/archer' as ResourceLocation, 'msm:geo_model', GEO),
  element('demo:entity/archer_big' as ResourceLocation, 'msm:geo_model', GEO),
]);

const MOB = {
  format: 1,
  components: {
    'msm:animated_model': { model: 'demo:entity/archer', texture: 'demo:entity/archer', scale: 2 },
  },
};

/** Renders a Mob Studio section over mob data it edits. */
function mobSection(start: Json, Section: (props: MobSectionProps) => React.ReactNode): () => Json {
  let current = start;
  function Host() {
    const [data, setData] = useState<Json>(start);
    current = data;
    const props: MobSectionProps = {
      project: PROJECT,
      elementId: 'demo:archer',
      data,
      set: (path, value) =>
        setData((before) => {
          const next = structuredClone(before) as Json;
          let node = next as Record<string, Json>;
          for (const key of path.slice(0, -1)) {
            if (typeof node[key] !== 'object' || node[key] === null) node[key] = {};
            node = node[key] as Record<string, Json>;
          }
          const last = String(path.at(-1));
          if (value === undefined) delete node[last];
          else node[last] = value;
          return next;
        }),
      replace: (next) => setData(next),
      events: [],
      problems: [],
      suggest: () => [],
      remembered: () => undefined,
      remember: () => undefined,
    } as MobSectionProps;
    return <>{Section(props)}</>;
  }
  render(<Host />);
  return () => current;
}

const components = (data: Json) => (data as { components: Record<string, Json> }).components;
const commit = (testId: string, value: string) => {
  const input = screen.getByTestId(testId) as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

describe('Held items', () => {
  it('picks the hands from the model’s bones and fills both hands', () => {
    const read = mobSection(MOB, (props) => <HeldItemsSection {...props} />);
    const right = screen.getByTestId('mob-hand-right') as HTMLSelectElement;
    expect([...right.options].map((option) => option.value)).toContain('right_arm');
    fireEvent.change(right, { target: { value: 'right_arm' } });
    commit('mob-held-main', 'minecraft:bow');
    expect(components(read())['msm:animated_model']).toMatchObject({
      hands: { right: 'right_arm' },
    });
    expect(components(read())['msm:held_items']).toEqual({ main_hand: { id: 'minecraft:bow' } });
    expect(heldWords(read())).toBe(
      'It holds minecraft:bow in the main hand at the bone right_arm. Each drops 8.5% of the time when it dies.',
    );
  });
});

describe('Particles', () => {
  it('turns on an emitter, picks its bone and previews it within the cap', () => {
    const read = mobSection(MOB, (props) => <ParticlesSection {...props} maxPerTick={250} />);
    fireEvent.click(screen.getByTestId('mob-particles-enabled'));
    fireEvent.change(screen.getByTestId('mob-particles-bone'), { target: { value: 'head' } });
    fireEvent.change(screen.getByTestId('mob-particles-emitter-0-when'), {
      target: { value: 'moving' },
    });
    expect(components(read())['msm:particles']).toEqual({
      emitters: [{ particle: 'minecraft:flame', rate: 0.2, when: 'moving' }],
      bone: 'head',
    });
    expect(screen.getByTestId('mob-particles-preview-words').textContent).toBe(
      'About 4 particles a second.',
    );
    expectPlain(screen.getByTestId('mob-particles-preview'));
  });

  it('spawns in the preview as the simulation runs them, and says the cap when it bites', () => {
    const preview = new EmitterPreview(250);
    preview.setEmitters([{ particle: 'minecraft:flame', rate: 20 }]);
    let last = preview.tick({ x: 0, y: 0, z: 0 }, 20);
    expect(last.spawned).toBe(250);
    expect(last.dropped).toBe(150);
    preview.reset();
    preview.setEmitters([{ particle: 'minecraft:flame', rate: 0.5 }]);
    let spawned = 0;
    for (let tick = 0; tick < 40; tick += 1) {
      last = preview.tick({ x: 0, y: 0, z: 0 });
      spawned += last.spawned;
    }
    expect(spawned).toBe(20);
    expect(emitterWords(10, 150, 250)).toContain('at most 250 a tick');
  });
});

describe('variants', () => {
  it('sets a variant’s own model, animations and size', () => {
    const read = mobSection(
      {
        ...MOB,
        components: {
          ...MOB.components,
          'msm:variants': { variants: [{ id: 'big', texture: 'demo:entity/archer' }] },
        },
      },
      (props) => <VariantsSection {...props} />,
    );
    fireEvent.change(screen.getByTestId('entity-variant-0-geometry'), {
      target: { value: 'demo:entity/archer_big' },
    });
    commit('entity-variant-0-scale', '3');
    expect(components(read())['msm:variants']).toEqual({
      variants: [
        { id: 'big', texture: 'demo:entity/archer', geometry: 'demo:entity/archer_big', scale: 3 },
      ],
    });
  });

  it('draws a variant with its own model and size in the preview', () => {
    const data = {
      ...MOB,
      components: {
        ...MOB.components,
        'msm:variants': {
          variants: [
            { id: 'big', texture: 'demo:entity/big', geometry: 'demo:entity/archer_big', scale: 9 },
          ],
        },
      },
    };
    const scene = resolveGeoScene(
      PROJECT,
      { previewKind: 'entity', id: 'demo:archer', data },
      { variant: 'big' },
    );
    expect(scene).toMatchObject({
      ok: true,
      modelId: 'demo:entity/archer_big',
      textureId: 'demo:entity/big',
      scale: 8,
    });
  });
});

describe('Aiming', () => {
  const data = {
    ...MOB,
    components: {
      ...MOB.components,
      'msm:animated_model': {
        ...MOB.components['msm:animated_model'],
        hands: { right: 'right_arm', left: 'left_arm' },
      },
      'msm:held_items': { main_hand: { id: 'minecraft:bow' } },
    },
  };

  it('offers Aiming for a mob with hands and turns the arms to the target’s pose', () => {
    expect(aimPose).toBeDefined();
    if (aimPose === undefined) return;
    expect(entityPreviewChoices(data).aims).toBe(true);
    expect(entityPreviewChoices(MOB).aims).toBeUndefined();
    const scene = resolveGeoScene(
      PROJECT,
      { previewKind: 'entity', id: 'demo:archer', data },
      { aiming: true },
    );
    if (!scene.ok) throw new Error(scene.message);
    const overrides = aimPoseOverrides(GEO, { right: 'right_arm', left: 'left_arm' }, aimPose);
    expect(scene.poseOverrides).toEqual(overrides);
    // The right arm: the pose's x (radians) read as a GeckoLib bone, less its rest of 10 degrees.
    expect(overrides.right_arm?.[0]).toBeCloseTo((-aimPose.right.x * 180) / Math.PI - 10);
    expect(scene.notices).toContain('Holds minecraft:bow in the main hand (bone right_arm).');
    const pose = withOverrides(new Map(), scene.poseOverrides);
    expect(pose.get('left_arm')?.rotation[1]).toBeCloseTo((-aimPose.left.y * 180) / Math.PI);
    const still = resolveGeoScene(PROJECT, { previewKind: 'entity', id: 'demo:archer', data }, {});
    expect(still.ok && still.poseOverrides).toBeFalsy();
  });

  it('shows the Aiming toggle in the preview options', () => {
    let value = {};
    render(
      <EntityPreviewOptions
        choices={entityPreviewChoices(data)}
        value={value}
        onChange={(next) => {
          value = next;
        }}
      />,
    );
    fireEvent.click(screen.getByTestId('preview-entity-aiming'));
    expect(value).toEqual({ aiming: true });
  });
});
