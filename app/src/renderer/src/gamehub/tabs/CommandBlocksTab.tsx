/**
 * The hub's tab "Command blocks" (ADR 0132; B730, built by B743): one sentence recommending
 * functions, **Make a chain** (a list of commands made with the command builder, written as a
 * building of command blocks the way the Command chain template writes one, in one undo step),
 * and the mod's command chains, each a row of blocks with each command's sentence, with **Turn
 * into a function** and per block **Give me this block** (the exact `/give`, Copy, and that only
 * an operator in creative can place it; never put into the test world's chests). Below them, the
 * list tab: the mod's chains and functions, and the chosen one's Studio.
 *
 * Adding a thing needs the Studio host's `addElement` (`BlocksItemsStudioHostContext`). Where the
 * hub has none, **Make a chain** opens the new-thing dialog on buildings (the Command chain
 * template is there) and **Turn into a function** opens the chain's building, whose Command
 * blocks section turns it into one.
 *
 * B908 (F9, ADR 0132 D14 draft): **Make a chain** asks **How it starts**: always on, a button, a
 * lever, a pressure plate, or a clock (the comparator or observer clock of the Redstone showroom,
 * or the B900 spike's repeater loop, each with how often it runs from the target's facts), built
 * from vanilla blocks beside the chain's first block, which then needs redstone. Each chain's row
 * says how it starts, and **Try how it starts** runs its building on the signal engine (the lazy
 * `StartRun` chunk): a plate stood on lights the chain.
 *
 * Live view: the rows follow the mod (every edit in the Studio on the right shows at once), and
 * the builder's line, sentence and Try it mark follow each pick; **Try how it starts** runs the
 * chain's redstone.
 *
 * Test ids: `command-blocks-panel`, `command-blocks-functions-first`, `command-blocks-make-chain`,
 * `command-blocks-make-form` (`-name`, `-command-<n>`, `-remove-<n>`, `-add`, `-repeating`,
 * `-start-<always|button|lever|plate|clock>`, `-clock`, `-start-sentence`, `-done`, `-cancel`),
 * `command-blocks-chains`, `command-blocks-row-<c>` (with `data-key` and `data-start`),
 * `command-blocks-row-<c>-start` (how it starts), `command-blocks-row-<c>-try-start` (the
 * toggle) and `command-blocks-row-<c>-run` (the run, `StartRun`'s ids),
 * `command-blocks-row-<c>-block-<n>` (`-sentence`, `-give`), `command-blocks-row-<c>-function`,
 * `command-blocks-row-<c>-open`, `command-blocks-give` (the give line panel).
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { RedstoneFacts } from '@msm/plugin-api';
import type { ChainClock, ChainStart } from '@msm/plugin-structures/command-blocks';
import { ArrowRight, Plus, X } from 'lucide-react';
import { lazy, Suspense, useId, useMemo, useState } from 'react';
import { CommandBuilder } from '../../components/command-builder/CommandBuilder';
import type { CommandSources } from '../../components/command-builder/data';
import { GiveLine } from '../../components/command-builder/GiveLine';
import { Button, buttonClass, iconButtonClass } from '../../components/ui/Button';
import { inputClass } from '../../forms';
import { useBlocksItemsStudioHost } from '../../studios/blocks-items/host';
import {
  blockPointer,
  clockChoices,
  FUNCTIONS_FIRST,
  functionFromChain,
  giveLineOf,
  type ModChain,
  makeChain,
  modChains,
  START_CHOICES,
  STRUCTURE_TEMPLATE_KIND,
  startWordsOf,
  TURN_INTO_FUNCTION_WHY,
} from '../command-blocks-model';
import { useHub } from './shared/hub-context';
import { ThingsTab } from './shared/ThingsTab';

/** The run of **Try how it starts**: a lazy chunk (it brings the signal engine). */
const StartRun = lazy(() => import('../redstone/StartRun'));

/** Props of {@link CommandBlocksTab}: for tests, the builder's sources and the clipboard. */
export interface CommandBlocksTabProps {
  readonly sources?: CommandSources;
  readonly copy?: (text: string) => Promise<void>;
}

/** The "Command blocks" tab. */
export function CommandBlocksTab(props: CommandBlocksTabProps = {}) {
  return <ThingsTab tab="command-blocks" extra={<CommandBlocksPanel {...props} />} />;
}

/** The tab's own part above the lists; see the module comment. */
export function CommandBlocksPanel(props: CommandBlocksTabProps) {
  const hub = useHub();
  const host = useBlocksItemsStudioHost();
  const addElement = host?.addElement;
  const facts = hub.library?.target ?? null;
  const chains = useMemo(() => modChains(hub.project), [hub.project]);
  const [making, setMaking] = useState(false);
  const [giving, setGiving] = useState<string | null>(null);
  const canMakeHere = addElement !== undefined && facts !== null && hub.project !== null;

  return (
    <section
      aria-label="Command chains"
      className="flex flex-col gap-3 rounded border border-border p-3"
      data-testid="command-blocks-panel"
    >
      <p className="text-sm" data-testid="command-blocks-functions-first">
        {FUNCTIONS_FIRST}
      </p>
      <div>
        <button
          type="button"
          className={buttonClass}
          aria-expanded={canMakeHere ? making : undefined}
          data-testid="command-blocks-make-chain"
          onClick={() => {
            if (canMakeHere) setMaking((before) => !before);
            else hub.onMakeNew(STRUCTURE_TEMPLATE_KIND);
          }}
        >
          <Plus size={14} aria-hidden />
          Make a chain
        </button>
      </div>
      {making && canMakeHere && (
        <MakeChainForm
          {...(props.sources === undefined ? {} : { sources: props.sources })}
          onCancel={() => setMaking(false)}
          onMake={(options) => {
            if (facts === null) return;
            addElement?.(makeChain(hub.project, facts, options));
            setMaking(false);
          }}
        />
      )}
      {chains.length === 0 ? (
        <p className="text-muted text-sm" data-testid="command-blocks-no-chains">
          No command chains in your buildings yet.
        </p>
      ) : (
        <ol className="flex flex-col gap-3" data-testid="command-blocks-chains">
          {chains.map((chain, c) => (
            <ChainRow
              key={chain.key}
              chain={chain}
              rowId={`command-blocks-row-${c}`}
              redstone={facts?.redstone ?? null}
              project={hub.project}
              giving={giving}
              onGive={(key) => setGiving((before) => (before === key ? null : key))}
              giveLine={(block) => (facts === null ? null : giveLineOf(block, facts))}
              {...(props.copy === undefined ? {} : { copy: props.copy })}
              onOpen={() =>
                hub.onOpen(
                  chain.elementId,
                  chain.blocks[0] ? blockPointer(chain.blocks[0].block) : null,
                )
              }
              onFunction={() => {
                if (addElement !== undefined)
                  addElement(functionFromChain(hub.project, chain, facts));
                else
                  hub.onOpen(
                    chain.elementId,
                    chain.blocks[0] ? blockPointer(chain.blocks[0].block) : null,
                  );
              }}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

/** One chain: its blocks in a row with each command's sentence, and its actions. */
function ChainRow(props: {
  chain: ModChain;
  rowId: string;
  redstone: RedstoneFacts | null;
  project: Project | null;
  giving: string | null;
  onGive(key: string): void;
  giveLine(block: ModChain['blocks'][number]['block']): string | null;
  copy?: (text: string) => Promise<void>;
  onOpen(): void;
  onFunction(): void;
}) {
  const { chain, rowId } = props;
  const givingHere = chain.blocks.find((_, n) => props.giving === `${chain.key}/${n}`);
  const [trying, setTrying] = useState(false);
  const building = useMemo(
    () =>
      props.project?.namespaces
        .flatMap((namespace) => namespace.elements)
        .find((element) => element.id === chain.elementId) ?? null,
    [props.project, chain.elementId],
  );
  const first = chain.blocks[0]?.block.pos;
  const canTry =
    props.redstone !== null &&
    building !== null &&
    first !== undefined &&
    chain.start !== undefined &&
    chain.start !== 'always';
  const blockWords = useMemo(() => chain.blocks.map((entry) => entry.kindWords), [chain.blocks]);
  const startWords = startWordsOf(chain);
  return (
    <li
      className="flex flex-col gap-2"
      data-testid={rowId}
      data-key={chain.key}
      data-start={chain.start}
    >
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <b className="[overflow-wrap:anywhere]">
          {chain.name}
          {chain.index === 0 ? '' : `, chain ${chain.index + 1}`}
        </b>
        <span className="text-muted text-xs">
          {chain.starts ? 'Starts on its own' : 'Never starts: nothing leads into it'}
        </span>
        {chain.starts && startWords !== '' && (
          <span className="text-xs" data-testid={`${rowId}-start`}>
            {startWords}
          </span>
        )}
        {canTry && (
          <Button
            className="ml-auto text-xs"
            aria-expanded={trying}
            data-testid={`${rowId}-try-start`}
            onClick={() => setTrying((before) => !before)}
          >
            {trying ? 'Stop trying it' : 'Try how it starts'}
          </Button>
        )}
        <Button
          className={`${canTry ? '' : 'ml-auto '}text-xs`}
          data-testid={`${rowId}-open`}
          onClick={props.onOpen}
        >
          Change it
        </Button>
        <Button className="text-xs" data-testid={`${rowId}-function`} onClick={props.onFunction}>
          Turn into a function
        </Button>
      </div>
      <p className="text-muted text-xs">{TURN_INTO_FUNCTION_WHY}</p>
      {trying && canTry && props.redstone !== null && building !== null && first !== undefined && (
        <Suspense fallback={<p className="text-muted text-sm">Loading the redstone…</p>}>
          <StartRun
            facts={props.redstone}
            data={building.data}
            watch={first}
            blocks={blockWords}
            {...(props.project === null ? {} : { project: props.project })}
            testId={`${rowId}-run`}
          />
        </Suspense>
      )}
      <ol
        className="flex flex-wrap items-stretch gap-1"
        aria-label="The blocks in the order they run"
      >
        {chain.blocks.map((entry, n) => (
          <li key={entry.block.block} className="flex items-stretch gap-1">
            {n > 0 && <ArrowRight size={14} aria-hidden className="self-center text-muted" />}
            <div
              className="flex w-48 flex-col gap-1 rounded border border-border p-1.5 text-xs"
              data-testid={`${rowId}-block-${n}`}
              data-kind={entry.block.kind}
              data-conditional={entry.block.conditional ? 'true' : 'false'}
            >
              <span className="font-semibold">{entry.kindWords}</span>
              {entry.block.conditional && (
                <span className="text-muted">Only if the block behind it succeeded</span>
              )}
              <span data-testid={`${rowId}-block-${n}-sentence`}>{entry.sentence}</span>
              <span className="text-muted">
                {entry.block.auto ? 'Always on' : 'Needs redstone'}
              </span>
              <button
                type="button"
                className="mt-auto inline-flex min-h-[28px] cursor-pointer items-center self-start rounded px-1.5 text-accent hover:bg-bg"
                aria-expanded={props.giving === `${chain.key}/${n}`}
                data-testid={`${rowId}-block-${n}-give`}
                onClick={() => props.onGive(`${chain.key}/${n}`)}
              >
                Give me this block
              </button>
            </div>
          </li>
        ))}
      </ol>
      {givingHere !== undefined && (
        <GiveLine
          line={props.giveLine(givingHere.block)}
          testId="command-blocks-give"
          {...(props.copy === undefined ? {} : { copy: props.copy })}
        />
      )}
    </li>
  );
}

/** **Make a chain**: a name and a list of commands, each made with the builder. */
function MakeChainForm(props: {
  sources?: CommandSources;
  onCancel(): void;
  onMake(options: {
    name: string;
    commands: string[];
    repeating: boolean;
    start: ChainStart;
    clock: ChainClock;
  }): void;
}) {
  const hub = useHub();
  const nameId = useId();
  const startId = useId();
  const clockId = useId();
  const [name, setName] = useState('My chain');
  const [commands, setCommands] = useState<string[]>(['say The chain starts here']);
  const [repeating, setRepeating] = useState(false);
  const [start, setStart] = useState<ChainStart>('always');
  const [clock, setClock] = useState<ChainClock>('comparator');
  const targetId = hub.library?.target?.id ?? '';
  const clocks = useMemo(() => clockChoices(hub.library?.target ?? null), [hub.library?.target]);
  const chosen = START_CHOICES.find((choice) => choice.value === start);
  const chosenClock = clocks.find((choice) => choice.value === clock);
  return (
    <div
      className="flex flex-col gap-2 rounded border border-border p-2"
      data-testid="command-blocks-make-form"
    >
      <div className="flex flex-col gap-0.5 text-xs">
        <label htmlFor={nameId} className="text-muted">
          Name
        </label>
        <input
          id={nameId}
          className={inputClass}
          data-testid="command-blocks-make-form-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <ol className="flex flex-col gap-2">
        {commands.map((command, n) => (
          <li key={n} className="flex items-start gap-1">
            <div className="min-w-0 flex-1">
              <CommandBuilder
                value={command}
                label={n === 0 ? 'First command' : `Command ${n + 1}`}
                onChange={(line) =>
                  setCommands((before) => before.map((other, at) => (at === n ? line : other)))
                }
                targetId={targetId}
                project={hub.project}
                testId={`command-blocks-make-form-command-${n}`}
                {...(props.sources === undefined ? {} : { sources: props.sources })}
              />
            </div>
            {commands.length > 1 && (
              <button
                type="button"
                className={iconButtonClass}
                aria-label={`Take out command ${n + 1}`}
                data-testid={`command-blocks-make-form-remove-${n}`}
                onClick={() => setCommands((before) => before.filter((_, at) => at !== n))}
              >
                <X size={14} aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className="text-xs"
          data-testid="command-blocks-make-form-add"
          onClick={() => setCommands((before) => [...before, 'say Then this runs'])}
        >
          <Plus size={12} aria-hidden />
          Add a command
        </Button>
        <label className="flex items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            data-testid="command-blocks-make-form-repeating"
            checked={repeating}
            onChange={(event) => setRepeating(event.target.checked)}
          />
          Run it every tick instead of once
        </label>
      </div>
      <fieldset className="flex flex-col gap-1 text-sm" aria-describedby={startId}>
        <legend className="font-medium">How it starts</legend>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {START_CHOICES.map((choice) => (
            <label key={choice.value} className="flex items-center gap-1.5">
              <input
                type="radio"
                name={`${nameId}-start`}
                value={choice.value}
                data-testid={`command-blocks-make-form-start-${choice.value}`}
                checked={start === choice.value}
                onChange={() => setStart(choice.value)}
              />
              {choice.words}
            </label>
          ))}
        </div>
        {start === 'clock' && (
          <div className="flex flex-col gap-0.5 text-xs">
            <label htmlFor={clockId} className="text-muted">
              Which clock
            </label>
            <select
              id={clockId}
              className={inputClass}
              data-testid="command-blocks-make-form-clock"
              value={clock}
              onChange={(event) => setClock(event.target.value as ChainClock)}
            >
              {clocks.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.words}
                </option>
              ))}
            </select>
          </div>
        )}
        <p
          id={startId}
          className="text-muted text-xs"
          data-testid="command-blocks-make-form-start-sentence"
        >
          {chosen?.sentence}
          {start === 'clock' && chosenClock !== undefined ? ` ${chosenClock.sentence}` : ''}
          {start === 'always' ? '' : ' Its first command block then needs redstone.'}
        </p>
      </fieldset>
      <p className="text-muted text-xs">
        The chain is made as a building of command blocks in a row. Place it in your world with a
        structure block, or turn it into a function.
      </p>
      <div className="flex gap-2">
        <Button
          data-testid="command-blocks-make-form-done"
          onClick={() => props.onMake({ name, commands, repeating, start, clock })}
        >
          Make it
        </Button>
        <Button data-testid="command-blocks-make-form-cancel" onClick={props.onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
