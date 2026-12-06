/**
 * **Put it in a building** (plan brief B907, F6): a picker of the mod's buildings or **A new
 * building**, and the place, picked on the building's views from above and from the side as the
 * Area Studio shows a box (a click on a view moves the contraption there; the three numbers below
 * do the same from the keyboard); **Put it here** copies it in as one undo step
 * (`actions.ts`). With no mod open it offers **Start a new mod with it** instead.
 *
 * After it is put in, **See it in Try it** is shown when the host passes it (B911 wires it).
 *
 * Test ids: `redstone-put`, `redstone-put-building`, `redstone-put-top`, `redstone-put-side`,
 * `redstone-put-place` (with `-x`, `-y`, `-z`), `redstone-put-size`, `redstone-put-confirm`,
 * `redstone-put-cancel`, `redstone-put-no-mod`, `redstone-put-new-mod`, `redstone-put-done`,
 * `redstone-put-try`, `redstone-put-problem`.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { ExampleProject, Target } from '@msm/plugin-api';
import { type MouseEvent, type ReactNode, useEffect, useId, useMemo, useState } from 'react';
import type { ChangeItem } from '../changeset/changeset';
import { Button } from '../components/ui/Button';
import { inputClass } from '../forms';
import { NumberField } from '../studios/structures/pickers';
import {
  buildingsOf,
  contraptionSize,
  defaultPlace,
  newBuildingItems,
  ownNamespaceOf,
  type Place,
  putInBuildingItems,
} from './actions';
import { type BuiltContraption, buildContraption } from './use-contraption';

/** The picker's value for a new building. */
const NEW_BUILDING = '';

/** Props of {@link PutInBuilding}. */
export interface PutInBuildingProps {
  readonly example: ExampleProject;
  readonly target: Target;
  /** The open mod, or `null` for none. */
  readonly project: Project | null;
  /** Applies items as one undo step (`session.applyChangeset`). */
  readonly apply: (items: readonly ChangeItem[], label: string) => Promise<unknown>;
  /** **Start a new mod with it** (no mod open). */
  readonly onStartNewMod: () => void;
  /** **See it in Try it**, after it is put in: shown only when given. */
  readonly onTryBuilding?: (buildingId: string) => void;
  readonly onClose: () => void;
}

/** One view of the building from above (x across, z down) or the side (x across, y up). */
function PlaceView(props: {
  label: string;
  testId: string;
  /** The building's filled cells, as `[a, b]` on this view. */
  filled: readonly (readonly [number, number])[];
  /** The view's extent in blocks. */
  extent: readonly [number, number];
  /** The building's own extent. */
  building: readonly [number, number];
  /** The contraption's box: its corner and size on this view. */
  box: readonly [number, number, number, number];
  up: boolean;
  onPick: (a: number, b: number) => void;
}) {
  const VIEW = 200;
  const [ea, eb] = props.extent;
  const scale = VIEW / Math.max(ea, eb, 1);
  const width = ea * scale;
  const height = eb * scale;
  const y = (b: number, h: number): number => (props.up ? height - (b + h) * scale : b * scale);
  const pick = (event: MouseEvent<SVGSVGElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const a = Math.floor(((event.clientX - rect.left) / rect.width) * ea);
    const raw = Math.floor(((event.clientY - rect.top) / rect.height) * eb);
    const b = props.up ? eb - 1 - raw : raw;
    props.onPick(Math.max(0, a), Math.max(0, b));
  };
  const [ba, bb, sa, sb] = props.box;
  return (
    <figure className="flex flex-col items-center gap-1">
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the three numbers below set the place from the keyboard */}
      <svg
        role="img"
        aria-label={`${props.label}: click where it goes`}
        data-testid={props.testId}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="cursor-crosshair rounded bg-[#2b3a24]"
        onClick={pick}
      >
        <rect
          x={0}
          y={y(0, props.building[1])}
          width={props.building[0] * scale}
          height={props.building[1] * scale}
          fill="rgba(120, 200, 255, 0.12)"
          stroke="#78c8ff"
          strokeWidth={1}
        />
        {props.filled.map(([a, b]) => (
          <rect
            key={`${a},${b}`}
            x={a * scale}
            y={y(b, 1)}
            width={scale}
            height={scale}
            fill="rgba(200, 200, 200, 0.55)"
          />
        ))}
        <rect
          x={ba * scale}
          y={y(bb, sb)}
          width={sa * scale}
          height={sb * scale}
          fill="rgba(255, 90, 60, 0.35)"
          stroke="#ff6b4a"
          strokeWidth={2}
          data-testid={`${props.testId}-box`}
        />
      </svg>
      <figcaption className="text-muted text-xs">
        {props.label} ({props.up ? 'across and up' : 'across and back'})
      </figcaption>
    </figure>
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The filled cells of a building seen from above and from the side. */
function filledOf(data: unknown): { top: [number, number][]; side: [number, number][] } {
  const template = isRecord(data) ? data : {};
  const palette = Array.isArray(template.palette) ? template.palette : [];
  const top = new Set<string>();
  const side = new Set<string>();
  for (const tuple of Array.isArray(template.blocks) ? template.blocks : []) {
    if (!Array.isArray(tuple) || tuple.length !== 4) continue;
    const [x, y, z, index] = tuple as number[];
    const state = palette[index as number];
    if (typeof state !== 'string' || /^minecraft:(air|structure_void)\b/.test(state)) continue;
    top.add(`${x},${z}`);
    side.add(`${x},${y}`);
  }
  const pairs = (set: Set<string>) =>
    [...set].map((key) => key.split(',').map(Number) as [number, number]);
  return { top: pairs(top), side: pairs(side) };
}

function findElement(project: Project, id: string): Element | undefined {
  for (const namespace of project.namespaces) {
    const found = namespace.elements.find((element) => element.id === id);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** The picker (see the file's comment). */
export function PutInBuilding(props: PutInBuildingProps) {
  const { example, target, project } = props;
  const headingId = useId();
  const buildings = useMemo(() => buildingsOf(project), [project]);
  const namespace = ownNamespaceOf(project);
  const [buildingId, setBuildingId] = useState<string>(() => buildings[0]?.id ?? NEW_BUILDING);
  const [place, setPlace] = useState<Place | null>(null);
  const [contraption, setContraption] = useState<BuiltContraption | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ text: string; buildingId: string } | null>(null);

  useEffect(() => {
    if (namespace === undefined) return;
    let live = true;
    buildContraption(example, target, namespace).then(
      (built) => {
        if (live) setContraption(built);
      },
      (failure: unknown) => {
        if (live) setProblem(failure instanceof Error ? failure.message : String(failure));
      },
    );
    return () => {
      live = false;
    };
  }, [example, target, namespace]);

  const building =
    project === null || buildingId === NEW_BUILDING ? undefined : findElement(project, buildingId);
  const buildingData = building?.data;
  // A new building is picked: no place to pick.
  const chosenPlace =
    place ?? (buildingData === undefined ? ([0, 0, 0] as Place) : defaultPlace(buildingData));
  const size = contraption === null ? null : contraptionSize(contraption.data);
  const buildingSize = buildings.find((one) => one.id === buildingId)?.size ?? ([0, 0, 0] as Place);
  const filled = useMemo(() => filledOf(buildingData), [buildingData]);

  const shell = (children: ReactNode) => (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-2 rounded-md border border-accent/50 bg-panel p-3"
      data-testid="redstone-put"
    >
      <h2 id={headingId} className="font-semibold text-base">
        Put {example.title} in a building
      </h2>
      {children}
    </section>
  );

  if (project === null) {
    return shell(
      <>
        <p className="text-sm" data-testid="redstone-put-no-mod">
          No mod is open. Start a new mod with this contraption as its first building, then add more
          to it.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            className="border-accent"
            data-testid="redstone-put-new-mod"
            onClick={props.onStartNewMod}
          >
            Start a new mod with it
          </Button>
          <Button data-testid="redstone-put-cancel" onClick={props.onClose}>
            Cancel
          </Button>
        </div>
      </>,
    );
  }

  if (done !== null) {
    return shell(
      <>
        <p className="text-sm" data-testid="redstone-put-done">
          {done.text}
        </p>
        <div className="flex flex-wrap gap-2">
          {props.onTryBuilding !== undefined && (
            <Button
              className="border-accent"
              data-testid="redstone-put-try"
              onClick={() => props.onTryBuilding?.(done.buildingId)}
            >
              See it in Try it
            </Button>
          )}
          <Button data-testid="redstone-put-cancel" onClick={props.onClose}>
            Close
          </Button>
        </div>
      </>,
    );
  }

  const put = (): void => {
    if (contraption === null || busy) return;
    setBusy(true);
    setProblem(null);
    let items: ChangeItem[];
    let shownId: string;
    let label: string;
    let text: string;
    try {
      if (building === undefined) {
        const made = newBuildingItems(project, contraption.bundle);
        items = made.items;
        shownId = made.id;
        label = `Add ${example.title} as a building`;
        text = `${example.title} is now a building of its own in your mod. Undo takes it back.`;
      } else {
        items = putInBuildingItems(project, building.id, contraption.bundle, chosenPlace);
        shownId = building.id;
        const name = buildings.find((one) => one.id === building.id)?.name ?? 'the building';
        label = `Put ${example.title} in ${name}`;
        text = `${example.title} is in ${name}, at ${chosenPlace.join(', ')}. Undo takes it back.`;
      }
    } catch (failure) {
      setProblem(failure instanceof Error ? failure.message : String(failure));
      setBusy(false);
      return;
    }
    props.apply(items, label).then(
      () => {
        setBusy(false);
        setDone({ text, buildingId: shownId });
      },
      (failure: unknown) => {
        setBusy(false);
        setProblem(failure instanceof Error ? failure.message : String(failure));
      },
    );
  };

  const setAxis = (at: 0 | 1 | 2, value: number | undefined): void => {
    if (value === undefined) return;
    const next = [...chosenPlace] as [number, number, number];
    next[at] = Math.max(0, Math.floor(value));
    setPlace(next);
  };
  const extent = (axis: 0 | 1 | 2): number =>
    Math.max(buildingSize[axis], chosenPlace[axis] + (size?.[axis] ?? 1)) + 2;

  return shell(
    <>
      {namespace === undefined ? (
        <p className="text-danger text-sm" data-testid="redstone-put-problem">
          The mod has no name space of its own yet; add one first.
        </p>
      ) : (
        <>
          <label className="flex flex-col gap-1 text-sm">
            <span>Which building</span>
            <select
              className={inputClass}
              data-testid="redstone-put-building"
              value={buildingId}
              onChange={(event) => {
                setBuildingId(event.target.value);
                setPlace(null);
              }}
            >
              {buildings.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
              <option value={NEW_BUILDING}>A new building</option>
            </select>
          </label>
          {building === undefined ? (
            <p className="text-muted text-sm">
              The contraption becomes a building of its own in your mod, ready to place in a map.
            </p>
          ) : (
            <>
              <p className="text-muted text-sm">
                Click on a view to move the contraption (red). What stands in its box is replaced,
                and the building grows if it reaches past it.
              </p>
              <div className="flex flex-wrap gap-3">
                <PlaceView
                  label="From above"
                  testId="redstone-put-top"
                  filled={filled.top}
                  extent={[extent(0), extent(2)]}
                  building={[buildingSize[0], buildingSize[2]]}
                  box={[chosenPlace[0], chosenPlace[2], size?.[0] ?? 1, size?.[2] ?? 1]}
                  up={false}
                  onPick={(x, z) => setPlace([x, chosenPlace[1], z])}
                />
                <PlaceView
                  label="From the side"
                  testId="redstone-put-side"
                  filled={filled.side}
                  extent={[extent(0), extent(1)]}
                  building={[buildingSize[0], buildingSize[1]]}
                  box={[chosenPlace[0], chosenPlace[1], size?.[0] ?? 1, size?.[1] ?? 1]}
                  up
                  onPick={(x, y) => setPlace([x, y, chosenPlace[2]])}
                />
              </div>
              <fieldset className="flex flex-col gap-1" data-testid="redstone-put-place">
                <legend className="text-muted text-xs">Where its corner goes</legend>
                <div className="flex flex-wrap items-end gap-2">
                  {(['X', 'Y', 'Z'] as const).map((name, at) => (
                    <NumberField
                      key={name}
                      label={name}
                      value={chosenPlace[at]}
                      integer
                      testId={`redstone-put-place-${name.toLowerCase()}`}
                      onCommit={(value) => setAxis(at as 0 | 1 | 2, value)}
                    />
                  ))}
                </div>
              </fieldset>
            </>
          )}
          {size !== null && (
            <p className="text-muted text-xs" data-testid="redstone-put-size">
              The contraption takes {size.join(' × ')} blocks
              {building === undefined
                ? '.'
                : `; the building is ${buildingSize.join(' × ')} blocks now.`}
            </p>
          )}
        </>
      )}
      {problem !== null && (
        <p className="text-danger text-sm" data-testid="redstone-put-problem">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          className="border-accent"
          data-testid="redstone-put-confirm"
          disabled={contraption === null || busy || namespace === undefined}
          onClick={put}
        >
          {building === undefined ? 'Add it as a building' : 'Put it here'}
        </Button>
        <Button data-testid="redstone-put-cancel" onClick={props.onClose}>
          Cancel
        </Button>
      </div>
    </>,
  );
}
