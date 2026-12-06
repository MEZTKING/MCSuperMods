/**
 * The Structure Studio's "Command blocks" (B743; ADR 0132, the B740 spike's K29), beside "Chests
 * and containers": each command block of the building with its kind (runs once, runs after the
 * block before it, runs every tick), its command through the command builder, **Needs redstone**
 * or **Always on** (`auto`), **Only if the block behind it succeeded** (`conditional`; behind is
 * opposite its facing) and its facing; per chain **Turn into a function**, per block **Give me
 * this block**.
 *
 * Live view: a drawing of the chains, each a row of blocks in running order with arrows between
 * them and a mark on the behind side of each conditional block; it follows every edit. The
 * offline function checker (main's, per target of the mod, K34) checks every command and its
 * problems are shown on their block.
 *
 * Every edit writes the whole building back through `onChange('', data)` (the structures
 * plugin's `withCommandBlock`: the block, its block state and its block entity, through the
 * target's `command_block_entity` fragment): one undo step. The Studio loads this file on demand
 * (`React.lazy`), so it stays out of the app's first paint.
 *
 * Test ids: `structure-command-blocks`, `command-blocks-diagram` (with `command-blocks-arrow-<c>-<n>`
 * and `command-blocks-behind-<c>-<n>`), `command-block-<n>` and inside it `-kind`, `-builder`,
 * `-auto`, `-conditional`, `-facing`, `-problems`, `-give` and `-give-line`;
 * `command-blocks-chain-<c>-function`.
 *
 * @packageDocumentation
 */

import type { Element, Json } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import {
  COMMAND_BLOCK_FACINGS,
  COMMAND_BLOCK_KIND_WORDS,
  type CommandBlock,
  type CommandBlockChange,
  type CommandBlockFacing,
  type CommandBlockKind,
  type CommandChain,
  commandBlockBehind,
  commandBlocksOf,
  commandChainsOf,
  withCommandBlock,
} from '@msm/plugin-structures/command-blocks';
import { commandBlockCheckProblems } from '@msm/plugin-structures/validators-command-blocks';
import { useEffect, useId, useMemo, useState } from 'react';
import { CommandBuilder } from '../../components/command-builder/CommandBuilder';
import type { CommandSources } from '../../components/command-builder/data';
import { APP_COMMAND_SOURCES } from '../../components/command-builder/data';
import { GiveLine } from '../../components/command-builder/GiveLine';
import { Button } from '../../components/ui/Button';
import { inputClass } from '../../forms';
import {
  blockSentence,
  functionFromChain,
  giveLineOf,
  KIND_CHOICES,
  type ModChain,
  TURN_INTO_FUNCTION_WHY,
} from '../../gamehub/command-blocks-model';
import { mcfunctionProjectIds } from '../../session/mcfunction-problems';
import { displayNameOf } from '../../session/plain-problems';
import { useBlocksItemsStudioHost } from '../blocks-items/host';
import type { StudioProps } from '../types';

/** The words of each facing. */
const FACING_WORDS: Readonly<Record<CommandBlockFacing, string>> = Object.freeze({
  north: 'North',
  east: 'East',
  south: 'South',
  west: 'West',
  up: 'Up',
  down: 'Down',
});

/** The colour of each kind, as the game draws them. */
const KIND_COLOURS: Readonly<Record<CommandBlockKind, string>> = Object.freeze({
  impulse: '#c77a3a',
  chain: '#5f9e78',
  repeating: '#7a62b8',
});

/** A block's place in words. */
export const placeOf = (block: Pick<CommandBlock, 'pos'>): string =>
  `x ${block.pos[0]}, y ${block.pos[1]}, z ${block.pos[2]}`;

/** One problem of a block, with the Minecraft version it is on. */
export interface BlockProblem {
  readonly block: number;
  readonly severity: 'error' | 'warning' | 'info';
  readonly message: string;
}

/** What the section checks commands with: main's offline checker, per target. */
export type CheckCommands = (
  targetId: string,
  source: string,
  projectIds: Record<string, string[]>,
) => Promise<
  readonly {
    line: number;
    start: number;
    end: number;
    severity: 'error' | 'warning' | 'info';
    code: string;
    message: string;
  }[]
>;

/** The app's checker (the preload bridge's `mcfunction.check`), or none outside the app. */
const appCheck: CheckCommands = (targetId, source, projectIds) =>
  APP_COMMAND_SOURCES.check(targetId, source, projectIds);

/**
 * The offline checker's problems of every command of `element`, on each of `targets`, by block
 * (K34): the plugin's `commandBlockCheckProblems`, its block's place taken out of the message
 * (the card says it), the version added when the mod has more than one.
 */
export async function checkCommandBlocks(
  element: Element,
  targets: readonly { id: string; mcVersion: string }[],
  projectIds: Record<string, string[]>,
  check: CheckCommands,
): Promise<BlockProblem[]> {
  const blocks = commandBlocksOf(element.data);
  const out: BlockProblem[] = [];
  for (const target of targets) {
    const found = await commandBlockCheckProblems(element, (source) =>
      check(target.id, source, projectIds),
    );
    for (const problem of found) {
      const block = blocks.find(
        (entry) =>
          problem.path === `/block_entities/${entry.entity}/nbt` ||
          problem.path === `/blocks/${entry.block}`,
      );
      if (block === undefined) continue;
      const message = problem.message.replace(/^The command block at [^:]*: /, '');
      out.push({
        block: block.block,
        severity: problem.severity,
        message: targets.length > 1 ? `On Minecraft ${target.mcVersion}: ${message}` : message,
      });
    }
  }
  return out;
}

/** The chains of the building as the tab's model shows them (for Turn into a function). */
function asModChain(element: Element, chain: CommandChain, index: number): ModChain {
  return {
    key: `${element.id}#${index}`,
    elementId: element.id,
    name: displayNameOf(element),
    index,
    starts: chain.starts,
    blocks: chain.blocks.map((block) => ({
      block,
      kindWords: COMMAND_BLOCK_KIND_WORDS[block.kind],
      sentence: blockSentence(block),
    })),
  };
}

/** The drawing of the chains: rows of blocks in running order, arrows, behind marks. */
export function ChainDiagram(props: {
  chains: readonly CommandChain[];
  blocks: readonly CommandBlock[];
}) {
  const { chains, blocks } = props;
  const cell = 28;
  const gap = 22;
  const rowHeight = cell + 22;
  const widest = Math.max(1, ...chains.map((chain) => chain.blocks.length));
  const width = 12 + widest * (cell + gap);
  const height = 8 + chains.length * rowHeight;
  return (
    <svg
      role="img"
      aria-label="The command blocks in the order they run"
      data-testid="command-blocks-diagram"
      viewBox={`0 0 ${width} ${height}`}
      className="max-w-full"
      width={width}
      height={height}
    >
      {chains.map((chain, c) => {
        const y = 4 + c * rowHeight;
        return (
          <g
            key={c}
            data-testid={`command-blocks-diagram-chain-${c}`}
            data-starts={chain.starts ? 'true' : 'false'}
          >
            {chain.blocks.map((block, n) => {
              const x = 8 + n * (cell + gap);
              const behind = block.conditional ? commandBlockBehind(blocks, block) : undefined;
              const previous = n > 0 ? chain.blocks[n - 1] : undefined;
              return (
                <g
                  key={block.block}
                  data-testid={`command-blocks-diagram-block-${c}-${n}`}
                  data-kind={block.kind}
                >
                  <rect
                    x={x}
                    y={y}
                    width={cell}
                    height={cell}
                    rx={3}
                    fill={KIND_COLOURS[block.kind]}
                    stroke="currentColor"
                    strokeOpacity={0.4}
                  />
                  <text
                    x={x + cell / 2}
                    y={y + cell / 2 + 4}
                    textAnchor="middle"
                    fontSize={11}
                    fill="#fff"
                  >
                    {n + 1}
                  </text>
                  {block.conditional && (
                    <rect
                      data-testid={`command-blocks-behind-${c}-${n}`}
                      data-reads={
                        behind === undefined
                          ? 'nothing'
                          : behind === previous
                            ? 'the block before'
                            : 'another block'
                      }
                      x={x - 3}
                      y={y + 2}
                      width={4}
                      height={cell - 4}
                      fill="#e3b341"
                    />
                  )}
                  {n > 0 && (
                    <path
                      data-testid={`command-blocks-arrow-${c}-${n}`}
                      d={`M ${x - gap + 3} ${y + cell / 2} L ${x - 6} ${y + cell / 2} M ${x - 10} ${y + cell / 2 - 4} L ${x - 6} ${y + cell / 2} L ${x - 10} ${y + cell / 2 + 4}`}
                      stroke="currentColor"
                      strokeWidth={1.5}
                      fill="none"
                    />
                  )}
                </g>
              );
            })}
            {!chain.starts && (
              <text x={8} y={y + cell + 14} fontSize={10} fill="currentColor" opacity={0.7}>
                Never starts: no block that runs once or every tick leads into it.
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** One select with a label. */
function Pick(props: {
  label: string;
  value: string;
  testId: string;
  choices: readonly { value: string; words: string }[];
  onPick(value: string): void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-xs">
      <label htmlFor={id} className="text-muted">
        {props.label}
      </label>
      <select
        id={id}
        className={inputClass}
        data-testid={props.testId}
        value={props.value}
        onChange={(event) => props.onPick(event.target.value)}
      >
        {props.choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.words}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Props of {@link CommandBlocksSection}. */
export interface CommandBlocksSectionProps {
  readonly studio: StudioProps;
  /** The builder's sources; the app's by default (tests pass their own). */
  readonly sources?: CommandSources;
  /** The offline checker; the app's by default. */
  readonly check?: CheckCommands;
  /** Copies a give line; the clipboard by default. */
  readonly copy?: (text: string) => Promise<void>;
}

/** The builder's sources without the per-line check: the section checks every command itself. */
function withoutCheck(sources: CommandSources): CommandSources {
  return { load: sources.load, tryIt: sources.tryIt, check: async () => [] };
}

/** The "Command blocks" section; see the module comment. */
export function CommandBlocksSection(props: CommandBlocksSectionProps) {
  const { studio } = props;
  const { element, project, target, onChange } = studio;
  const host = useBlocksItemsStudioHost();
  const blocks = useMemo(() => {
    try {
      return commandBlocksOf(element.data);
    } catch {
      return [];
    }
  }, [element.data]);
  const chains = useMemo(() => commandChainsOf(blocks), [blocks]);
  const sources = useMemo(
    () => withoutCheck(props.sources ?? APP_COMMAND_SOURCES),
    [props.sources],
  );
  const check = props.check ?? appCheck;
  const [problems, setProblems] = useState<readonly BlockProblem[]>([]);
  const [giving, setGiving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The offline checker follows the commands (each target of the mod, else this one).
  const commands = blocks.map((block) => block.command).join('\n');
  useEffect(() => {
    let live = true;
    if (commands.trim() === '') {
      setProblems([]);
      return undefined;
    }
    const timer = setTimeout(() => {
      const ids = project.targets.length > 0 ? project.targets : [target.id];
      const targets = ids.map((id) => ({
        id,
        mcVersion: id === target.id ? target.mcVersion : id.replace(/^mc-/, ''),
      }));
      checkCommandBlocks(element, targets, mcfunctionProjectIds(project), check).then(
        (found) => live && setProblems(found),
        () => live && setProblems([]),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [commands, element, project, target, check]);

  const edit = (block: CommandBlock, change: CommandBlockChange): void => {
    try {
      const next = withCommandBlock(
        element.data as unknown as Parameters<typeof withCommandBlock>[0],
        block.pos,
        change,
        target as TargetFacts,
      );
      setError(null);
      onChange('', next as unknown as Json);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const chainOf = new Map<number, number>();
  chains.forEach((chain, c) => {
    for (const block of chain.blocks) chainOf.set(block.block, c);
  });
  const addElement = host?.addElement;

  return (
    <section
      aria-label="Command blocks"
      data-testid="structure-command-blocks"
      className="flex flex-col gap-2"
    >
      <h3 className="font-semibold text-sm">Command blocks</h3>
      {blocks.length === 0 ? (
        <p className="text-muted text-sm" data-testid="structure-command-blocks-empty">
          No command blocks. Make a chain on the Command blocks tab of the Game and map Studio, or
          place them in Minecraft, save with a structure block and use Replace from file….
        </p>
      ) : (
        <>
          <ChainDiagram chains={chains} blocks={blocks} />
          <p className="text-muted text-xs">
            Each row is a chain in the order it runs. A yellow edge marks the side a block reads
            when it runs only if the block behind it succeeded.
          </p>
          {error !== null && (
            <p
              className="text-error text-xs"
              role="alert"
              data-testid="structure-command-blocks-error"
            >
              {error}
            </p>
          )}
          {chains.map((chain, c) => (
            <div key={c} className="flex flex-col gap-1" data-testid={`command-blocks-chain-${c}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <b>{chains.length === 1 ? 'The chain' : `Chain ${c + 1}`}</b>
                <span className="text-muted text-xs">
                  {chain.blocks.length === 1 ? '1 block' : `${chain.blocks.length} blocks`}
                </span>
                <Button
                  className="ml-auto text-xs"
                  data-testid={`command-blocks-chain-${c}-function`}
                  disabled={addElement === undefined}
                  title={addElement === undefined ? 'Not available here' : TURN_INTO_FUNCTION_WHY}
                  onClick={() => {
                    addElement?.(
                      functionFromChain(
                        project,
                        asModChain(element, chain, c),
                        target as TargetFacts,
                      ),
                    );
                  }}
                >
                  Turn into a function
                </Button>
              </div>
              <p className="text-muted text-xs">{TURN_INTO_FUNCTION_WHY}</p>
            </div>
          ))}
          <ol className="flex flex-col gap-2">
            {blocks.map((block) => {
              const id = `command-block-${block.block}`;
              const mine = problems.filter((problem) => problem.block === block.block);
              const c = chainOf.get(block.block) ?? 0;
              return (
                <li
                  key={block.block}
                  className="flex flex-col gap-2 rounded border border-border p-2"
                  data-testid={id}
                >
                  <div className="flex flex-wrap items-baseline gap-2 text-sm">
                    <b>
                      {chains.length === 1 ? 'Block' : `Chain ${c + 1}, block`} at {placeOf(block)}
                    </b>
                    <span className="text-muted text-xs">
                      {COMMAND_BLOCK_KIND_WORDS[block.kind]}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <Pick
                      label="Kind"
                      value={block.kind}
                      testId={`${id}-kind`}
                      choices={KIND_CHOICES}
                      onPick={(kind) => edit(block, { kind: kind as CommandBlockKind })}
                    />
                    <Pick
                      label="Power"
                      value={block.auto ? 'always' : 'redstone'}
                      testId={`${id}-auto`}
                      choices={[
                        { value: 'redstone', words: 'Needs redstone' },
                        { value: 'always', words: 'Always on' },
                      ]}
                      onPick={(value) => edit(block, { auto: value === 'always' })}
                    />
                    <Pick
                      label="Faces (the next block of the chain is in front)"
                      value={block.facing}
                      testId={`${id}-facing`}
                      choices={COMMAND_BLOCK_FACINGS.map((facing) => ({
                        value: facing,
                        words: FACING_WORDS[facing],
                      }))}
                      onPick={(facing) => edit(block, { facing: facing as CommandBlockFacing })}
                    />
                  </div>
                  <label className="flex items-center gap-1.5 text-sm">
                    <input
                      type="checkbox"
                      data-testid={`${id}-conditional`}
                      checked={block.conditional}
                      onChange={(event) => edit(block, { conditional: event.target.checked })}
                    />
                    Only if the block behind it succeeded
                  </label>
                  {block.error !== null ? (
                    <p className="text-error text-xs">Its command cannot be read: {block.error}</p>
                  ) : (
                    <CommandBuilder
                      value={block.command}
                      onChange={(line) => edit(block, { command: line })}
                      targetId={target.id}
                      project={project}
                      testId={`${id}-builder`}
                      sources={sources}
                    />
                  )}
                  {mine.length > 0 && (
                    <ul className="flex flex-col gap-0.5 text-xs" data-testid={`${id}-problems`}>
                      {mine.map((problem, at) => (
                        <li
                          key={at}
                          className={problem.severity === 'error' ? 'text-error' : 'text-muted'}
                        >
                          {problem.message}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div>
                    <Button
                      className="text-xs"
                      aria-expanded={giving === block.block}
                      data-testid={`${id}-give`}
                      onClick={() =>
                        setGiving((before) => (before === block.block ? null : block.block))
                      }
                    >
                      Give me this block
                    </Button>
                  </div>
                  {giving === block.block && (
                    <GiveLine
                      line={giveLineOf(block, target as TargetFacts)}
                      testId={`${id}-give-line`}
                      {...(props.copy === undefined ? {} : { copy: props.copy })}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}

export default CommandBlocksSection;
