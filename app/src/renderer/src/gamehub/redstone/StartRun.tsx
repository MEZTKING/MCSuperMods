/**
 * **Try how it starts** (plan brief B908, F9): the lazy chunk that runs a command block chain's
 * building, or the lobby's start button, on the signal engine ({@link StartRunModel}, over B906's
 * `RedstoneRun`). It plays 20 ticks a second (**Pause**, **Step one tick**, **Start again**),
 * lists the levers, buttons and plates to use, and lights the chain's blocks for a moment each
 * time a signal reaches its first block. The commands run in Try it, not here.
 *
 * Test ids (`<id>` is the `testId` prop): `<id>` (the run), `<id>-use-<x>-<y>-<z>`, `<id>-play`,
 * `<id>-step`, `<id>-restart`, `<id>-status`, `<id>-block-<n>` (with `data-lit`), `<id>-tick`,
 * `<id>-said`.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { RedstoneFacts } from '@msm/plugin-api';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import {
  fitsTheArea,
  type Pos,
  templateBlocksOf,
  tooBigSentence,
} from '../../studios/structures/redstone-model';
import { posId, StartRunModel } from './start-run';

/** Props of {@link StartRun}. */
export interface StartRunProps {
  readonly facts: RedstoneFacts;
  /** The building's data. */
  readonly data: unknown;
  /** The command block the signal starts. */
  readonly watch: Pos;
  /** The words of the chain's blocks, in running order (lit together). */
  readonly blocks: readonly string[];
  readonly project?: Project;
  readonly testId: string;
  /** Whether it plays by itself (default `true`; tests step it). */
  readonly autoPlay?: boolean;
}

const TICK_MS = 50;

/** The run; see the module comment. */
export default function StartRun(props: StartRunProps) {
  const { facts, data, watch, project, testId } = props;
  const size = templateBlocksOf(data).size;
  const modelRef = useRef<StartRunModel | null>(null);
  const [, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((n) => n + 1), []);
  const [playing, setPlaying] = useState(props.autoPlay ?? true);
  const fits = fitsTheArea(size);

  const build = useCallback(() => {
    modelRef.current = new StartRunModel({
      facts,
      data,
      watch,
      ...(project === undefined ? {} : { project }),
    });
    bump();
  }, [facts, data, watch, project, bump]);

  useEffect(() => {
    if (fits) build();
  }, [build, fits]);

  useEffect(() => {
    if (!playing || !fits) return;
    const timer = setInterval(() => {
      modelRef.current?.step();
      bump();
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [playing, fits, bump]);

  if (!fits) {
    return (
      <p className="text-muted text-sm" data-testid={`${testId}-too-big`}>
        {tooBigSentence(size)}
      </p>
    );
  }
  const model = modelRef.current;
  if (model === null) return <p className="text-muted text-sm">Placing the building…</p>;
  const uses = model.uses();
  return (
    <section
      aria-label="How it starts, running"
      className="flex flex-col gap-2 rounded border border-border p-2 text-sm"
      data-testid={testId}
    >
      <ol aria-label="The blocks in the order they run" className="flex flex-wrap gap-1">
        {props.blocks.map((words, n) => (
          <li
            key={`${n}-${words}`}
            className={`rounded border px-1.5 py-0.5 text-xs ${
              model.lit ? 'border-accent bg-accent/20 font-semibold' : 'border-border'
            }`}
            data-testid={`${testId}-block-${n}`}
            data-lit={model.lit ? 'true' : 'false'}
          >
            {words}
            {model.lit ? ': runs' : ''}
          </li>
        ))}
      </ol>
      <p data-testid={`${testId}-status`}>{model.sentence()}</p>
      {uses.length > 0 && (
        <ul aria-label="Things you can use" className="flex flex-wrap gap-1">
          {uses.map((one) => (
            <li key={posId(one.pos)}>
              <Button
                className="text-xs"
                data-testid={`${testId}-use-${posId(one.pos)}`}
                aria-pressed={one.use === 'press' ? undefined : one.on}
                onClick={() => {
                  if (model.use(one.pos)) bump();
                }}
              >
                {one.words}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button data-testid={`${testId}-play`} onClick={() => setPlaying((before) => !before)}>
          {playing ? 'Pause' : 'Play'}
        </Button>
        <Button
          data-testid={`${testId}-step`}
          onClick={() => {
            setPlaying(false);
            model.step();
            bump();
          }}
        >
          Step one tick
        </Button>
        <Button data-testid={`${testId}-restart`} onClick={build}>
          Start again
        </Button>
        <span className="ml-auto text-muted text-xs" data-testid={`${testId}-tick`}>
          Tick {model.ticks}
        </span>
      </div>
      <p className="text-muted text-xs">
        The commands run when you play it in Try it or in Minecraft; here the chain lights up when
        the signal reaches it.
      </p>
      {model.said.length > 0 && (
        <ul data-testid={`${testId}-said`} className="flex flex-col text-muted text-xs">
          {model.said.map((what) => (
            <li key={what}>Only in Minecraft: {what.replace(/\s*\([^)]*\)/g, '')}.</li>
          ))}
        </ul>
      )}
    </section>
  );
}
