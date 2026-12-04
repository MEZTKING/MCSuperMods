/**
 * Story Studio (ADR 0132 D4; B742) for `msm:story`, loaded lazily by `./studios.tsx` once the
 * games plugin lists the kind (`STORY_KIND_LISTED`): the steps as a chart (each step's sentence,
 * "after" as arrows, hidden steps dashed) with the step being played lit, and beside it **What
 * the player sees** (the advancements tab as the game sends it, K30, and the step's lines as the
 * dialog view draws them); a play-through runs headless 120 ms after an edit and both follow it
 * (`story/`). Then the start and the tab, the people, and each step's when and then in plain
 * words with **More options**, and **Play from here**, which opens Try it with the steps before
 * granted.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { readStory } from '@msm/plugin-games';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buttonClass } from '../../components/ui/Button';
import { LiveViewFrame } from '../../liveviews/frame/LiveViewFrame';
import { useTryItStore } from '../../tryit/tryit-store';
import type { StudioProps } from '../types';
import { Section } from '../worldgen/parts';
import { gameParts } from './game-sections/fields';
import { GamesStudioShell } from './shell';
import { StepLines, stepOf, TabSeen } from './story/PlayerView';
import { playFromHereLines } from './story/play-from-here';
import { type StepMark, StoryChart } from './story/StoryChart';
import { PeopleSection, StartSection, StepsSection } from './story/StorySections';
import type { StoryPlay } from './story/story-play';
import { chartOf } from './story/story-words';
import { useStoryPlay } from './story/use-story-play';

/** Each step's mark at the play-through's picture `lit`. */
export function marksAt(play: StoryPlay | null, lit: number): Map<string, StepMark> {
  const marks = new Map<string, StepMark>();
  if (play === null) return marks;
  play.frames.forEach((frame, at) => {
    if (at < lit) marks.set(frame.stepId, 'done');
    else if (at === lit) marks.set(frame.stepId, frame.granted ? 'lit' : 'stuck');
  });
  return marks;
}

/** The Story Studio. */
export default function StoryStudio(props: StudioProps) {
  const parts = gameParts(props);
  const data = props.element.data as Json;
  const model = useMemo(() => readStory(data), [data]);
  const chart = useMemo(() => chartOf(model, props.project), [model, props.project]);
  const live = useStoryPlay(props.project, props.element, props.target);
  const [wanted, setWanted] = useState(0);
  const play = live.play;
  const frames = play?.frames ?? [];
  const lit = Math.min(wanted, Math.max(0, frames.length - 1));
  const frame = frames[lit];
  const marks = useMemo(() => marksAt(play, lit), [play, lit]);
  const step = stepOf(data, frame?.stepId);

  const playFrom = (stepId: string): void => {
    useTryItStore.getState().play({
      kind: 'story',
      lines: playFromHereLines(props.element.id, data, stepId),
    });
  };

  const notes = [
    'Played here as one player who does each step in turn; talking, places, items and kills are done for them.',
    ...(play?.onlyInMinecraft.length
      ? ['Some lines run only in Minecraft; they are left out here.']
      : []),
  ];

  return (
    <GamesStudioShell studio={props} label="Story Studio" testId="story">
      <Section title="The steps" testId="story-chart">
        <LiveViewFrame title="The story played through" fidelity="about_right" notes={notes}>
          <div className="flex min-w-0 flex-col gap-2">
            <StoryChart
              steps={chart}
              marks={marks}
              onPick={(id) => {
                const at = frames.findIndex((one) => one.stepId === id);
                if (at >= 0) setWanted(at);
              }}
            />
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                className={buttonClass}
                data-testid="story-play-back"
                disabled={lit <= 0}
                onClick={() => setWanted(Math.max(0, lit - 1))}
              >
                <ChevronLeft size={14} aria-hidden />
                Step before
              </button>
              <button
                type="button"
                className={buttonClass}
                data-testid="story-play-next"
                disabled={lit >= frames.length - 1}
                onClick={() => setWanted(lit + 1)}
              >
                Next step
                <ChevronRight size={14} aria-hidden />
              </button>
              <span data-testid="story-play-status" aria-live="polite">
                {playStatus(live.error, play, frame, model)}
              </span>
            </div>
          </div>
        </LiveViewFrame>
      </Section>
      <Section title="What the player sees" testId="story-player-view">
        <div className="flex flex-col gap-3">
          {play !== null && (
            <TabSeen play={play} storyId={props.element.id} data={data} frame={frame} />
          )}
          <StepLines
            project={props.project}
            storyId={props.element.id}
            data={data}
            step={step}
            frame={frame}
          />
        </div>
      </Section>
      <StartSection parts={parts} storyId={props.element.id} />
      <PeopleSection parts={parts} />
      <StepsSection parts={parts} onPlayFrom={playFrom} />
    </GamesStudioShell>
  );
}

/** The line under the chart: which step is being played, or why the story stops. */
function playStatus(
  error: string | null,
  play: StoryPlay | null,
  frame: StoryPlay['frames'][number] | undefined,
  model: ReturnType<typeof readStory>,
): string {
  if (error !== null) return 'The story could not be played here.';
  if (play === null) return 'Playing the story…';
  if (!play.started) return 'The story did not start here.';
  if (frame === undefined) return 'The story has no step a player can finish.';
  const title = model.steps.find((one) => one.id === frame.stepId)?.title ?? 'A step';
  if (!frame.granted) return `Stops at “${title}”: ${frame.why ?? ''}`;
  return `Playing “${title}”: done.`;
}
