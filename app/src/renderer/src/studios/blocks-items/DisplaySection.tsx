/**
 * The Block Studio's **What it shows** section (ADR 0142 D4, D14; B1011), loaded with
 * `React.lazy`: the `msm:display` component's shown items (which slot, where, how big, how fast it
 * turns, how it is drawn) and its model (geometry, texture, animation set and the animation each
 * state plays), with its live view: a picture of the block with each shown item at its place,
 * turning as it will in the game, and the model in the geo preview playing the animation the
 * toggles **Open**, **Working** and **Powered** pick. The line "About N of these in view at once
 * can slow the game" reads the target's `client.displays.warnItemsInView`.
 *
 * The model is `display-model.ts`; the animation choice is the simulation's `displayAnimation`,
 * the same Try it uses.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { blockSlotCount } from '@msm/plugin-blocks-items';
import { type DisplayStates, displayAnimation, readDisplay } from '@msm/sim';
import { Plus, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Button, iconButtonClass } from '../../components/ui/Button';
import type { FormProblem } from '../../forms';
import { typingKey } from '../../forms/context';
import { resolveModelScene } from '../../preview/geo/model-scene';
import { hasWebGL } from '../../preview/webgl';
import {
  ANIMATION_KIND,
  animationNames,
  elementIdsOfKind,
  GEO_MODEL_KIND,
  projectTextureIds,
} from '../entities/entities-model';
import { NumberField, SelectField } from '../structures/pickers';
import { Section } from '../worldgen/parts';
import { asObject, pointerOf } from './blocks-items-model';
import {
  coordinate,
  DEFAULT_MAX_ITEMS,
  DISPLAY_HOW_LABELS,
  DISPLAY_PATH,
  DISPLAY_TOGGLES,
  displayItems,
  displayOf,
  displayWarning,
  hasDisplay,
  PLAY_LABELS,
  picturePoint,
  withCoordinate,
  withItemAdded,
  withItemField,
  withItemRemoved,
  withModel,
  withModelField,
  withPlay,
} from './display-model';
import { useBlocksItemsStudioHost } from './host';
import { CheckField, ProblemsAt } from './parts';

const GeoCanvas = lazy(() => import('../../preview/geo/GeoCanvas'));

type Setter = (
  path: readonly (string | number)[],
  value: Json | undefined,
  coalesce?: string,
) => void;

/** Props of {@link DisplaySection}. */
export interface DisplaySectionProps {
  project: Project;
  element: Element;
  target?: Target | undefined;
  problems: readonly FormProblem[];
  set: Setter;
}

const PICTURE_SIZE = 96;
const PICTURE_ORIGIN = { x: 40, y: 150 };
const AXES = ['x', 'y', 'z'] as const;

/** The block and its shown items, each turning by its `spin` (the live view's still part). */
export function DisplayPicture(props: { display: Json | undefined; nowMs: number }) {
  const items = displayItems(props.display);
  const size = PICTURE_SIZE;
  const { x, y } = PICTURE_ORIGIN;
  const back = size * 0.5;
  const up = size * 0.35;
  return (
    <svg
      viewBox="0 0 200 180"
      width={200}
      height={180}
      role="img"
      aria-label="The block with what it shows"
      data-testid="block-display-picture"
      className="rounded border border-border bg-bg"
    >
      <title>The block with what it shows</title>
      <polygon
        points={`${x},${y} ${x + size},${y} ${x + size + back},${y - up} ${x + back},${y - up}`}
        fill="#d8d0c0"
        stroke="#555"
      />
      <rect
        x={x}
        y={y - size}
        width={size}
        height={size}
        fill="#d8d0c0"
        stroke="#555"
        opacity={0.25}
      />
      <polygon
        points={`${x},${y - size} ${x + size},${y - size} ${x + size + back},${y - size - up} ${x + back},${y - size - up}`}
        fill="#d8d0c0"
        stroke="#555"
        opacity={0.5}
      />
      {items.map((item, index) => {
        const offset = [0, 1, 2].map((axis) => coordinate(item.offset, axis as 0 | 1 | 2)) as [
          number,
          number,
          number,
        ];
        const at = picturePoint(offset, size, PICTURE_ORIGIN);
        const scale = typeof item.scale === 'number' ? item.scale : 0.5;
        const spin = typeof item.spin === 'number' ? item.spin : 0;
        const half = (size * scale) / 2;
        const turn = ((props.nowMs / 1000) * spin * 360) % 360;
        // A turning item reads as a card seen edge-on and back, as it does in the game.
        const width = half * Math.abs(Math.cos((turn * Math.PI) / 180));
        return (
          <g
            key={index}
            data-testid={`block-display-picture-item-${index}`}
            data-slot={String(item.slot)}
          >
            <rect
              x={at.left - Math.max(1, width)}
              y={at.top - half}
              width={Math.max(2, width * 2)}
              height={half * 2}
              className="fill-accent"
              stroke="#555"
              opacity={0.8}
            />
            <text x={at.left} y={at.top + 4} textAnchor="middle" className="fill-text text-[10px]">
              {typeof item.slot === 'number' ? item.slot + 1 : '?'}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** The section; see the module comment. */
export function DisplaySection(props: DisplaySectionProps) {
  const { project, element, target, problems, set } = props;
  const host = useBlocksItemsStudioHost();
  const data = element.data;
  const on = hasDisplay(data);
  const display = displayOf(data);
  const items = displayItems(display);
  const model = asObject(display.model);
  const slots = blockSlotCount(data);
  const facts = target?.client?.displays;
  const max = facts?.maxItems ?? DEFAULT_MAX_ITEMS;
  const warning = displayWarning(items.length, facts?.warnItemsInView);
  const [states, setStates] = useState<DisplayStates>({ open: false, lit: false, powered: false });
  const [nowMs, setNowMs] = useState(0);
  const spins = items.some((item) => typeof item.spin === 'number' && item.spin !== 0);
  useEffect(() => {
    if (!spins || typeof requestAnimationFrame !== 'function') return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setNowMs(now - start);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [spins]);
  const setDisplay = (next: Json | undefined) => set(DISPLAY_PATH, next);
  const look = readDisplay(display);
  const playing = look === undefined ? undefined : displayAnimation(look, states);
  const geometry = typeof model.geometry === 'string' ? model.geometry : '';
  const texture = typeof model.texture === 'string' ? model.texture : '';
  const animationsId = typeof model.animations === 'string' ? model.animations : '';
  const names = animationNames(project, animationsId);
  const scene = useMemo(
    () =>
      geometry === ''
        ? null
        : resolveModelScene(project, {
            geometry,
            texture,
            animations: animationsId,
            animation: playing ?? null,
          }),
    [project, geometry, texture, animationsId, playing],
  );
  const preview = host?.modelPreview;
  const at = (path: readonly (string | number)[]) => (
    <ProblemsAt problems={problems} pointer={pointerOf(path)} />
  );
  return (
    <Section title="What it shows" testId="block-display">
      <CheckField
        label="Shows items or a model on the block"
        checked={on}
        testId="block-display-on"
        onChange={(checked) =>
          setDisplay(
            checked
              ? slots === undefined
                ? { model: { geometry: '', texture: '' } }
                : { items: [{ offset: [0.5, 1.1, 0.5], slot: 0 }] }
              : undefined,
          )
        }
      />
      {on && (
        <>
          <div className="flex flex-wrap items-start gap-3">
            <DisplayPicture display={display} nowMs={nowMs} />
            <div className="flex flex-col gap-1">
              <fieldset
                className="flex flex-wrap gap-3 text-sm"
                data-testid="block-display-toggles"
              >
                <legend className="text-muted text-xs">Try the block as</legend>
                {DISPLAY_TOGGLES.map((toggle) => (
                  <CheckField
                    key={toggle.key}
                    label={toggle.label}
                    checked={states[toggle.key]}
                    testId={`block-display-toggle-${toggle.key}`}
                    onChange={(checked) => setStates({ ...states, [toggle.key]: checked })}
                  />
                ))}
              </fieldset>
              <p className="text-muted text-xs" data-testid="block-display-playing">
                {look?.model === undefined
                  ? 'No model: only the items show.'
                  : playing === undefined
                    ? 'The model stands still.'
                    : `The model plays ${playing}.`}
              </p>
              {warning !== undefined && (
                <p className="text-warning text-xs" data-testid="block-display-warning">
                  {warning}
                </p>
              )}
            </div>
          </div>
          {scene?.ok && preview !== undefined && hasWebGL() && (
            <Suspense fallback={<p className="text-muted text-xs">Loading the model…</p>}>
              <GeoCanvas
                key={playing ?? 'still'}
                scene={scene}
                subjectId={element.id}
                folders={preview.folders}
                readProjectAsset={preview.readProjectAsset}
              />
            </Suspense>
          )}
          {scene !== null && !scene.ok && (
            <p className="text-muted text-xs" data-testid="block-display-model-message">
              {scene.message}
            </p>
          )}
          <h4 className="font-medium text-xs">Items</h4>
          {slots === undefined ? (
            <p className="text-muted text-xs" data-testid="block-display-no-slots">
              Items show what the block holds: give it an inventory (storage or a machine) first.
            </p>
          ) : (
            <ol className="flex flex-col gap-2">
              {items.map((item, index) => (
                <li
                  key={index}
                  className="flex flex-wrap items-end gap-2 rounded border border-border p-2"
                  data-testid={`block-display-item-${index}`}
                >
                  <SelectField
                    label={`Item ${index + 1} from slot`}
                    value={typeof item.slot === 'number' ? String(item.slot + 1) : undefined}
                    choices={Array.from({ length: slots }, (_, slot) => String(slot + 1))}
                    testId={`block-display-item-${index}-slot`}
                    onChange={(value) =>
                      setDisplay(
                        withItemField(
                          display,
                          index,
                          'slot',
                          value === undefined ? 0 : Number(value) - 1,
                        ),
                      )
                    }
                  />
                  {AXES.map((axis, i) => (
                    <NumberField
                      key={axis}
                      label={`${axis.toUpperCase()} (blocks)`}
                      value={coordinate(item.offset, i as 0 | 1 | 2)}
                      testId={`block-display-item-${index}-${axis}`}
                      onCommit={(value) =>
                        set(
                          [...DISPLAY_PATH, 'items', index, 'offset'],
                          withCoordinate(item.offset, i as 0 | 1 | 2, value ?? 0, [0.5, 1.1, 0.5]),
                          typingKey(pointerOf([...DISPLAY_PATH, 'items', index, 'offset'])),
                        )
                      }
                    />
                  ))}
                  <NumberField
                    label="Size"
                    value={item.scale ?? 0.5}
                    allowEmpty
                    testId={`block-display-item-${index}-scale`}
                    onCommit={(value) =>
                      setDisplay(
                        withItemField(display, index, 'scale', value === 0.5 ? undefined : value),
                      )
                    }
                  />
                  <NumberField
                    label="Turns a second"
                    value={item.spin ?? 0}
                    allowEmpty
                    testId={`block-display-item-${index}-spin`}
                    onCommit={(value) =>
                      setDisplay(
                        withItemField(display, index, 'spin', value === 0 ? undefined : value),
                      )
                    }
                  />
                  <SelectField
                    label="Drawn"
                    value={DISPLAY_HOW_LABELS[typeof item.how === 'string' ? item.how : 'item']}
                    choices={Object.values(DISPLAY_HOW_LABELS)}
                    testId={`block-display-item-${index}-how`}
                    onChange={(label) => {
                      const how = Object.entries(DISPLAY_HOW_LABELS).find(
                        ([, words]) => words === label,
                      )?.[0];
                      setDisplay(
                        withItemField(display, index, 'how', how === 'item' ? undefined : how),
                      );
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`Remove item ${index + 1}`}
                    className={iconButtonClass}
                    data-testid={`block-display-item-${index}-remove`}
                    onClick={() => setDisplay(withItemRemoved(display, index))}
                  >
                    <X size={12} aria-hidden />
                  </button>
                  {at([...DISPLAY_PATH, 'items', index])}
                  {at([...DISPLAY_PATH, 'items', index, 'slot'])}
                </li>
              ))}
            </ol>
          )}
          {slots !== undefined && (
            <div>
              <Button
                className="text-xs"
                data-testid="block-display-add-item"
                disabled={items.length >= max}
                onClick={() => setDisplay(withItemAdded(display, max))}
              >
                <Plus size={12} aria-hidden />
                Show another item
              </Button>
            </div>
          )}
          <h4 className="font-medium text-xs">Model</h4>
          <CheckField
            label="Has a moving model"
            checked={display.model !== undefined}
            testId="block-display-model-on"
            onChange={(checked) => setDisplay(withModel(display, checked))}
          />
          {display.model !== undefined && (
            <div className="flex flex-wrap items-end gap-2">
              <SelectField
                label="Model"
                value={geometry === '' ? undefined : geometry}
                choices={elementIdsOfKind(project, GEO_MODEL_KIND)}
                emptyLabel="(choose a model)"
                testId="block-display-model-geometry"
                onChange={(value) => setDisplay(withModelField(display, 'geometry', value ?? ''))}
              />
              <SelectField
                label="Texture"
                value={texture === '' ? undefined : texture}
                choices={projectTextureIds(project)}
                emptyLabel="(choose a texture)"
                testId="block-display-model-texture"
                onChange={(value) => setDisplay(withModelField(display, 'texture', value ?? ''))}
              />
              <SelectField
                label="Animation set"
                value={animationsId === '' ? undefined : animationsId}
                choices={elementIdsOfKind(project, ANIMATION_KIND)}
                emptyLabel="(none)"
                testId="block-display-model-animations"
                onChange={(value) => setDisplay(withModelField(display, 'animations', value ?? ''))}
              />
              {names.length > 0 &&
                Object.entries(PLAY_LABELS).map(([state, label]) => (
                  <SelectField
                    key={state}
                    label={label}
                    value={
                      typeof asObject(model.play)[state] === 'string'
                        ? (asObject(model.play)[state] as string)
                        : undefined
                    }
                    choices={names}
                    emptyLabel="(none)"
                    testId={`block-display-play-${state}`}
                    onChange={(value) => setDisplay(withPlay(display, state, value ?? ''))}
                  />
                ))}
            </div>
          )}
          {at([...DISPLAY_PATH, 'model'])}
          {at([...DISPLAY_PATH])}
          <p className="text-muted text-xs">
            Shown items and models need the Fabric mod jar: vanilla packs draw nothing on a block.
          </p>
        </>
      )}
    </Section>
  );
}

export default DisplaySection;
