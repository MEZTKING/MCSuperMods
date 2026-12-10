/**
 * The command block checks of `@msm/plugin-structures` (B743; K29, K34). Codes `structures.*`:
 *
 * - `command-block-unreadable` (error): a command block's block entity is not SNBT the game reads.
 * - `command-block-empty` (warning): a command block with no command (or no block entity).
 * - `command-block-unknown-command` (warning): a command whose first word is neither a command of
 *   the target (`TargetFacts.commands.vanillaNames`) nor one of the mod's own commands.
 * - `command-block-alone` (warning): a conditional block with no command block behind it (it
 *   reads the block opposite its facing, K29), so it never runs.
 * - `command-block-never-starts` (info): chain blocks no impulse or repeating block leads into.
 *
 * The offline function checker (`@msm/schemas/mcfunction`, K34) runs in a host that has it: the
 * app's Command blocks section over the platform's checker, and the tests on both targets, each
 * through {@link commandBlockCheckProblems}, which points every problem at its block (no range: the
 * command sits inside the block entity's SNBT). Each problem
 * carries the template's id and a path into its data (`/block_entities/<n>/nbt`, or
 * `/blocks/<n>` for a block without a block entity).
 *
 * Loaded on demand by the validator in `validators.ts`, so the app's first paint does not carry it.
 */
import type { Element, Problem, ValidationInput } from '@msm/plugin-api';
import {
  type CommandBlock,
  commandBlockBehind,
  commandBlocksOf,
  commandChainsOf,
  normaliseCommand,
} from './command-blocks';

/** The template kind (repeated here so this module needs nothing else of the plugin). */
const TEMPLATE_KIND = 'minecraft:structure_template';

/** Every code of these checks. */
export const COMMAND_BLOCK_PROBLEM_CODES = Object.freeze([
  'structures.command-block-unreadable',
  'structures.command-block-empty',
  'structures.command-block-unknown-command',
  'structures.command-block-alone',
  'structures.command-block-never-starts',
] as const);

/** The path of a command block's problems: its block entity's SNBT, or its block. */
export function commandBlockPath(block: CommandBlock): string {
  return block.entity >= 0 ? `/block_entities/${block.entity}/nbt` : `/blocks/${block.block}`;
}

const where = (block: CommandBlock): string => `The command block at ${block.pos.join(', ')}`;

/** The mod's own command names and aliases (`msm:command`, ADR 0096 D1). */
function projectCommands(elements: readonly Element[]): Set<string> {
  const out = new Set<string>();
  for (const element of elements) {
    if (element.kind !== 'msm:command') continue;
    const data = element.data;
    if (typeof data !== 'object' || data === null || Array.isArray(data)) continue;
    if (typeof data.name === 'string') out.add(data.name);
    if (Array.isArray(data.aliases)) {
      for (const alias of data.aliases) if (typeof alias === 'string') out.add(alias);
    }
  }
  return out;
}

/** The first word of a command. */
export const firstWord = (command: string): string =>
  normaliseCommand(command).split(/\s+/, 1)[0] ?? '';

/** The problems of one template's command blocks. */
export function templateCommandBlockProblems(
  element: Element,
  vanillaNames: readonly string[] | undefined,
  own: ReadonlySet<string>,
): Problem[] {
  const blocks = commandBlocksOf(element.data);
  if (blocks.length === 0) return [];
  const known = vanillaNames === undefined ? undefined : new Set(vanillaNames);
  const problems: Problem[] = [];
  const add = (block: CommandBlock, severity: Problem['severity'], code: string, message: string) =>
    problems.push({
      severity,
      code,
      elementId: element.id,
      elementKind: element.kind,
      path: commandBlockPath(block),
      message,
    });
  for (const block of blocks) {
    if (block.error !== null) {
      add(
        block,
        'error',
        'structures.command-block-unreadable',
        `${where(block)} has data the game cannot read: ${block.error}`,
      );
      continue;
    }
    const command = normaliseCommand(block.command);
    if (command === '') {
      add(block, 'warning', 'structures.command-block-empty', `${where(block)} has no command.`);
    } else if (known !== undefined) {
      const word = firstWord(command);
      if (!known.has(word) && !own.has(word)) {
        add(
          block,
          'warning',
          'structures.command-block-unknown-command',
          `${where(block)} runs "${word}", which is not a command of this Minecraft version or of your mod.`,
        );
      }
    }
    if (block.conditional && commandBlockBehind(blocks, block) === undefined) {
      add(
        block,
        'warning',
        'structures.command-block-alone',
        `${where(block)} runs only if the block behind it succeeded, but there is no command block behind it, so it never runs.`,
      );
    }
  }
  for (const chain of commandChainsOf(blocks)) {
    const first = chain.blocks[0];
    if (chain.starts || first === undefined) continue;
    add(
      first,
      'info',
      'structures.command-block-never-starts',
      `${where(first)} is a chain block that no other command block leads into, so it never runs.`,
    );
  }
  return problems;
}

/** Every template's command block problems (the validator's body). */
export function commandBlockProblems({ elements, target }: ValidationInput): Problem[] {
  const own = projectCommands(elements);
  return elements
    .filter((element) => element.kind === TEMPLATE_KIND)
    .flatMap((element) =>
      templateCommandBlockProblems(element, target.commands?.vanillaNames, own),
    );
}

/** One problem of the offline function checker, as its service reports it. */
export interface CommandCheckProblem {
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly severity: Problem['severity'];
  readonly code: string;
  readonly message: string;
}

/**
 * A template's commands as one function's text for the offline checker (one block's command per
 * line, in block order), with the block of each line.
 */
export function commandBlockCheckSource(element: Element): {
  source: string;
  blocks: CommandBlock[];
} {
  const blocks = commandBlocksOf(element.data).filter(
    (block) => block.error === null && normaliseCommand(block.command) !== '',
  );
  return { source: blocks.map((block) => normaliseCommand(block.command)).join('\n'), blocks };
}

/**
 * Runs each command block's command of `element` through `check` (the offline function checker of
 * one target, K34) and points every problem at its block: the template's id, the block's path and
 * the block's place in the message.
 *
 * @param element - A structure template.
 * @param check - Checks a function's text and reports its problems by line.
 */
export async function commandBlockCheckProblems(
  element: Element,
  check: (source: string) => Promise<readonly CommandCheckProblem[]>,
): Promise<Problem[]> {
  const { source, blocks } = commandBlockCheckSource(element);
  if (blocks.length === 0) return [];
  const found = await check(source);
  return found.flatMap((problem) => {
    const block = blocks[problem.line];
    if (block === undefined) return [];
    return [
      {
        severity: problem.severity,
        code: problem.code,
        elementId: element.id,
        elementKind: element.kind,
        path: commandBlockPath(block),
        message: `${where(block)}: ${problem.message}`,
      },
    ];
  });
}
