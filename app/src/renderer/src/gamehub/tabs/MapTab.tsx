/**
 * The hub's tab "Map" (ADR 0132; B734): the map maker as one checklist, from the world to Export
 * as a map ({@link mapSteps}). Every step says whether it is done, read from the mod, and its
 * buttons open the part that exists: a thing's Studio beside the list (the app's own form, as on
 * the list tabs), the new-thing dialog, the Story tab, or a handler of the host (a button whose
 * handler the host lacks is not shown).
 *
 * B908: **Redstone in your map** below the steps: the buildings that hold a contraption, counted
 * and listed with their parts ({@link redstoneInMap}), each opening its Studio (whose preview runs
 * its redstone, **Run its redstone**, B906), and **Add a contraption**, which opens the Redstone
 * showroom (the host's `onOpenShowroom`; hidden without it). Test ids: `game-hub-map-redstone`,
 * `game-hub-map-redstone-count`, `game-hub-map-redstone-row-<n>` (`-words`, `-open`),
 * `game-hub-map-add-contraption`.
 *
 * @packageDocumentation
 */

import { CircleCheck, CircleDashed, CirclePlay } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buttonClass } from '../../components/ui/Button';
import { useHubStore } from '../hub-store';
import {
  type MapButton,
  type MapOpen,
  type MapStep,
  mapProgress,
  mapSteps,
  redstoneInMap,
  visibleButtons,
} from '../map-steps';
import { useHub } from './shared/hub-context';
import { TabIntro } from './shared/TabIntro';

/** The "Map" tab. */
export function MapTab() {
  const hub = useHub();
  const steps = useMemo(() => mapSteps(hub.project, hub.game), [hub.project, hub.game]);
  const progress = mapProgress(steps);
  const target = hub.library?.target ?? null;
  const redstone = useMemo(() => redstoneInMap(hub.project, target), [hub.project, target]);
  // The thing a button of this tab opened: its Studio shows beside the list while selected.
  const [opened, setOpened] = useState<string | null>(null);
  const showing = opened !== null && hub.selectedId === opened;

  const run = (open: MapOpen): void => {
    switch (open.type) {
      case 'open':
        setOpened(open.elementId);
        hub.onOpen(open.elementId, open.pointer);
        return;
      case 'make':
        hub.onMakeNew(open.kind);
        return;
      case 'tab':
        useHubStore.getState().setTab(open.tab);
        return;
      case 'action':
        hub.actions[open.action]?.();
        return;
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="game-hub-tab-map-view">
      <TabIntro tab="map" />
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <div className="flex w-full shrink-0 flex-col gap-2 md:w-[28rem]">
          <p className="font-medium text-sm" data-testid="game-hub-map-progress">
            {`${progress.done} of ${progress.of} steps done`}
          </p>
          <ol className="flex flex-col gap-2" aria-label="Steps of making a map">
            {steps.map((step) => (
              <StepCard
                key={step.id}
                step={step}
                buttons={visibleButtons(step.buttons, hub.actions)}
                onRun={run}
              />
            ))}
          </ol>
          <section
            aria-labelledby="game-hub-map-redstone-title"
            className="flex flex-col gap-1.5 rounded border border-border p-2"
            data-testid="game-hub-map-redstone"
          >
            <h3 id="game-hub-map-redstone-title" className="font-semibold text-sm">
              Redstone in your map
            </h3>
            <p className="text-sm" data-testid="game-hub-map-redstone-count">
              {redstone.sentence}
            </p>
            {redstone.buildings.length > 0 && (
              <ul className="flex flex-col gap-1.5" aria-label="Buildings with redstone">
                {redstone.buildings.map((building, n) => (
                  <li
                    key={building.id}
                    className="flex flex-wrap items-center gap-2 text-sm"
                    data-testid={`game-hub-map-redstone-row-${n}`}
                  >
                    <b className="[overflow-wrap:anywhere]">{building.name}</b>
                    <span
                      className="text-muted text-xs"
                      data-testid={`game-hub-map-redstone-row-${n}-words`}
                    >
                      {building.words}
                    </span>
                    <button
                      type="button"
                      className={`${buttonClass} ml-auto text-xs`}
                      data-testid={`game-hub-map-redstone-row-${n}-open`}
                      onClick={() => run({ type: 'open', elementId: building.id, pointer: null })}
                    >
                      Open it
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {hub.actions.onOpenShowroom !== undefined && (
              <button
                type="button"
                className={`${buttonClass} self-start`}
                data-testid="game-hub-map-add-contraption"
                onClick={() => hub.actions.onOpenShowroom?.()}
              >
                Add a contraption
              </button>
            )}
          </section>
        </div>
        <div
          className="min-w-0 flex-1 rounded border border-border p-3"
          data-testid="game-hub-studio"
        >
          {showing ? (
            hub.studio
          ) : (
            <p className="text-muted text-sm" data-testid="game-hub-studio-empty">
              Press a step’s button to change that part here.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const STATE_WORDS: Readonly<Record<MapStep['state'], string>> = Object.freeze({
  done: 'Done',
  'to-do': 'Not done yet',
  ready: 'Ready',
  'not-ready': 'Not ready yet',
});

function StateIcon({ state }: { state: MapStep['state'] }) {
  if (state === 'done') return <CircleCheck size={16} aria-hidden className="text-accent" />;
  if (state === 'ready') return <CirclePlay size={16} aria-hidden className="text-accent" />;
  return <CircleDashed size={16} aria-hidden className="text-muted" />;
}

/** One step: its number, title, state, why, buttons and parts. */
function StepCard(props: {
  step: MapStep;
  buttons: readonly MapButton[];
  onRun(open: MapOpen): void;
}) {
  const { step } = props;
  const hub = useHub();
  const titleId = `game-hub-map-step-${step.id}-title`;
  return (
    <li
      aria-labelledby={titleId}
      className="flex flex-col gap-1.5 rounded border border-border p-2"
      data-testid={`game-hub-map-step-${step.id}`}
      data-state={step.state}
    >
      <div className="flex items-center gap-2">
        <StateIcon state={step.state} />
        <h3 id={titleId} className="flex-1 font-semibold text-sm">
          {`${step.number}. ${step.title}`}
        </h3>
        <span className="text-muted text-xs" data-testid={`game-hub-map-step-${step.id}-badge`}>
          {STATE_WORDS[step.state]}
        </span>
      </div>
      <p className="text-muted text-xs">{step.why}</p>
      <p className="text-sm" data-testid={`game-hub-map-step-${step.id}-state`}>
        {step.stateWords}
      </p>
      {step.parts.length > 0 && (
        <ul className="flex flex-col gap-1.5 border-border border-l-2 pl-2">
          {step.parts.map((part) => (
            <li
              key={part.id}
              className="flex flex-col gap-1"
              data-testid={`game-hub-map-part-${part.id}`}
              data-done={part.done}
            >
              <span className="flex items-center gap-1.5 font-medium text-sm">
                <StateIcon state={part.done ? 'done' : 'to-do'} />
                {part.label}
              </span>
              <span className="text-sm" data-testid={`game-hub-map-part-${part.id}-state`}>
                {part.state}
              </span>
              <Buttons buttons={visibleButtons(part.buttons, hub.actions)} onRun={props.onRun} />
            </li>
          ))}
        </ul>
      )}
      <Buttons buttons={props.buttons} onRun={props.onRun} />
    </li>
  );
}

function Buttons(props: { buttons: readonly MapButton[]; onRun(open: MapOpen): void }) {
  if (props.buttons.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {props.buttons.map((button) => (
        <button
          key={button.id}
          type="button"
          className={buttonClass}
          data-testid={`game-hub-map-${button.id}`}
          onClick={() => props.onRun(button.open)}
        >
          {button.label}
        </button>
      ))}
    </div>
  );
}
