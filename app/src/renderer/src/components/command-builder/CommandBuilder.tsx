/**
 * The command builder (B743; ADR 0132): a command made in plain words. It picks a command, then
 * walks the target's command tree with a picker per argument (who, where, an item, block, mob or
 * another thing with the mod's own first, a number, yes or no, a game mode, a text), and shows
 * the line, what it does in plain words, whether Try it runs it and what the offline function
 * checker says of it. **More options** holds **Write it myself** (the line as text).
 *
 * Each pick commits the new line through `onChange` (one undo step for the host); typed text
 * commits when its field loses focus. It is a component the Command blocks tab and the Structure
 * Studio's Command blocks section use; it is not in the Function editor in this batch.
 *
 * Test ids (`<id>` is the `testId` prop): `<id>` (the builder), `<id>-command`, `<id>-step-<n>`
 * (the picker of step n, from 1), `<id>-next`, `<id>-line`, `<id>-sentence`, `<id>-tryit` (with
 * `data-runs`), `<id>-problems`, `<id>-raw` (in More options).
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { useEffect, useId, useMemo, useState } from 'react';
import type { McfunctionProblem } from '../../../../shared/platform';
import { inputClass } from '../../forms';
import { mcfunctionProjectIds } from '../../session/mcfunction-problems';
import { displayNameOf, wordsOfId } from '../../session/plain-problems';
import { InMore } from '../ui/MoreOptions';
import {
  type ArgumentPicker,
  argumentPicker,
  componentOfPlain,
  defaultValue,
  GAME_MODES,
  plainOfComponent,
  whoChoices,
} from './arguments';
import { APP_COMMAND_SOURCES, type CommandData, type CommandSources, type TryItMark } from './data';
import { commandSentence } from './sentence';
import { type CommandNode, type CommandStep, lineOf, nextChoices, readLine, walk } from './tree';

/** The commands offered first, with what each does in plain words. */
export const COMMAND_WORDS: Readonly<Record<string, string>> = Object.freeze({
  say: 'Say something in the chat',
  tellraw: 'Show a message to players',
  give: 'Give items',
  clear: 'Take items away',
  tp: 'Move players or mobs',
  teleport: 'Move players or mobs',
  kill: 'Remove players or mobs',
  effect: 'Give or take an effect',
  scoreboard: 'Change scores',
  setblock: 'Place a block',
  fill: 'Fill a box with blocks',
  summon: 'Make a mob appear',
  time: 'Change the time of day',
  weather: 'Change the weather',
  gamemode: 'Change the game mode',
  function: 'Run a function',
  title: 'Show a title on screen',
  playsound: 'Play a sound',
  experience: 'Give experience',
  xp: 'Give experience',
  tag: 'Tag players or mobs',
  team: 'Put players on a team',
  execute: 'Run a command as someone or somewhere',
  particle: 'Show particles',
});

/** The kinds of the mod's own things for each registry a thing picker reads. */
const OWN_KINDS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  item: ['msm:item', 'msm:block'],
  block: ['msm:block'],
  entity_type: ['msm:entity'],
  mob_effect: ['msm:effect'],
  function: ['minecraft:function'],
  loot_table: ['minecraft:loot_table'],
  dialog: ['minecraft:dialog'],
  advancement: ['minecraft:advancement'],
  recipe: ['minecraft:recipe'],
  particle_type: ['minecraft:particle'],
});

/** Props of {@link CommandBuilder}. */
export interface CommandBuilderProps {
  /** The command line (without a leading `/`). */
  readonly value: string;
  /** Commits a new line. */
  readonly onChange: (line: string) => void;
  /** The target whose command tree is walked. */
  readonly targetId: string;
  /** The mod, for its own things; `null` without one. */
  readonly project: Project | null;
  readonly testId: string;
  /** The builder's label, "Command" by default. */
  readonly label?: string;
  /** Where it reads the tree, Try it's support and the checker; the app's by default. */
  readonly sources?: CommandSources;
}

/** A choice of a select: its value and its words. */
interface Choice {
  readonly value: string;
  readonly words: string;
}

/** The text an argument starts with: its picker's default, a thing from the game's ids. */
export function startValue(data: CommandData, name: string, node: CommandNode): string {
  const picker = argumentPicker(name, node);
  return defaultValue(
    picker,
    picker.registry === undefined ? [] : (data.registries[picker.registry] ?? []),
  );
}

/** Greedily adds the steps that must come next: a lone argument with nothing else possible. */
export function extendSteps(data: CommandData, steps: readonly CommandStep[]): CommandStep[] {
  const out = [...steps];
  for (let guard = 0; guard < 16; guard += 1) {
    const next = nextChoices(data.tree, out);
    const only = next.arguments[0];
    if (
      next.canEnd ||
      next.literals.length > 0 ||
      next.arguments.length !== 1 ||
      only === undefined
    ) {
      break;
    }
    out.push({ kind: 'argument', name: only.name, value: startValue(data, only.name, only.node) });
  }
  return out;
}

/** A thing picker's choices: the mod's own first (by name), then the game's (in words). */
export function thingChoices(
  data: CommandData,
  project: Project | null,
  registry: string,
  current: string,
): Choice[] {
  const out: Choice[] = [];
  const seen = new Set<string>();
  const add = (value: string, words: string) => {
    if (value === '' || seen.has(value)) return;
    seen.add(value);
    out.push({ value, words });
  };
  const elements = project?.namespaces.flatMap((namespace) => namespace.elements) ?? [];
  const kinds = OWN_KINDS[registry] ?? [];
  for (const element of elements) {
    if (kinds.includes(element.kind)) add(element.id, displayNameOf(element));
  }
  if (registry === 'objective' || registry === 'team') {
    const ids = project === null ? {} : mcfunctionProjectIds(project);
    for (const name of ids[registry] ?? []) add(name, name);
  }
  const vanilla = [...(data.registries[registry] ?? [])].sort();
  for (const id of vanilla) add(id, wordsOfId(id));
  if (current !== '' && !seen.has(current) && !seen.has(current.replace(/^minecraft:/, ''))) {
    out.unshift({ value: current, words: wordsOfId(current.replace(/[[{].*$/s, '')) });
  }
  return out;
}

/** One select with a label. */
function SelectRow(props: {
  label: string;
  value: string;
  choices: readonly Choice[];
  testId: string;
  empty?: string;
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
        {props.empty !== undefined && <option value="">{props.empty}</option>}
        {props.choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.words}
          </option>
        ))}
      </select>
    </div>
  );
}

/** One text field with a label, committed when it loses focus or on Enter. */
function TextRow(props: {
  label: string;
  value: string;
  testId: string;
  type?: 'text' | 'number';
  min?: number;
  max?: number;
  step?: number;
  onCommit(value: string): void;
}) {
  const id = useId();
  const [text, setText] = useState(props.value);
  useEffect(() => setText(props.value), [props.value]);
  const commit = () => {
    if (text !== props.value) props.onCommit(text);
  };
  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-xs">
      <label htmlFor={id} className="text-muted">
        {props.label}
      </label>
      <input
        id={id}
        type={props.type ?? 'text'}
        className={inputClass}
        data-testid={props.testId}
        value={text}
        {...(props.min === undefined ? {} : { min: props.min })}
        {...(props.max === undefined ? {} : { max: props.max })}
        {...(props.step === undefined ? {} : { step: props.step })}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
      />
    </div>
  );
}

/** The picker of one argument step. */
function ArgumentField(props: {
  picker: ArgumentPicker;
  value: string;
  data: CommandData;
  project: Project | null;
  testId: string;
  onCommit(value: string): void;
}) {
  const { picker, value, testId, onCommit } = props;
  switch (picker.kind) {
    case 'who': {
      const choices = whoChoices(picker);
      const known = choices.some((choice) => choice.value === value);
      return (
        <div className="flex flex-wrap items-end gap-2">
          <SelectRow
            label={picker.label}
            value={known ? value : 'name'}
            choices={[...choices, { value: 'name', words: 'A player by name' }]}
            testId={testId}
            onPick={(next) => onCommit(next === 'name' ? 'Steve' : next)}
          />
          {!known && (
            <TextRow
              label="Their name"
              value={value}
              testId={`${testId}-name`}
              onCommit={onCommit}
            />
          )}
        </div>
      );
    }
    case 'where':
    case 'where2': {
      const count = picker.kind === 'where' ? 3 : 2;
      const parts = value.split(/\s+/);
      const axes = picker.kind === 'where' ? ['X', 'Y', 'Z'] : ['First', 'Second'];
      return (
        <fieldset className="flex flex-col gap-1" data-testid={testId}>
          <legend className="text-muted text-xs">
            {picker.label} (~ is where it runs, ~1 is one block on)
          </legend>
          <div className="flex flex-wrap items-end gap-2">
            {axes.map((axis, at) => (
              <TextRow
                key={axis}
                label={axis}
                value={parts[at] ?? '~'}
                testId={`${testId}-${axis.toLowerCase()}`}
                onCommit={(text) => {
                  const next = Array.from({ length: count }, (_, i) => parts[i] ?? '~');
                  next[at] = text.trim() === '' ? '~' : text.trim();
                  onCommit(next.join(' '));
                }}
              />
            ))}
          </div>
        </fieldset>
      );
    }
    case 'number':
      return (
        <TextRow
          label={picker.label}
          value={value}
          type="number"
          {...(picker.min === undefined ? {} : { min: picker.min })}
          {...(picker.max === undefined ? {} : { max: picker.max })}
          step={picker.integer === true ? 1 : 0.1}
          testId={testId}
          onCommit={(text) => onCommit(text.trim() === '' ? '0' : text.trim())}
        />
      );
    case 'yes-no':
      return (
        <SelectRow
          label={picker.label}
          value={value}
          choices={[
            { value: 'true', words: 'Yes' },
            { value: 'false', words: 'No' },
          ]}
          testId={testId}
          onPick={onCommit}
        />
      );
    case 'game-mode':
      return (
        <SelectRow
          label={picker.label}
          value={value}
          choices={GAME_MODES}
          testId={testId}
          onPick={onCommit}
        />
      );
    case 'thing': {
      const registry = picker.registry ?? '';
      const choices = thingChoices(props.data, props.project, registry, value);
      return (
        <SelectRow
          label={picker.label}
          value={value}
          choices={choices}
          empty="Pick…"
          testId={testId}
          onPick={onCommit}
        />
      );
    }
    case 'text': {
      const plain = picker.component === true ? plainOfComponent(value) : value;
      return (
        <TextRow
          label={picker.label}
          value={plain ?? value}
          testId={testId}
          onCommit={(text) =>
            onCommit(
              picker.component === true && plain !== undefined ? componentOfPlain(text) : text,
            )
          }
        />
      );
    }
    case 'word':
      return (
        <TextRow
          label={picker.label}
          value={value}
          testId={testId}
          onCommit={(text) => onCommit(text.trim())}
        />
      );
  }
}

/** The command builder; see the module comment. */
export function CommandBuilder(props: CommandBuilderProps) {
  const { value, onChange, targetId, project, testId } = props;
  const sources = props.sources ?? APP_COMMAND_SOURCES;
  const [data, setData] = useState<CommandData | null | undefined>(undefined);
  const [mark, setMark] = useState<TryItMark | null>(null);
  const [problems, setProblems] = useState<readonly McfunctionProblem[]>([]);

  useEffect(() => {
    let live = true;
    setData(undefined);
    void sources.load(targetId).then((loaded) => {
      if (live) setData(loaded);
    });
    return () => {
      live = false;
    };
  }, [sources, targetId]);

  const line = value.trim().replace(/^\/+/, '');
  const read = useMemo(() => (data ? readLine(data.tree, line) : null), [data, line]);
  // A line the tree reads (finished or not) is shown as its steps; any other is the user's own text.
  const steps = read?.whole === true ? read.steps : null;

  // Try it's mark and the checker follow the line.
  useEffect(() => {
    let live = true;
    if (line === '') {
      setMark(null);
      setProblems([]);
      return undefined;
    }
    void sources.tryIt(line).then(
      (next) => live && setMark(next),
      () => live && setMark(null),
    );
    const timer = setTimeout(() => {
      const ids = project === null ? {} : mcfunctionProjectIds(project);
      void sources.check(targetId, line, ids).then(
        (found) => live && setProblems(found),
        () => live && setProblems([]),
      );
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [sources, targetId, line, project]);

  const commit = (next: readonly CommandStep[]) => {
    if (data) onChange(lineOf(extendSteps(data, next)));
  };

  const rootChoices = useMemo<Choice[]>(() => {
    if (!data) return [];
    const names = Object.keys(data.tree.children ?? {});
    const first = names.filter((name) => COMMAND_WORDS[name] !== undefined);
    const rest = names.filter((name) => COMMAND_WORDS[name] === undefined).sort();
    return [
      ...first.sort().map((name) => ({ value: name, words: `${COMMAND_WORDS[name]} (${name})` })),
      ...rest.map((name) => ({ value: name, words: name })),
    ];
  }, [data]);

  const label = props.label ?? 'Command';
  return (
    <section
      aria-label={label}
      className="flex flex-col gap-2 rounded border border-border p-2"
      data-testid={testId}
    >
      {data === undefined && (
        <p className="text-muted text-xs">Reading this Minecraft version’s commands…</p>
      )}
      {data === null && (
        <p className="text-muted text-xs">
          This Minecraft version’s commands cannot be read here: write the command under More
          options.
        </p>
      )}
      {data && steps !== null && (
        <StepFields
          data={data}
          steps={steps}
          project={project}
          testId={testId}
          rootChoices={rootChoices}
          label={label}
          onSteps={commit}
        />
      )}
      {data && steps === null && (
        <p className="text-muted text-xs" data-testid={`${testId}-own`}>
          This command is written by hand. Change it under More options.
        </p>
      )}
      <div className="flex flex-col gap-0.5 text-xs">
        <span className="text-muted">The command</span>
        <code
          className="break-all rounded bg-bg px-1 py-0.5 font-mono"
          data-testid={`${testId}-line`}
        >
          {line === '' ? '(none yet)' : line}
        </code>
      </div>
      <p className="text-sm" data-testid={`${testId}-sentence`}>
        {commandSentence(line)}
      </p>
      {mark !== null && (
        <p
          className="text-muted text-xs"
          data-testid={`${testId}-tryit`}
          data-runs={mark.runs ? 'true' : 'false'}
        >
          {mark.runs
            ? 'Try it runs this in the app.'
            : `Try it does not run this; it runs in Minecraft.${mark.why === undefined ? '' : ` ${mark.why}`}`}
        </p>
      )}
      {problems.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-xs" data-testid={`${testId}-problems`}>
          {problems.map((problem, at) => (
            <li key={at} className={problem.severity === 'error' ? 'text-error' : 'text-muted'}>
              {problem.message}
            </li>
          ))}
        </ul>
      )}
      <InMore fallbackKey={`${testId}-more`}>
        <TextRow
          label="Write it myself"
          value={line}
          testId={`${testId}-raw`}
          onCommit={(text) => onChange(text.trim().replace(/^\/+/, ''))}
        />
      </InMore>
    </section>
  );
}

/** The command's picker and one picker per step, then what may come next. */
function StepFields(props: {
  data: CommandData;
  steps: readonly CommandStep[];
  project: Project | null;
  testId: string;
  rootChoices: readonly Choice[];
  label: string;
  onSteps(steps: readonly CommandStep[]): void;
}) {
  const { data, steps, testId, onSteps } = props;
  const { nodes } = walk(data.tree, steps);
  const next = nextChoices(data.tree, steps);
  const first = steps[0];
  const nextChoicesList: Choice[] = [
    ...next.literals.map((word) => ({ value: `literal:${word}`, words: word })),
    ...next.arguments.map((arg) => ({
      value: `argument:${arg.name}`,
      words: argumentPicker(arg.name, arg.node).label,
    })),
  ];
  return (
    <div className="flex flex-wrap items-end gap-2">
      <SelectRow
        label={props.label}
        value={first?.kind === 'literal' ? first.name : ''}
        choices={props.rootChoices}
        empty="Pick a command…"
        testId={`${testId}-command`}
        onPick={(name) => onSteps(name === '' ? [] : [{ kind: 'literal', name }])}
      />
      {steps.slice(1).map((step, offset) => {
        const at = offset + 1;
        const node = nodes[at];
        const before = steps.slice(0, at);
        const fieldId = `${testId}-step-${at}`;
        if (step.kind === 'literal') {
          const options = nextChoices(data.tree, before);
          return (
            <SelectRow
              key={`${at}-${step.name}`}
              label="Then"
              value={step.name}
              choices={options.literals.map((word) => ({ value: word, words: word }))}
              testId={fieldId}
              onPick={(word) => onSteps([...before, { kind: 'literal', name: word }])}
            />
          );
        }
        if (node === undefined) return null;
        return (
          <ArgumentField
            key={`${at}-${step.name}`}
            picker={argumentPicker(step.name, node)}
            value={step.value}
            data={data}
            project={props.project}
            testId={fieldId}
            onCommit={(value) =>
              onSteps(
                steps.map((other, index) =>
                  index === at ? { kind: 'argument', name: step.name, value } : other,
                ),
              )
            }
          />
        );
      })}
      {steps.length > 0 && nextChoicesList.length > 0 && (
        <SelectRow
          label={next.canEnd ? 'Add more (it can end here)' : 'Next'}
          value=""
          choices={nextChoicesList}
          empty={next.canEnd ? 'Nothing more' : 'Pick…'}
          testId={`${testId}-next`}
          onPick={(picked) => {
            if (picked === '') return;
            const [kind, name] = picked.split(':') as ['literal' | 'argument', string];
            if (kind === 'literal') {
              onSteps([...steps, { kind: 'literal', name }]);
              return;
            }
            const arg = next.arguments.find((entry) => entry.name === name);
            if (arg === undefined) return;
            onSteps([
              ...steps,
              { kind: 'argument', name, value: startValue(data, name, arg.node) },
            ]);
          }}
        />
      )}
    </div>
  );
}
