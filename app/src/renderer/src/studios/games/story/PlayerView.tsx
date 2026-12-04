/**
 * **What the player sees** (B742, K30): the story's tab of the advancements screen as the game
 * sends it at the step the play-through is at (a step shown once it, its parent or its
 * grandparent is done; a hidden step only once done; no tab before the story starts; `shownInTab`
 * of `@msm/sim`), laid out as the advancement tab view of ADR 0120 lays a tab out (`layoutTab`),
 * and the step's lines: the person's lines in the notice dialog as the dialog view draws it, a
 * dialog the step opens, and the lines said in the chat.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import {
  personDialog,
  readStory,
  type StoryStepModel,
  stepsById,
  storyNames,
} from '@msm/plugin-games';
import { shownInTab, type TabNode } from '@msm/sim';
import { useMemo } from 'react';
import {
  type AdvancementNode,
  layoutTab,
  readAdvancement,
} from '../../../liveviews/data/advancement/tree-layout';
import DialogScreen from '../../../liveviews/data/dialog/DialogScreen';
import { NOT_SET_UP_VANILLA_DATA } from '../../../liveviews/vanilla-data';
import { DEFAULT_PREFS } from '../../../liveviews/view-prefs';
import { elementsOf } from '../games-model';
import type { StoryFrame, StoryPlay } from './story-play';

/** A tab's cell, in pixels. */
const CELL_X = 150;
const CELL_Y = 40;
const BOX_W = 132;
const BOX_H = 30;

/** A component's plain text (a string, or the `text` of a component). */
function plainText(value: Json | undefined): string {
  if (typeof value === 'string') return value;
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const text = (value as { text?: Json }).text;
    return typeof text === 'string' ? text : '';
  }
  return '';
}

/** The story's advancements read from the lowered files (the root and the steps). */
function storyNodes(play: StoryPlay, storyId: string, data: Json): AdvancementNode[] {
  const names = storyNames(storyId);
  const ids = [names.root, ...readStory(data).steps.map((step) => names.step(step.id))];
  return ids.map((id) => {
    const [namespace, path] = id.split(':') as [string, string];
    const file = play.files.get(`data/${namespace}/advancement/${path}.json`);
    let json: Json | undefined;
    try {
      json = typeof file === 'string' ? (JSON.parse(file) as Json) : undefined;
    } catch {
      json = undefined;
    }
    return readAdvancement(id, json, 'project');
  });
}

/** The tab as the player's screen gets it after `frame` (all hidden before the start). */
export function TabSeen(props: {
  play: StoryPlay;
  storyId: string;
  data: Json;
  frame: StoryFrame | undefined;
}) {
  const { play, storyId, data, frame } = props;
  const names = storyNames(storyId);
  const nodes = useMemo(() => storyNodes(play, storyId, data), [play, storyId, data]);
  const done = useMemo(
    () => new Set(frame?.done ?? (play.started ? [names.root] : [])),
    [frame, play, names.root],
  );
  const shown = useMemo(
    () =>
      shownInTab(
        nodes.map(
          (node): TabNode => ({
            id: node.id,
            parent: node.parent ?? undefined,
            hidden: node.display?.hidden === true,
          }),
        ),
        done,
      ),
    [nodes, done],
  );
  const layout = useMemo(() => {
    const map = new Map(
      nodes.map((node) => [node.id, shown.has(node.id) ? node : { ...node, display: null }]),
    );
    return shown.has(names.root) ? layoutTab(map, names.root, () => 0) : null;
  }, [nodes, shown, names.root]);
  if (layout === null) {
    return (
      <p className="text-muted text-xs" data-testid="story-tab-none">
        No tab yet: the story’s tab appears once a player has started it.
      </p>
    );
  }
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const at = new Map(layout.nodes.map((node) => [node.id, node]));
  const width = layout.columns * CELL_X;
  const height = Math.max(1, layout.rows) * CELL_Y;
  return (
    <div className="overflow-x-auto rounded border border-border bg-bg p-2" data-testid="story-tab">
      <div className="relative" style={{ width, height }}>
        <svg className="absolute inset-0 text-muted" width={width} height={height} aria-hidden>
          {layout.edges.map((edge) => {
            const from = at.get(edge.from);
            const to = at.get(edge.to);
            if (from === undefined || to === undefined) return null;
            const x1 = from.x * CELL_X + BOX_W;
            const y1 = from.y * CELL_Y + BOX_H / 2;
            const x2 = to.x * CELL_X;
            const y2 = to.y * CELL_Y + BOX_H / 2;
            const mid = (x1 + x2) / 2;
            return (
              <path
                key={`${edge.from}-${edge.to}`}
                d={`M${x1},${y1} H${mid} V${y2} H${x2}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
            );
          })}
        </svg>
        {layout.nodes.map((placed) => {
          const node = byId.get(placed.id);
          const isDone = done.has(placed.id);
          return (
            <div
              key={placed.id}
              data-testid="story-tab-step"
              data-advancement={placed.id}
              data-done={isDone ? 'true' : 'false'}
              className={`absolute truncate rounded border px-1.5 py-1 text-xs ${
                isDone ? 'border-accent bg-accent/15' : 'border-border bg-bg text-muted'
              }`}
              style={{ left: placed.x * CELL_X, top: placed.y * CELL_Y, width: BOX_W }}
            >
              {plainText(node?.display?.title)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The lines of the step `step`: the person's dialog, a dialog it opens, and the chat. */
export function StepLines(props: {
  project: Project;
  storyId: string;
  data: Json;
  step: StoryStepModel | undefined;
  frame: StoryFrame | undefined;
}) {
  const { project, storyId, step, frame } = props;
  const model = useMemo(() => readStory(props.data), [props.data]);
  const dialog = useMemo((): Element | undefined => {
    if (step === undefined) return undefined;
    if (step.when.type === 'talks_to') {
      const personId = step.when.person;
      const person = model.people.find((one) => one.id === personId);
      if (person === undefined || person.lines.length === 0) return undefined;
      return {
        formatVersion: 1,
        id: `${storyId}_${person.id}` as ResourceLocation,
        kind: 'minecraft:dialog',
        data: personDialog(person),
        meta: { createdAt: '2026-12-04T00:00:00.000Z' },
      };
    }
    const opens = step.does.find((does) => does.type === 'dialog');
    if (opens?.type !== 'dialog') return undefined;
    return elementsOf(project, 'minecraft:dialog').find((one) => one.id === opens.dialog);
  }, [step, model, storyId, project]);
  if (step === undefined) {
    return (
      <p className="text-muted text-xs" data-testid="story-lines-none">
        Pick a step in the chart to see its lines.
      </p>
    );
  }
  const chat = frame?.lines ?? [];
  return (
    <div className="flex flex-col gap-2" data-testid="story-lines">
      {dialog !== undefined && (
        <div data-testid="story-lines-dialog">
          <DialogScreen
            project={project}
            element={dialog}
            vanilla={NOT_SET_UP_VANILLA_DATA}
            vanillaAssets={null}
            preferences={DEFAULT_PREFS}
            onPreferences={() => undefined}
            onSetup={() => undefined}
          />
        </div>
      )}
      {chat.length > 0 ? (
        <ul className="flex flex-col gap-0.5 font-mono text-xs" data-testid="story-lines-chat">
          {chat.map((line, at) => (
            <li key={`${at}-${line}`}>{line}</li>
          ))}
        </ul>
      ) : (
        dialog === undefined && (
          <p className="text-muted text-xs" data-testid="story-lines-quiet">
            This step shows no lines.
          </p>
        )
      )}
    </div>
  );
}

/** The step of `model` with `id`. */
export function stepOf(data: Json, id: string | undefined): StoryStepModel | undefined {
  return id === undefined ? undefined : stepsById(readStory(data)).get(id);
}
