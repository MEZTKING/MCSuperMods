/**
 * The Screen Studio of `msm:screen` (ADR 0142 D2, D14, B1010): the live view of a screen of the
 * project's own. The screen is drawn at GUI scale 2 as the game draws it (`ScreenDrawing.tsx`
 * over `screen-layout.ts`, the runtime's twin) and follows every edit at once; slots, bars,
 * words and the player's inventory are dragged into place on a one-pixel grid. Sections:
 * **Opened by** (the blocks that open it), **Picture** (the background with Choose picture…,
 * Paint and Draw), **Slots** (what each is for and which of the block's slots it shows; **Add a
 * row of slots**), **Bars**, **Words** (the title and labels), **Player inventory** and **Run
 * it** (sample items moved on a shift-click by B1000's CS5 order and worked by the machine as the
 * runtime does, `run-it.ts`). Exact numbers and ids are under each section's More options.
 *
 * Loaded with `React.lazy` from `studios/blocks-items/studios.tsx`, so it is a chunk of its own.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject, ResourceLocation } from '@msm/core';
import { useContext, useEffect, useMemo, useState } from 'react';
import type { ChangeItem } from '../../changeset/changeset';
import { textureChange } from '../../components/ai-pictures/texture-write';
import { DrawButton, usePictureRoutes } from '../../components/art/DrawButton';
import { Button } from '../../components/ui/Button';
import { InMore } from '../../components/ui/MoreOptions';
import { typingKey } from '../../forms/context';
import { readPixels } from '../../liveviews/looks/banner/pixels';
import { useHostProjectReader } from '../../liveviews/looks/particle/host-reader';
import { asObject, pathSetter, pointerOf } from '../blocks-items/blocks-items-model';
import { useBlocksItemsStudioHost } from '../blocks-items/host';
import { ProblemsAt, TextField } from '../blocks-items/parts';
import { WordsSelect } from '../controls/parts';
import { CommonSectionsContext } from '../plain';
import { PlainIdField } from '../plain-things';
import { useStructureStudioHost } from '../structures/host';
import { NumberField } from '../structures/pickers';
import type { StudioProps } from '../types';
import { Section } from '../worldgen/parts';
import { RunItSection, useRunIt } from './RunIt';
import { ScreenDrawing } from './ScreenDrawing';
import {
  colourHex,
  colourNumber,
  hasOwnInventoryPlace,
  layoutScreen,
  SCREEN_LAYOUT,
  screenGeometry,
  screenSizeOf,
} from './screen-layout';
import {
  addRowOfSlots,
  BAR_DIRECTION_WORDS,
  BAR_SOURCE_WORDS,
  movedValue,
  type ScreenUser,
  SLOT_ROLE_WORDS,
  screenUsers,
} from './screen-model';
import { useScreenPictures } from './screen-pictures';

/** The Screen Studio's sections in its main area: the common ones and **Opened by**. */
const USED_BY = 'screen-used-by';

/** A colour picker over a colour number (`0xrrggbb`). */
function ColourInput(props: {
  label: string;
  value: number;
  testId: string;
  onCommit(value: number): void;
}) {
  return (
    <label className="flex items-center gap-1 text-xs">
      <span className="text-muted">{props.label}</span>
      <input
        type="color"
        data-testid={props.testId}
        value={colourHex(props.value)}
        onChange={(event) => {
          const next = colourNumber(event.target.value);
          if (next !== undefined) props.onCommit(next);
        }}
      />
    </label>
  );
}

/** Two exact numbers (x and y) for More options. */
function PlaceFields(props: {
  x: number;
  y: number;
  testId: string;
  onCommit(x: number, y: number): void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <NumberField
        label="From the left (pixels)"
        value={props.x}
        integer
        testId={`${props.testId}-x`}
        onCommit={(value) => {
          if (value !== undefined) props.onCommit(value, props.y);
        }}
      />
      <NumberField
        label="From the top (pixels)"
        value={props.y}
        integer
        testId={`${props.testId}-y`}
        onCommit={(value) => {
          if (value !== undefined) props.onCommit(props.x, value);
        }}
      />
    </div>
  );
}

const PICTURE_FILTERS = [{ name: 'PNG pictures', extensions: ['png'] }];

/** The app's file picker, when there is one (the Electron preload's `dialogs.pickFiles`). */
async function pickPng(): Promise<{ name: string; data: Uint8Array } | undefined> {
  const dialogs = (
    globalThis as {
      msm?: {
        dialogs?: {
          pickFiles(opts: {
            title: string;
            filters?: { name: string; extensions: string[] }[];
          }): Promise<{ name: string; data: Uint8Array }[]>;
        };
      };
    }
  ).msm?.dialogs;
  if (dialogs === undefined) return undefined;
  const picked = await dialogs.pickFiles({
    title: 'Choose the screen’s picture',
    filters: PICTURE_FILTERS,
  });
  return picked[0];
}

/** The Screen Studio. */
export default function ScreenStudio(props: StudioProps) {
  const { project, element, problems, onChange, target } = props;
  const data: Json = element.data;
  const object = asObject(data);
  const set = pathSetter(data, onChange);
  const host = useBlocksItemsStudioHost();
  const structures = useStructureStudioHost();
  const readProject = useHostProjectReader(host);
  const vanillaAssets = host?.modelPreview?.vanilla ?? null;
  const folders = target.folders?.resource ?? null;
  const textures = folders?.textures ?? 'textures';
  const geometry = useMemo(() => screenGeometry(target.client?.screens), [target]);
  const users = useMemo(() => screenUsers(project, element.id), [project, element.id]);
  const pictures = useScreenPictures(
    data,
    { vanillaAssets, ...(readProject === undefined ? {} : { readProject }) },
    textures,
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [frames, setFrames] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const run = useRunIt(data, users, geometry);
  const size = screenSizeOf(data, geometry);
  const layout = useMemo(
    () =>
      layoutScreen(data, {
        geometry,
        barSize: (picture) => {
          const found = pictures?.get(picture);
          return found === undefined || found === null ? undefined : [found.width, found.height];
        },
        ...(run.values === undefined ? {} : { values: run.values }),
      }),
    [data, geometry, pictures, run.values],
  );
  const routes = usePictureRoutes({ extra: ['Choose picture…', 'Paint'] });
  const colon = element.id.indexOf(':');
  const namespace = element.id.slice(0, colon);
  const name =
    element.id
      .slice(colon + 1)
      .split('/')
      .pop() ?? 'screen';
  const titleText = users[0]?.name ?? 'The block’s name';
  const firstUser: ScreenUser | undefined = users[0];

  // The main area: the common sections and Opened by.
  const outer = useContext(CommonSectionsContext);
  const sections = useMemo(() => (outer === null ? null : new Set([...outer, USED_BY])), [outer]);

  // A slot or other thing removed under the choice: choose nothing.
  useEffect(() => {
    if (selected === null) return;
    const match = /^\/(slots|bars|labels)\/(\d+)$/.exec(selected);
    if (match === null) return;
    const list = object[match[1] as string];
    if (!Array.isArray(list) || Number(match[2]) >= list.length) setSelected(null);
  }, [selected, object]);

  const problemPointers = useMemo(() => {
    const out = new Set<string>();
    for (const problem of problems) {
      const match = /^\/slots\/(\d+)/.exec(problem.path);
      if (match !== null) out.add(`/slots/${match[1] as string}`);
    }
    return out;
  }, [problems]);
  const slotProblems = problems.filter((problem) => /^\/slots\/\d+/.test(problem.path));

  const move = (pointer: string, x: number, y: number) => {
    const value = movedValue(data, pointer, x, y);
    if (value !== undefined) onChange(pointer, value);
  };

  const writePicture = async (bytes: Uint8Array, label: string) => {
    setError(null);
    const pixels = readPixels(bytes);
    if (pixels === null) {
      setError('That file is not a picture MSM can read. Choose a PNG picture.');
      return;
    }
    const apply = host?.applyChanges;
    if (apply === undefined) return;
    const path = `gui/container/${name}`;
    const change = textureChange(project, namespace, `${textures}/${path}.png`, bytes);
    const after: JsonObject = { ...object, background: `${namespace}:${path}` };
    const update: ChangeItem = {
      itemId: `screen-background:${element.id}`,
      op: 'update',
      elementId: element.id,
      kind: element.kind,
      before: data,
      after,
      accepted: true,
      problems: [],
    };
    await apply([...change.items, update], label, change.writes);
  };

  const at = (path: readonly (string | number)[]) => (
    <ProblemsAt problems={problems} pointer={pointerOf(path)} />
  );

  const slotList = Array.isArray(object.slots) ? object.slots : [];
  const chosenSlot = (() => {
    const match = selected === null ? null : /^\/slots\/(\d+)$/.exec(selected);
    if (match === null) return undefined;
    const index = Number(match[1]);
    const value = slotList[index];
    return value === undefined ? undefined : { at: index, value: asObject(value) };
  })();
  const row = addRowOfSlots(data, firstUser, geometry);
  const bars = Array.isArray(object.bars) ? object.bars : [];
  const labels = Array.isArray(object.labels) ? object.labels : [];
  const containersOnly = users.length > 0 && users.every((user) => user.kind === 'container');
  const inventoryShown = object.player_inventory !== false;

  const drawing = (
    <div className="flex flex-col gap-2" data-testid="screen-drawing-area">
      <ScreenDrawing
        layout={layout}
        background={typeof object.background === 'string' ? object.background : ''}
        pictures={pictures}
        titleText={titleText}
        frames={frames}
        problems={problemPointers}
        selected={selected}
        onSelect={setSelected}
        onMove={move}
        {...(run.drawing === undefined ? {} : { run: run.drawing })}
        {...(folders === null
          ? {}
          : {
              itemPictures: {
                vanillaAssets,
                folders,
                ...(readProject === undefined ? {} : { readProject }),
              },
            })}
        testId="screen-drawing"
      />
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            data-testid="screen-frames"
            checked={frames}
            onChange={(event) => setFrames(event.target.checked)}
          />
          Show MSM’s slot frames
        </label>
        <span className="text-muted" data-testid="screen-drawing-words">
          {`${String(size.width)} by ${String(size.height)} pixels, drawn as the game draws it at GUI scale 2. ${
            run.drawing === undefined
              ? 'Drag a slot, bar or words to move it; arrow keys move the chosen one a pixel.'
              : 'Run it is on: click an item to move it as a shift-click does.'
          }`}
        </span>
      </div>
      {pictures !== null &&
        pictures.get(typeof object.background === 'string' ? object.background : '') == null && (
          <p className="text-muted text-xs" data-testid="screen-no-picture">
            {vanillaAssets === null &&
            typeof object.background === 'string' &&
            object.background.startsWith('minecraft:')
              ? 'Your Minecraft folder is not set up, so MSM draws a plain panel in place of Minecraft’s picture.'
              : 'The screen has no picture yet, so MSM draws a plain panel. Choose or paint one under Picture.'}
          </p>
        )}
      {slotProblems.length > 0 && (
        <ul
          className="flex flex-col gap-0.5 text-warning text-xs"
          data-testid="screen-slot-problems"
        >
          {slotProblems.map((problem) => {
            const index = Number(/^\/slots\/(\d+)/.exec(problem.path)?.[1] ?? 0);
            return (
              <li
                key={`${problem.path}|${problem.message}`}
                data-testid={`screen-slot-problem-${String(index)}`}
              >
                {`Slot ${String(index + 1)}: ${problem.message}`}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <CommonSectionsContext.Provider value={sections}>
      <section
        aria-label="Screen Studio"
        data-testid="screen-studio"
        className="flex flex-col gap-4"
      >
        <ProblemsAt problems={problems} pointer="" />
        {drawing}
        <Section title="Opened by" testId={USED_BY}>
          {users.length === 0 ? (
            <p className="text-muted text-xs" data-testid="screen-used-by-none">
              No block opens this screen yet. Choose it in a block’s Inventory part to use it.
            </p>
          ) : (
            <ul className="flex flex-col gap-1 text-xs" data-testid="screen-used-by-list">
              {users.map((user) => (
                <li key={user.id} className="flex items-center gap-2">
                  <span>{`${user.name} (${user.kind === 'machine' ? 'a machine' : 'a container'} with ${String(user.slotCount)} slot${user.slotCount === 1 ? '' : 's'})`}</span>
                  {structures !== null && (
                    <Button
                      className="text-xs"
                      data-testid={`screen-used-by-open-${user.id.replace(/[^a-z0-9]+/gi, '-')}`}
                      onClick={() => structures.openElement(user.id as ResourceLocation)}
                    >
                      Open
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Picture" testId="screen-picture">
          <div className="flex flex-wrap items-end gap-2">
            <PlainIdField
              label="Background picture"
              value={typeof object.background === 'string' ? object.background : ''}
              registry="texture"
              testId="screen-background-plain"
              onCommit={(value) => set(['background'], value === '' ? undefined : value)}
            />
            <NumberField
              label="Width"
              value={size.width}
              integer
              testId="screen-width"
              onCommit={(value) => {
                if (value === undefined) return;
                set(['size'], { width: value, height: size.height }, typingKey('/size'));
              }}
            />
            <NumberField
              label="Height"
              value={size.height}
              integer
              testId="screen-height"
              onCommit={(value) => {
                if (value === undefined) return;
                set(['size'], { width: size.width, height: value }, typingKey('/size'));
              }}
            />
          </div>
          <p className="text-muted text-xs">
            {`From ${String(SCREEN_LAYOUT.minSize)} to ${String(geometry.maxSize.width)} pixels each way; a chest’s screen is ${String(geometry.defaultSize.width)} by ${String(geometry.defaultSize.height)}. The picture is drawn from its top left corner, one pixel for one.`}
          </p>
          {host?.applyChanges !== undefined && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                className="text-xs"
                data-testid="screen-picture-choose"
                onClick={() => {
                  void pickPng()
                    .then((file) =>
                      file === undefined ? undefined : writePicture(file.data, 'Screen picture'),
                    )
                    .catch((cause: unknown) =>
                      setError(cause instanceof Error ? cause.message : String(cause)),
                    );
                }}
              >
                Choose picture…
              </Button>
              <Button
                className="text-xs"
                data-testid="screen-picture-paint"
                onClick={() => {
                  if (object.background !== `${namespace}:gui/container/${name}`) {
                    set(['background'], `${namespace}:gui/container/${name}`);
                  }
                  host.paintTexture(namespace, `${textures}/gui/container/${name}.png`, {
                    width: Math.max(size.width, 256),
                    height: Math.max(size.height, 256),
                  });
                }}
              >
                Paint
              </Button>
              <DrawButton
                testId="screen-picture-draw"
                target="The screen’s picture"
                field={{ kinds: ['block'], width: size.width, height: size.height, name }}
                routes={routes}
                onPick={async (picture) => {
                  const bytes = picture.pngs[0];
                  if (bytes !== undefined) await writePicture(bytes, 'Draw screen picture');
                }}
              />
            </div>
          )}
          {error !== null && (
            <p role="alert" className="text-error text-xs" data-testid="screen-picture-error">
              {error}
            </p>
          )}
          <InMore>
            <TextField
              label="Background picture"
              value={object.background}
              testId="screen-background"
              onCommit={(value) => set(['background'], value, typingKey('/background'))}
            />
            <p className="text-muted text-xs">
              {`A picture named ${namespace}:gui/container/${name} is the file textures/gui/container/${name}.png.`}
            </p>
          </InMore>
          {at(['background'])}
          {at(['size'])}
        </Section>
        <Section title="Slots" testId="screen-slots">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="text-xs"
              data-testid="screen-add-row"
              disabled={'reason' in row}
              title={'reason' in row ? row.reason : undefined}
              onClick={() => {
                if ('slots' in row) set(['slots'], row.slots);
              }}
            >
              Add a row of slots
            </Button>
            <span className="text-muted text-xs" data-testid="screen-slot-count">
              {`${String(slotList.length)} slot${slotList.length === 1 ? '' : 's'}${
                firstUser === undefined
                  ? ''
                  : ` of ${firstUser.name}’s ${String(firstUser.slotCount)}`
              }.`}
            </span>
          </div>
          {'reason' in row && (
            <p className="text-muted text-xs" data-testid="screen-add-row-reason">
              {row.reason}
            </p>
          )}
          {chosenSlot === undefined ? (
            <p className="text-muted text-xs" data-testid="screen-slot-none">
              Click a slot in the drawing to choose it.
            </p>
          ) : (
            <div
              className="flex flex-col gap-2 rounded border border-border p-2"
              data-testid="screen-slot-chosen"
            >
              <span className="font-medium text-xs">{`Slot ${String(chosenSlot.at + 1)}`}</span>
              <div className="flex flex-wrap items-end gap-2">
                <WordsSelect
                  label="What it is for"
                  value={chosenSlot.value.role}
                  choices={['storage', 'input', 'fuel', 'output']}
                  labels={SLOT_ROLE_WORDS}
                  testId="screen-slot-role"
                  onChange={(value) => set(['slots', chosenSlot.at, 'role'], value ?? 'storage')}
                />
                <NumberField
                  label="Which of the block’s slots (from 0)"
                  value={chosenSlot.value.index}
                  integer
                  testId="screen-slot-index"
                  onCommit={(value) => {
                    if (value !== undefined) set(['slots', chosenSlot.at, 'index'], value);
                  }}
                />
                <Button
                  className="text-xs"
                  data-testid="screen-slot-remove"
                  onClick={() => {
                    setSelected(null);
                    set(
                      ['slots'],
                      slotList.filter((_unused, index) => index !== chosenSlot.at),
                    );
                  }}
                >
                  Remove this slot
                </Button>
              </div>
              {firstUser?.roles !== undefined && (
                <p className="text-muted text-xs">
                  {`${firstUser.name}’s slots: ${firstUser.roles
                    .map((role, index) => `${String(index)} ${SLOT_ROLE_WORDS[role].toLowerCase()}`)
                    .join(', ')}.`}
                </p>
              )}
              <InMore>
                <PlaceFields
                  x={typeof chosenSlot.value.x === 'number' ? chosenSlot.value.x : 0}
                  y={typeof chosenSlot.value.y === 'number' ? chosenSlot.value.y : 0}
                  testId="screen-slot-place"
                  onCommit={(x, y) => move(`/slots/${String(chosenSlot.at)}`, x, y)}
                />
              </InMore>
              {at(['slots', chosenSlot.at])}
              {['role', 'index', 'x', 'y'].map((key) => (
                <ProblemsAt
                  key={key}
                  problems={problems}
                  pointer={pointerOf(['slots', chosenSlot.at, key])}
                />
              ))}
            </div>
          )}
          {at(['slots'])}
        </Section>
        <Section title="Bars" testId="screen-bars">
          {containersOnly && (
            <p className="text-muted text-xs">
              A container has no work or fuel to show, so its bars stay empty.
            </p>
          )}
          {bars.map((value, index) => {
            const bar = asObject(value);
            const key = `bar-${String(index)}`;
            return (
              <div
                key={key}
                className="flex flex-col gap-1 rounded border border-border p-2"
                data-testid={`screen-bar-${String(index)}`}
              >
                <div className="flex flex-wrap items-end gap-2">
                  <WordsSelect
                    label="Shows"
                    value={bar.source}
                    choices={['progress', 'fuel']}
                    labels={BAR_SOURCE_WORDS}
                    testId={`screen-bar-${String(index)}-source`}
                    onChange={(next) => set(['bars', index, 'source'], next ?? 'progress')}
                  />
                  <WordsSelect
                    label="Fills"
                    value={bar.direction ?? (bar.source === 'fuel' ? 'up' : 'right')}
                    choices={['right', 'left', 'up', 'down']}
                    labels={BAR_DIRECTION_WORDS}
                    testId={`screen-bar-${String(index)}-direction`}
                    onChange={(next) => set(['bars', index, 'direction'], next)}
                  />
                  <PlainIdField
                    label="Full bar picture"
                    value={typeof bar.picture === 'string' ? bar.picture : ''}
                    registry="texture"
                    testId={`screen-bar-${String(index)}-picture-plain`}
                    onCommit={(next) => set(['bars', index, 'picture'], next)}
                  />
                  <Button
                    className="text-xs"
                    data-testid={`screen-bar-${String(index)}-remove`}
                    onClick={() => {
                      setSelected(null);
                      set(
                        ['bars'],
                        bars.length === 1 ? undefined : bars.filter((_unused, i) => i !== index),
                      );
                    }}
                  >
                    Remove
                  </Button>
                </div>
                <InMore>
                  <TextField
                    label="Full bar picture"
                    value={bar.picture}
                    testId={`screen-bar-${String(index)}-picture`}
                    onCommit={(next) =>
                      set(
                        ['bars', index, 'picture'],
                        next ?? '',
                        typingKey(`/bars/${String(index)}/picture`),
                      )
                    }
                  />
                  <PlaceFields
                    x={typeof bar.x === 'number' ? bar.x : 0}
                    y={typeof bar.y === 'number' ? bar.y : 0}
                    testId={`screen-bar-${String(index)}-place`}
                    onCommit={(x, y) => move(`/bars/${String(index)}`, x, y)}
                  />
                </InMore>
                {at(['bars', index])}
              </div>
            );
          })}
          <Button
            className="self-start text-xs"
            data-testid="screen-add-bar"
            disabled={bars.length >= 4}
            title={bars.length >= 4 ? 'A screen has at most four bars.' : undefined}
            onClick={() =>
              set(
                ['bars'],
                [
                  ...bars,
                  {
                    source: 'progress',
                    x: Math.max(0, Math.trunc(size.width / 2) - 12),
                    y: 34,
                    picture: `${namespace}:gui/container/${name}_progress`,
                  },
                ],
              )
            }
          >
            Add a bar
          </Button>
          <p className="text-muted text-xs">
            A bar is its full picture, drawn cut by how far the work is or how much fuel is left.
          </p>
          {at(['bars'])}
        </Section>
        <Section title="Words" testId="screen-words">
          <div className="flex flex-wrap items-end gap-2">
            <ColourInput
              label="Title colour"
              value={layout.title.colour}
              testId="screen-title-colour"
              onCommit={(value) =>
                set(['title'], {
                  ...asObject(object.title),
                  x: layout.title.x - layout.left,
                  y: layout.title.y - layout.top,
                  colour: value,
                })
              }
            />
            <span className="text-muted text-xs">
              The title is the block’s name, or the name a player gave it on an anvil.
            </span>
          </div>
          <InMore>
            <PlaceFields
              x={layout.title.x - layout.left}
              y={layout.title.y - layout.top}
              testId="screen-title-place"
              onCommit={(x, y) => move('/title', x, y)}
            />
          </InMore>
          {at(['title'])}
          {labels.map((value, index) => {
            const label = asObject(value);
            const key = `label-${String(index)}`;
            return (
              <div
                key={key}
                className="flex flex-col gap-1"
                data-testid={`screen-label-${String(index)}`}
              >
                <div className="flex flex-wrap items-end gap-2">
                  <TextField
                    label="Words"
                    value={label.text}
                    testId={`screen-label-${String(index)}-text`}
                    onCommit={(next) =>
                      set(
                        ['labels', index, 'text'],
                        next ?? '',
                        typingKey(`/labels/${String(index)}/text`),
                      )
                    }
                  />
                  <ColourInput
                    label="Colour"
                    value={
                      typeof label.colour === 'number' ? label.colour : SCREEN_LAYOUT.labelGrey
                    }
                    testId={`screen-label-${String(index)}-colour`}
                    onCommit={(next) => set(['labels', index, 'colour'], next)}
                  />
                  <Button
                    className="text-xs"
                    data-testid={`screen-label-${String(index)}-remove`}
                    onClick={() => {
                      setSelected(null);
                      set(
                        ['labels'],
                        labels.length === 1
                          ? undefined
                          : labels.filter((_unused, i) => i !== index),
                      );
                    }}
                  >
                    Remove
                  </Button>
                </div>
                <InMore>
                  <PlaceFields
                    x={typeof label.x === 'number' ? label.x : 0}
                    y={typeof label.y === 'number' ? label.y : 0}
                    testId={`screen-label-${String(index)}-place`}
                    onCommit={(x, y) => move(`/labels/${String(index)}`, x, y)}
                  />
                </InMore>
                {at(['labels', index])}
              </div>
            );
          })}
          <Button
            className="self-start text-xs"
            data-testid="screen-add-label"
            disabled={labels.length >= 8}
            title={labels.length >= 8 ? 'A screen has at most eight lines of words.' : undefined}
            onClick={() => set(['labels'], [...labels, { text: 'Words', x: 8, y: 20 }])}
          >
            Add words
          </Button>
          {at(['labels'])}
        </Section>
        <Section title="Player inventory" testId="screen-player-inventory">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              data-testid="screen-inventory-shown"
              checked={inventoryShown}
              onChange={(event) =>
                set(['player_inventory'], event.target.checked ? undefined : false)
              }
            />
            Show the player’s own items under the screen
          </label>
          {inventoryShown && hasOwnInventoryPlace(data) && (
            <Button
              className="self-start text-xs"
              data-testid="screen-inventory-usual"
              onClick={() => set(['player_inventory'], undefined)}
            >
              Put it back in the usual place
            </Button>
          )}
          {inventoryShown && (
            <p className="text-muted text-xs">
              {`Drag the player’s items in the drawing to move them. Their usual place is ${String(geometry.inventory.aboveBottom)} pixels above the bottom of the screen.`}
            </p>
          )}
          {inventoryShown && layout.inventory !== null && (
            <InMore>
              <PlaceFields
                x={(layout.inventory[0] as [number, number])[0] - layout.left}
                y={(layout.inventory[0] as [number, number])[1] - layout.top}
                testId="screen-inventory-place"
                onCommit={(x, y) => move('/player_inventory', x, y)}
              />
            </InMore>
          )}
          {at(['player_inventory'])}
        </Section>
        <RunItSection run={run} users={users} />
      </section>
    </CommonSectionsContext.Provider>
  );
}
