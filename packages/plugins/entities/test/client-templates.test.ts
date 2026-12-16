/**
 * The templates of the client batch (ADR 0142 D6, D7; B1012; `templates/client`): on every
 * built-in target each one validates against the entity schema, reports no problem from any of
 * the plugin's validators once the files it names exist (the models, animation set and pictures
 * derived from its id, with the biped's arm bones), and lowers to schema-valid files compared
 * with `fixtures/<target id>/expected/templates/<id>.json` (`UPDATE_GOLDENS=1` rewrites them).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  Element,
  ElementTemplate,
  Json,
  ResourceLocation,
  TargetFacts,
  TemplateContext,
} from '@msm/plugin-api';
import { createRegistryIndex } from '@msm/schemas';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, {
  BIPED_HANDS,
  CLIENT_MOB_TEMPLATE_CATEGORY,
  clientMobTemplates,
  entityKind,
} from '../src/index';
import { lowerOn } from './on-target';
import { blockingProblems, element, indexesFor, PROJECT_IDS, sortedJson } from './support';

const UPDATE = process.env.UPDATE_GOLDENS === '1';

const IDS = ['msm_entity_bow_archer', 'msm_entity_model_variants'];

function contextFor(template: ElementTemplate, target: TargetFacts): TemplateContext {
  const {
    javaProject: _javaProject,
    loadJavaProject: _loadJavaProject,
    migrateFrom: _migrateFrom,
    ...facts
  } = target as TargetFacts & {
    javaProject?: unknown;
    loadJavaProject?: unknown;
    migrateFrom?: unknown;
  };
  const path = template.defaultName ?? 'sample';
  return {
    id: `demo:${path}`,
    namespace: 'demo',
    path,
    projectNamespace: 'demo',
    namespaces: ['demo'],
    kindDefault: structuredClone(entityKind.defaultData),
    target: facts,
  };
}

/** A biped geo model with the hand bones, as the user adds it. */
function geoModel(id: ResourceLocation): Element {
  return element('msm:geo_model', id, {
    format_version: '1.12.0',
    'minecraft:geometry': [
      {
        description: { identifier: 'geometry.x', texture_width: 64, texture_height: 64 },
        bones: [{ name: 'body' }, { name: BIPED_HANDS.right }, { name: BIPED_HANDS.left }],
      },
    ],
  });
}

/** The models and animation set a template names, as the user adds them. */
function companions(context: TemplateContext): Element[] {
  const own = `${context.namespace}:entity/${context.path}` as ResourceLocation;
  const animations = Object.fromEntries(
    ['idle', 'walk', 'shoot'].map((name) => [name, { loop: true, bones: {} }]),
  );
  return [
    geoModel(own),
    geoModel(`${own}_small` as ResourceLocation),
    geoModel(`${own}_big` as ResourceLocation),
    element('msm:animation', `${own}_animations` as ResourceLocation, {
      format_version: '1.8.0',
      animations,
    }),
  ];
}

describe('client batch mob templates', () => {
  it('has the ids in picker order, contributed last', () => {
    expect(clientMobTemplates.map((template) => template.id)).toEqual(IDS);
    expect(plugin.contributes.elementTemplates?.slice(-IDS.length).map((t) => t.id)).toEqual(IDS);
    for (const template of clientMobTemplates) {
      expect(template.category, template.id).toBe(CLIENT_MOB_TEMPLATE_CATEGORY);
      expect(template.description, template.id).toContain('reported missing');
    }
    expect(CLIENT_MOB_TEMPLATE_CATEGORY).toBe('Entities');
  });

  it('returns fresh data and uses only vanilla ids or ids derived from its own', async () => {
    const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;
    for (const template of clientMobTemplates) {
      const context = {
        ...contextFor(template, target),
        id: 'zz:own' as const,
        namespace: 'zz',
        path: 'own',
      };
      const first = await template.data(context);
      const second = await template.data(context);
      expect(second, template.id).toEqual(first);
      expect(second).not.toBe(first);
      const text = JSON.stringify(first)
        .replaceAll(/"msm:[a-z_]+":/g, '')
        .replaceAll(/"zz:(entity|item)\/own(_[a-z_]+)?"/g, '');
      expect(text, template.id).not.toMatch(
        /"(?!minecraft:|#minecraft:)[a-z0-9_.-]+:[a-z0-9_./-]+"/,
      );
    }
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'client batch mob templates for %s',
  (targetId, bundle) => {
    it.each(IDS.map((id) => [id] as const))(
      '%s validates, reports no problems and lowers to valid files',
      async (id) => {
        const template = clientMobTemplates.find((entry) => entry.id === id) as ElementTemplate;
        const context = contextFor(template, bundle.target);
        const data = await template.data(context);
        const indexes = await indexesFor(bundle);
        const own = `${context.namespace}:entity/${context.path}`;
        const registry = createRegistryIndex({
          vanilla: indexes.vanilla,
          project: {
            ...PROJECT_IDS,
            entity_type: [...(PROJECT_IDS.entity_type ?? []), context.id],
            item: [...(PROJECT_IDS.item ?? []), `${context.id}_spawn_egg`],
            texture: [
              ...(PROJECT_IDS.texture ?? []),
              own,
              `${own}_small`,
              `${own}_big`,
              `${context.namespace}:item/${context.path}_spawn_egg`,
            ],
            model: [
              ...(PROJECT_IDS.model ?? []),
              `${context.namespace}:item/${context.path}_spawn_egg`,
            ],
          },
        });
        const withRegistry = { ...indexes, registries: registry };
        expect(blockingProblems(withRegistry, entityKind.schema, data)).toEqual([]);
        const created = element(entityKind.id, context.id, data);
        const problems = (
          await Promise.all(
            (plugin.contributes.validators ?? []).map((validator) =>
              validator.validate({
                elements: [created, ...companions(context)],
                target: bundle.target,
                registry,
              }),
            ),
          )
        ).flat();
        expect(problems).toEqual([]);
        const files = await lowerOn(bundle.target, entityKind.lower(created, bundle.target));
        for (const file of files) {
          if (file.schema === undefined) continue;
          expect(
            blockingProblems(withRegistry, file.schema, file.contents as Json),
            file.path,
          ).toEqual([]);
        }
        const actual = sortedJson(
          files.map((file) => ({
            contents: file.contents,
            layer: file.layer,
            merge: file.merge,
            path: file.path,
          })),
        );
        const url = new URL(
          `./fixtures/${targetId}/expected/templates/${id}.json`,
          import.meta.url,
        );
        if (UPDATE) {
          await mkdir(dirname(fileURLToPath(url)), { recursive: true });
          await writeFile(url, actual);
        }
        expect(actual).toBe(await readFile(url, 'utf8'));
      },
    );
  },
);
