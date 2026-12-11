/**
 * The command translator's tests' setting (B1309): a target's add-on facts and measured tables,
 * a resolver of references with the assembler's rules for the names the translator asks about
 * (Minecraft's items and blocks through the measured tables, mobs, effects and enchantments by
 * the facts' names, the project's own by namespace, sounds by `bedrockSoundEvent`), and an export's input of functions lowered
 * by the datapack plugin's real Bedrock lowering.
 */
import type {
  BedrockAddonFacts,
  BedrockBlockTables,
  BedrockItemTables,
  BedrockLowerContext,
  BedrockRef,
  Element,
  TargetFacts,
} from '@msm/plugin-api';
import dataPackPlugin from '@msm/plugin-datapack';
import { defaultTargetId, targetById, targetFacts } from '@msm/targets';
import { bedrockSoundEvent } from '../../../src/bedrock-addon/identifiers';
import type { BedrockAddonElement, BedrockAddonInput } from '../../../src/bedrock-addon/index';
import type {
  CommandRefAnswer,
  CommandResolve,
} from '../../../src/bedrock-addon/parts/commands/index';
import { tokenize, translateCommand } from '../../../src/bedrock-addon/parts/commands/index';
import type { CommandContext, Fail } from '../../../src/bedrock-addon/parts/commands/types';

export interface Setting {
  facts: BedrockAddonFacts;
  target: TargetFacts;
  blockTables: BedrockBlockTables;
  itemTables: BedrockItemTables;
  resolve: CommandResolve;
}

const settings = new Map<string, Promise<Setting>>();

const no = (reason: Fail['reason'], words: string): CommandRefAnswer => ({
  ok: false,
  reason,
  words,
});

/** The setting of a built-in target, read once. */
export function settingOf(id = defaultTargetId): Promise<Setting> {
  let setting = settings.get(id);
  if (setting === undefined) {
    setting = (async () => {
      const bundle = targetById(id);
      if (bundle === undefined) throw new Error(`no target ${id}`);
      const facts = (await bundle.target.loadBedrockAddonFacts?.()) as BedrockAddonFacts;
      const conversion = await bundle.target.loadConversionFacts?.();
      if (conversion === undefined) throw new Error(`no conversion facts on ${id}`);
      const blockTables = await conversion.bedrock.loadBlockTables();
      const itemTables = (await conversion.bedrock.loadItemTables?.()) as BedrockItemTables;
      const names = new Map<string, Set<string>>();
      for (const [java, state] of Object.entries(blockTables.toBedrock)) {
        const name = java.replace(/\[.*$/, '');
        names.set(name, (names.get(name) ?? new Set()).add(state.name));
      }
      const resolve: CommandResolve = (ref: BedrockRef) => {
        const { ref: kind, java, as } = ref.$msm;
        const id = String(java);
        if (kind === 'sound') {
          // The project's sounds by the sounds part's name; Minecraft's not checked, as the
          // assembler's resolver answers.
          return id.startsWith('minecraft:')
            ? no(
                'not-checked',
                `MSM has not checked Bedrock's name for Minecraft's sound ${id} yet.`,
              )
            : { ok: true, value: bedrockSoundEvent(id) };
        }
        if (!id.startsWith('minecraft:')) return { ok: true, value: as === 'data' ? 0 : id };
        switch (kind) {
          case 'item': {
            if (facts.notInPairedVersion.items.includes(id)) {
              return no('not-in-paired-version', `Bedrock has no item called ${id} yet.`);
            }
            const item = itemTables.toBedrock[id];
            if (item === undefined || itemTables.notCarried.includes(id)) {
              return no('missing-name', `Bedrock has no item called ${id}.`);
            }
            return { ok: true, value: as === 'data' ? item.data : item.name };
          }
          case 'block_state': {
            if (facts.notInPairedVersion.blocks.includes(id)) {
              return no('not-in-paired-version', `Bedrock has no block called ${id} yet.`);
            }
            const found = [...(names.get(id) ?? [])];
            if (found.length === 0) return no('missing-name', `Bedrock has no block called ${id}.`);
            if (found.length > 1) return no('block-state', `Bedrock needs the states of ${id}.`);
            return { ok: true, value: found[0] as string };
          }
          case 'entity':
          case 'effect':
          case 'enchantment': {
            const list = {
              entity: facts.names.entities,
              effect: facts.names.effects,
              enchantment: facts.names.enchantments,
            }[kind];
            return list.includes(id)
              ? { ok: true, value: id }
              : no('missing-name', `Bedrock has no ${kind} called ${id}.`);
          }
          default:
            return no('missing-name', `Bedrock has no ${kind} called ${id}.`);
        }
      };
      return {
        facts,
        target: targetFacts(id) as TargetFacts,
        blockTables,
        itemTables,
        resolve,
      };
    })();
    settings.set(id, setting);
  }
  return setting;
}

/** One command through the translator. */
export function translate(setting: Setting, line: string): { text: string } | Fail {
  const context: CommandContext = { ...setting, calls: [] };
  return translateCommand(tokenize(line), line, context);
}

/** A function element. */
export function functionElement(id: string, lines: readonly string[]): Element {
  return {
    formatVersion: 1,
    id: id as Element['id'],
    kind: 'minecraft:function',
    data: { lines: [...lines] },
    meta: { createdAt: '2026-12-11T00:00:00.000Z' },
  };
}

/** The datapack plugin's Bedrock lowering of an element. */
export async function lowerBedrock(
  setting: Setting,
  element: Element,
  project: readonly Element[] = [],
): Promise<BedrockAddonElement> {
  const kind = dataPackPlugin.contributes.elementKinds?.find((one) => one.id === element.kind);
  const context: BedrockLowerContext = {
    facts: setting.facts,
    target: setting.target,
    bedrockId: element.id,
    pictureOf: () => undefined,
    projectElement: (kindId, id) => project.find((one) => one.kind === kindId && one.id === id),
  };
  const lowering = await kind?.lowerBedrock?.(element, context);
  return {
    element: { id: element.id, kind: element.kind },
    ...(lowering === undefined ? {} : { lowering }),
  };
}

/** An export's input over a project's elements, lowered by the datapack plugin. */
export async function inputOf(
  setting: Setting,
  elements: readonly Element[],
): Promise<BedrockAddonInput> {
  return {
    facts: setting.facts,
    target: setting.target,
    blockTables: setting.blockTables,
    itemTables: setting.itemTables,
    projectName: 'Demo',
    description: '',
    msmVersion: '0.0.0',
    elements: await Promise.all(
      elements.map((element) => lowerBedrock(setting, element, elements)),
    ),
    assets: [],
    output: 'mcaddon',
    writeMcstructure: () => new Uint8Array(),
  };
}
