/**
 * A contraption's detail in the Redstone showroom (plan brief B907, F5 and F6): the contraption
 * running large, its steps played once from the start; **Pause**, **Step one tick**, **Run it
 * again** and **Slower**; **Signal strength** writes each piece of dust's number (on by default,
 * as in Try it, F7); the user presses its levers, buttons and plates in the picture or from
 * **Things you can use**; each part's explanation shows when it is pointed at in the picture or
 * focused in **Its parts**; What happened in plain lines; then the three buttons: **Put it in a
 * building**, and **Use this in my map** and **Open in Try it** when the host passes them.
 *
 * Test ids: `redstone-detail`, `redstone-detail-view`, `redstone-detail-play`,
 * `redstone-detail-step`, `redstone-detail-again`, `redstone-detail-slower`,
 * `redstone-detail-numbers`, `redstone-detail-tick`, `redstone-detail-uses` with
 * `redstone-use-<x>-<y>-<z>`, `redstone-detail-parts` with `redstone-part-<x>-<y>-<z>`,
 * `redstone-detail-pointed`, `redstone-detail-lines`, `redstone-detail-said`,
 * `redstone-detail-place`, `redstone-detail-put`, `redstone-detail-map`, `redstone-detail-tryit`,
 * `redstone-back`, and the hidden readout `redstone-detail-state` (JSON: `tick`, `blocks` by
 * `"x,y,z"` as `id[props]`, `strengths`).
 *
 * @packageDocumentation
 */

import type { ExampleProject, RedstoneFacts, Target } from '@msm/plugin-api';
import { ArrowLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../components/ui/Button';
import { formatBlockState } from '../preview/structure';
import { type Pos, posKey } from '../studios/structures/redstone-model';
import { PLACE_SENSITIVE_LABEL, PLACE_SENSITIVE_SENTENCE } from './ContraptionCard';
import { ContraptionPicture } from './ContraptionPicture';
import { blockName, type ContraptionRun, type UsablePart } from './contraption-run';
import { pictureOf, useContraptionRun, useContraptionTemplate } from './use-contraption';

/** Props of {@link ContraptionDetail}. */
export interface ContraptionDetailProps {
  readonly example: ExampleProject;
  readonly target: Target;
  readonly placeSensitive: boolean;
  /** Plays 5 ticks a second instead of 20. */
  readonly slower: boolean;
  readonly onSlower: (slower: boolean) => void;
  readonly onBack: () => void;
  readonly onPut: () => void;
  /** **Use this in my map**: shown only when given. */
  readonly onUseInMap?: () => void;
  /** **Open in Try it**: shown only when given. */
  readonly onOpenInTryIt?: () => void;
  /** Test hook: whether it plays by itself at first (default `true`). */
  readonly autoPlay?: boolean;
}

/** The words of a thing the user can use, with its state now. */
function useWords(run: ContraptionRun, part: UsablePart): string {
  const name = part.name.toLowerCase();
  if (part.use === 'stand')
    return run.standsOn(part.pos) ? `Step off the ${name}` : `Stand on the ${name}`;
  const state = run.stateAt(part.pos);
  if (state?.name === 'minecraft:lever') {
    return `Switch the ${name} (${state.properties.powered === 'true' ? 'on' : 'off'})`;
  }
  if (state?.name.endsWith('_button') === true) return `Press the ${name}`;
  return `Use the ${name}`;
}

/** The detail (see the file's comment). */
export function ContraptionDetail(props: ContraptionDetailProps) {
  const { example, target } = props;
  const entry = example.showroom;
  const { contraption, error } = useContraptionTemplate(example, target);
  const [playing, setPlaying] = useState(props.autoPlay ?? true);
  const [numbers, setNumbers] = useState(true);
  const [pointed, setPointed] = useState<Pos | null>(null);
  const hook = useContraptionRun({
    facts: target.redstone as RedstoneFacts | undefined,
    contraption,
    example,
    playing,
    slower: props.slower,
  });
  const { run, version } = hook;
  // `version` changes on every tick and use: the readout follows the run, mutated in place.
  const readout = useMemo(() => {
    if (run === null) return '{}';
    const blocks: Record<string, string> = {};
    const strengths: Record<string, number> = {};
    for (const block of run.blocks()) {
      if (block.pos[1] === 0 && block.state.name === 'minecraft:smooth_stone') continue;
      blocks[posKey(block.pos)] = formatBlockState(block.state);
      const strength = run.strengthAt(block.pos);
      if (strength > 0) strengths[posKey(block.pos)] = strength;
    }
    return JSON.stringify({ tick: run.tick, blocks, strengths });
  }, [run, version]);

  const pointedPart = pointed === null || run === null ? undefined : run.partAt(pointed);
  const pointedState = pointed === null || run === null ? null : run.stateAt(pointed);
  const pointedWords =
    pointedPart !== undefined
      ? `${pointedPart.name}: ${pointedPart.explanation}`
      : pointedState !== null && pointedState !== undefined
        ? blockName(pointedState.name)
        : null;
  const usable = run?.usable() ?? [];

  return (
    <>
      <section
        aria-label={example.title}
        className="flex flex-col gap-3"
        data-testid="redstone-detail"
      >
        <div>
          <Button data-testid="redstone-back" onClick={props.onBack}>
            <ArrowLeft size={14} aria-hidden />
            All contraptions
          </Button>
        </div>
        <header className="flex flex-col gap-1">
          <h2 className="font-semibold text-lg">{example.title}</h2>
          <p className="text-sm">{entry?.sentence ?? example.description}</p>
          {props.placeSensitive && (
            <p className="text-warning text-sm" data-testid="redstone-detail-place">
              {PLACE_SENSITIVE_LABEL}. {PLACE_SENSITIVE_SENTENCE}
            </p>
          )}
        </header>
        {error !== null && (
          <p className="text-danger text-sm">This contraption could not be built here: {error}</p>
        )}
        {run === null ? (
          error === null && <p className="text-muted text-sm">Building the contraption…</p>
        ) : (
          <div className="flex flex-wrap gap-4">
            <div className="flex min-w-72 flex-[2] flex-col gap-2">
              <div className="aspect-[4/3] max-h-[60vh] w-full overflow-hidden rounded border border-border bg-[#20242a]">
                <ContraptionPicture
                  {...pictureOf(run)}
                  numbers={numbers}
                  pointed={pointed === null ? null : posKey(pointed)}
                  onPoint={setPointed}
                  onUse={(pos) => hook.use(pos)}
                  label={`${example.title}, running. Press a lever, button or plate in the picture or in the list beside it.`}
                  testId="redstone-detail-view"
                />
              </div>
              <p
                id="redstone-detail-pointed"
                className="min-h-5 text-sm"
                aria-live="polite"
                data-testid="redstone-detail-pointed"
              >
                {pointedWords ?? 'Point at a part to see what it does.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Button
                  data-testid="redstone-detail-play"
                  onClick={() => setPlaying((before) => !before)}
                >
                  {playing ? 'Pause' : 'Play'}
                </Button>
                <Button
                  data-testid="redstone-detail-step"
                  onClick={() => {
                    setPlaying(false);
                    hook.step();
                  }}
                >
                  Step one tick
                </Button>
                <Button
                  data-testid="redstone-detail-again"
                  onClick={() => {
                    hook.restart();
                    setPlaying(true);
                  }}
                >
                  Run it again
                </Button>
                <Button
                  data-testid="redstone-detail-slower"
                  aria-pressed={props.slower}
                  onClick={() => props.onSlower(!props.slower)}
                >
                  Slower
                </Button>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    data-testid="redstone-detail-numbers"
                    checked={numbers}
                    onChange={(event) => setNumbers(event.target.checked)}
                  />
                  Signal strength
                </label>
                <span className="ml-auto text-muted" data-testid="redstone-detail-tick">
                  {run.tick < 0 ? 'Settling' : `Tick ${run.tick}`}
                  {props.slower ? ', 5 ticks a second' : ''}
                </span>
              </div>
            </div>
            <div className="flex min-w-60 flex-1 flex-col gap-3 text-sm">
              {usable.length > 0 && (
                <div className="flex flex-col gap-1">
                  <h3 className="font-semibold text-xs">Things you can use</h3>
                  <ul
                    aria-label="Things you can use"
                    data-testid="redstone-detail-uses"
                    className="flex flex-wrap gap-1"
                  >
                    {usable.map((part) => (
                      <li key={posKey(part.pos)}>
                        <Button
                          className="text-xs"
                          data-testid={`redstone-use-${part.pos.join('-')}`}
                          onClick={() => hook.use(part.pos)}
                          onFocus={() => setPointed(part.pos)}
                          onPointerEnter={() => setPointed(part.pos)}
                        >
                          {useWords(run, part)}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(entry?.parts.length ?? 0) > 0 && (
                <div className="flex flex-col gap-1">
                  <h3 className="font-semibold text-xs">Its parts</h3>
                  <ul
                    aria-label="Its parts"
                    data-testid="redstone-detail-parts"
                    className="flex flex-col gap-0.5"
                  >
                    {entry?.parts.map((part) => {
                      const pos = [...part.pos] as unknown as Pos;
                      const here = pointed !== null && posKey(pointed) === posKey(pos);
                      return (
                        <li key={posKey(pos)}>
                          <button
                            type="button"
                            className={`w-full cursor-default rounded px-1.5 py-0.5 text-left hover:bg-bg focus-visible:outline-2 focus-visible:outline-accent ${here ? 'bg-bg' : ''}`}
                            data-testid={`redstone-part-${part.pos.join('-')}`}
                            aria-describedby={here ? 'redstone-detail-pointed' : undefined}
                            onFocus={() => setPointed(pos)}
                            onPointerEnter={() => setPointed(pos)}
                            onClick={() => setPointed(pos)}
                          >
                            {part.name}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <div className="flex flex-col gap-1 text-xs">
                <h3 className="font-semibold">What happened</h3>
                <ol
                  aria-label="What happened"
                  data-testid="redstone-detail-lines"
                  className="flex flex-col"
                >
                  {run.lines.length === 0 ? (
                    <li className="text-muted">Nothing yet.</li>
                  ) : (
                    run.lines.slice(-8).map((line, index) => (
                      <li key={`${run.lines.length}-${index}`}>
                        {line.charAt(0).toUpperCase()}
                        {line.slice(1)}
                      </li>
                    ))
                  )}
                </ol>
                {run.said.length > 0 && (
                  <ul data-testid="redstone-detail-said" className="flex flex-col text-muted">
                    {run.said.map((what) => (
                      <li key={what}>Only in Minecraft: {what.replace(/\s*\([^)]*\)/g, '')}.</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2 border-border border-t pt-3">
          <Button className="border-accent" data-testid="redstone-detail-put" onClick={props.onPut}>
            Put it in a building
          </Button>
          {props.onUseInMap !== undefined && (
            <Button data-testid="redstone-detail-map" onClick={props.onUseInMap}>
              Use this in my map
            </Button>
          )}
          {props.onOpenInTryIt !== undefined && (
            <Button data-testid="redstone-detail-tryit" onClick={props.onOpenInTryIt}>
              Open in Try it
            </Button>
          )}
        </div>
      </section>
      <output hidden data-testid="redstone-detail-state">
        {readout}
      </output>
    </>
  );
}
