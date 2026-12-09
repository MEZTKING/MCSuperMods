/**
 * The mock-up of a container's or machine's screen in Try it (ADR 0085 L11, B398). The game
 * opens vanilla's menus (ADR 0074 D1, ADR 0075 D4); the preview draws the same slots as plain
 * frames of its own (no Mojang picture), labelled "Mock-up": containers by their layout's rows
 * and columns, machines by the furnace's three slots. No item moves. Closing it (Close, Esc or
 * E) closes the screen in the simulation, which fires the container's `on_close`.
 *
 * A block that opens a project screen (ADR 0142 D2) shows that screen as the Screen Studio draws
 * it (`ScreenCopy`, over B1010's `ScreenDrawing`; B1011b), still, with the items the simulation
 * keeps in the block; the standard slots only when the screen is not in the project.
 *
 * Screens that work (B1165, ADR 0147): given the simulation's `ScreenView` and `onClick`, the
 * standard slots become working ones ({@link WorkingSlots}): items move by left, right and
 * shift clicks, a crafting table's result is taken, a furnace's flame and arrow fill. No
 * "Mock-up" label then; it stays on a project screen's drawing and without a view.
 *
 * Part of the lazy Try it chunk.
 */

import type { Json, Project, Target } from '@msm/plugin-api';
import { SCREEN_KIND } from '@msm/plugin-blocks-items';
import { containerItems, type OpenScreen, type ScreenClick, type ScreenView } from '@msm/sim';
import { ArrowRight, Flame, X } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import type { VanillaAssetReader } from '../preview/model-chain';
import { ScreenCopy, type ScreenCopyItem } from '../studios/blocks-items/ScreenThumbnail';
import { wordsOfId } from '../studios/screen/screen-model';

/** The label every mock-up screen carries (ADR 0085 L11). */
export const MOCK_UP_LABEL = 'Mock-up';
/** The line under the slots. */
export const MOCK_UP_NOTE = 'The game opens its own screen here. Items do not move in the preview.';

/** The words of a container layout. */
const LAYOUT_WORDS: Readonly<Record<string, string>> = {
  chest: 'chest screen',
  hopper: 'hopper screen',
  dispenser: 'dispenser screen',
};

/** The words of a machine menu. */
const MENU_WORDS: Readonly<Record<string, string>> = {
  furnace: 'furnace screen',
  blast_furnace: 'blast furnace screen',
  smoker: 'smoker screen',
};

/** What the screen stands for in words ("chest screen, 3 rows of 9"). */
export function screenWords(screen: Pick<OpenScreen, 'spec'>): string {
  const spec = screen.spec;
  if (spec.kind === 'machine') return MENU_WORDS[spec.menu] ?? `${spec.menu} screen`;
  if (spec.layout === 'chest') {
    const kind = spec.keepContents ? 'shulker box screen' : 'chest screen';
    return `${kind}, ${spec.rows} ${spec.rows === 1 ? 'row' : 'rows'} of 9`;
  }
  return LAYOUT_WORDS[spec.layout] ?? spec.layout;
}

/**
 * The line for a block that opens a project screen (ADR 0142 D2; B1011) that is not in the
 * project (or not given to the mock-up): Try it names it and shows the standard slots.
 */
export function ownScreenWords(id: string): string {
  return `In the game it opens your screen ${id}; Try it shows the standard slots here.`;
}

/** The line under a project screen's drawing, naming the screen in words. */
export function ownScreenDrawnWords(id: string): string {
  return `Your screen “${wordsOfId(id)}”, drawn as the game draws it. Items do not move in the preview.`;
}

/** The items a block keeps (its `Items`, as the simulation holds them), by slot. */
export function screenItemsOf(data: Record<string, Json> | undefined): ScreenCopyItem[] {
  return containerItems(data).map(({ slot, stack }) => ({
    slot,
    id: stack.id,
    count: stack.count,
  }));
}

/** The data of project screen `id` in `project`, or `undefined` when it is not there. */
export function projectScreenData(
  project: Project | null | undefined,
  id: string | undefined,
): Json | undefined {
  if (project === null || project === undefined || id === undefined) return undefined;
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind === SCREEN_KIND && element.id === id) return element.data;
    }
  }
  return undefined;
}

function Slot(props: { label?: string; large?: boolean }) {
  return (
    <span
      data-testid="tryit-screen-slot"
      role="img"
      aria-label={props.label}
      title={props.label}
      className={`block rounded-sm border-2 border-t-black/50 border-r-white/40 border-b-white/40 border-l-black/50 bg-black/20 ${props.large === true ? 'size-11' : 'size-8'}`}
    />
  );
}

/** The screen's name, the "Mock-up" label (not on a working screen) and Close. */
function ScreenHeader(props: { name: string; onClose(): void; working?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <strong data-testid="tryit-screen-title">{props.name}</strong>
      {props.working !== true && (
        <span
          data-testid="tryit-screen-label"
          className="rounded border border-warning px-1 text-xs text-warning"
        >
          {MOCK_UP_LABEL}
        </span>
      )}
      <span className="ml-auto" />
      <button
        type="button"
        aria-label="Close"
        data-testid="tryit-screen-close"
        className="cursor-pointer text-muted hover:text-text"
        onClick={props.onClose}
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

/** Props of {@link MockScreen}. */
export interface MockScreenProps {
  screen: OpenScreen;
  onClose(): void;
  /** The project, for the block's own screen (`msm:screen`); without it the standard slots. */
  project?: Project | null | undefined;
  /** The area's target, for its screen facts and resource folders. */
  target?: Pick<Target, 'client' | 'folders'> | undefined;
  /** Vanilla's pictures (the jar cache), or `null` when it is not set up. */
  vanilla?: VanillaAssetReader | null | undefined;
  /** Reads a project picture the lowered files do not hold. */
  readProjectAsset?: ((namespace: string, path: string) => Promise<Uint8Array | null>) | undefined;
  /** The items the simulation keeps in the block, by slot. */
  items?: readonly ScreenCopyItem[] | undefined;
  /** The working screen's slots (B1165); without it (or `null`) the mock-up. */
  view?: ScreenView | null | undefined;
  /** A click in the working screen; the caller acts it and draws again. */
  onClick?: ((click: ScreenClick) => void) | undefined;
  /** An item's name in words; default its id. */
  nameOf?: ((item: string) => string) | undefined;
  /** An item's small picture; default its name's first letters. */
  iconOf?: ((item: string) => ReactNode) | undefined;
}

/** The mock-up screen; see the module comment. */
export function MockScreen({ screen, onClose, ...props }: MockScreenProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  const spec = screen.spec;
  const ownData = projectScreenData(props.project, spec.ownScreen);
  const vanillaAssets = props.vanilla ?? null;
  const read = props.readProjectAsset;
  const source = useMemo(
    () => ({
      vanillaAssets,
      ...(read === undefined
        ? {}
        : {
            readProject: async (path: string) => {
              const match = /^assets\/([^/]+)\/(.+)$/.exec(path);
              if (match === null) return null;
              return await read(match[1] as string, match[2] as string).catch(() => null);
            },
          }),
    }),
    [vanillaAssets, read],
  );
  const own = spec.ownScreen !== undefined && ownData !== undefined;
  const view = props.view ?? null;
  const onClick = props.onClick;
  const working = view !== null && onClick !== undefined;
  // A working screen's items as the project screen's drawing shows them.
  const ownItems: readonly ScreenCopyItem[] | undefined = working
    ? view.slots.flatMap((stack, slot) =>
        stack === null ? [] : [{ slot, id: stack.id, count: stack.count }],
      )
    : props.items;
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={working ? screen.displayName : `${screen.displayName}: ${MOCK_UP_LABEL}`}
      data-working={working ? 'true' : undefined}
      data-testid="tryit-screen"
      data-screen={own ? 'own' : spec.kind === 'machine' ? 'machine' : spec.layout}
      tabIndex={-1}
      className="absolute top-1/2 left-1/2 z-30 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-2 rounded border border-border bg-panel p-3 text-sm shadow-lg"
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape' || event.code === 'KeyE') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <ScreenHeader name={screen.displayName} onClose={onClose} working={working} />
      {own && (
        <>
          <div data-testid="tryit-screen-own" data-screen-id={spec.ownScreen}>
            <ScreenCopy
              data={ownData}
              target={props.target}
              source={source}
              titleText={screen.displayName}
              items={ownItems}
              width={352}
              testId="tryit-screen-own-drawing"
            />
          </div>
          {!working && (
            <p className="text-xs text-muted">{ownScreenDrawnWords(spec.ownScreen as string)}</p>
          )}
        </>
      )}
      {working ? (
        <WorkingSlots
          view={view}
          onClick={onClick}
          columns={spec.kind === 'container' ? spec.columns : 9}
          nameOf={props.nameOf}
          iconOf={props.iconOf}
        />
      ) : (
        !own && <StandardSlots screen={screen} />
      )}
    </div>
  );
}

/** The standard slots of the vanilla screen the block stands for. */
function StandardSlots({ screen }: { screen: OpenScreen }) {
  const spec = screen.spec;
  return (
    <>
      <p className="text-xs text-muted">Stands for the game's {screenWords(screen)}.</p>
      {spec.ownScreen !== undefined && (
        <p className="text-xs text-muted" data-testid="tryit-screen-own">
          {ownScreenWords(spec.ownScreen)}
        </p>
      )}
      {spec.kind === 'container' ? (
        <div
          className="grid w-fit gap-0.5"
          style={{ gridTemplateColumns: `repeat(${spec.columns}, max-content)` }}
        >
          {Array.from({ length: spec.rows * spec.columns }, (_, index) => (
            <Slot key={index} label={`Slot ${index + 1}`} />
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="flex flex-col items-center gap-1">
            <Slot label="Input" />
            <Flame
              size={16}
              aria-hidden
              className={spec.power === 'fuel' ? 'text-muted' : 'text-muted/40'}
            />
            <Slot label={spec.power === 'fuel' ? 'Fuel' : 'Fuel (not used)'} />
          </div>
          <ArrowRight size={22} aria-hidden className="text-muted" />
          <Slot label="Output" large />
          <ul className="text-xs text-muted">
            <li>Input, fuel and output</li>
            <li>
              {spec.power === 'fuel'
                ? 'Burns fuel'
                : spec.power === 'redstone'
                  ? 'Works with redstone power; no fuel'
                  : 'Always works; no fuel'}
            </li>
          </ul>
        </div>
      )}
      <p className="text-xs text-muted">{MOCK_UP_NOTE}</p>
    </>
  );
}

// --- the working screen (B1165) -------------------------------------------------------------

type Stack = NonNullable<ScreenView['carried']>;

/** "12 Stone", or "Stone" for one. */
export function stackWords(stack: Stack, nameOf: (item: string) => string): string {
  const name = nameOf(stack.id);
  return stack.count === 1 ? name : `${stack.count} ${name}`;
}

/** A name's first letters, for a slot without a picture ("Oak Planks" is "OP"). */
export function initialsOf(name: string): string {
  const words = name
    .replace(/^[a-z0-9_.-]+:/, '')
    .split(/[\s_]+/)
    .filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

/** The cooker's slot names by index (input, fuel, output). */
const COOKER_SLOTS = ['Input', 'Fuel', 'Output'] as const;

/** Props of {@link WorkingSlots}. */
export interface WorkingSlotsProps {
  view: ScreenView;
  onClick(click: ScreenClick): void;
  /** A container's or bag's columns; 9 by default. */
  columns?: number;
  nameOf?: ((item: string) => string) | undefined;
  iconOf?: ((item: string) => ReactNode) | undefined;
  /** A hotbar slot that takes no click (a bag's own slot, B450). */
  lockedSlot?: number | undefined;
  /** The test id prefix: `tryit-screen` or `tryit-bag`. */
  testPrefix?: string;
}

/** Working slots: the screen's, the hotbar's, what the cursor holds and the screen's line. */
export function WorkingSlots(props: WorkingSlotsProps) {
  const { view, onClick } = props;
  const nameOf = props.nameOf ?? ((item: string) => item);
  const prefix = props.testPrefix ?? 'tryit-screen';
  const slot = (
    where: ScreenClick['where'],
    index: number | 'result',
    stack: Stack | null | undefined,
    label: string,
    options: { large?: boolean; locked?: boolean } = {},
  ) => (
    <WorkingSlot
      key={`${where}-${index}`}
      stack={stack ?? null}
      label={label}
      large={options.large === true}
      locked={options.locked === true}
      testId={where === 'hotbar' ? `${prefix}-hotbar-slot` : `${prefix}-slot`}
      nameOf={nameOf}
      iconOf={props.iconOf}
      onClick={(button, shift) => onClick({ where, slot: index, button, shift })}
    />
  );
  let screen: ReactNode;
  if (view.kind === 'cooker') {
    const [input, fuel, output] = [0, 1, 2].map((index) => view.slots[index]);
    screen = (
      <div className="flex items-center gap-3">
        <div className="flex flex-col items-center gap-1">
          {slot('screen', 0, input, COOKER_SLOTS[0])}
          <Meter
            testId={`${prefix}-flame`}
            label="Fuel left"
            value={view.burn ?? 0}
            lit={view.lit === true}
            icon={<Flame size={16} aria-hidden />}
          />
          {slot('screen', 1, fuel, COOKER_SLOTS[1])}
        </div>
        <Meter
          testId={`${prefix}-arrow`}
          label="Cooking"
          value={view.cook ?? 0}
          lit={(view.cook ?? 0) > 0}
          icon={<ArrowRight size={22} aria-hidden />}
        />
        {slot('screen', 2, output, COOKER_SLOTS[2], { large: true })}
      </div>
    );
  } else if (view.kind === 'crafting') {
    screen = (
      <div className="flex items-center gap-3">
        <div className="grid w-fit grid-cols-3 gap-0.5">
          {Array.from({ length: 9 }, (_, index) =>
            slot('screen', index, view.slots[index], `Grid slot ${index + 1}`),
          )}
        </div>
        <ArrowRight size={22} aria-hidden className="text-muted" />
        {slot('screen', 'result', view.result, 'Result', { large: true })}
      </div>
    );
  } else {
    screen = (
      <div
        className="grid w-fit gap-0.5 self-center"
        style={{ gridTemplateColumns: `repeat(${props.columns ?? 9}, max-content)` }}
      >
        {view.slots.map((stack, index) => slot('screen', index, stack, `Slot ${index + 1}`))}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2" data-testid={`${prefix}-working`}>
      {screen}
      <p className="text-xs text-muted">Your hotbar:</p>
      <div className="grid w-fit grid-cols-9 gap-0.5 self-center">
        {Array.from({ length: 9 }, (_, index) =>
          slot('hotbar', index, view.hotbar[index], `Hotbar slot ${index + 1}`, {
            locked: index === props.lockedSlot,
          }),
        )}
      </div>
      <p className="text-xs text-muted" aria-live="polite" data-testid={`${prefix}-carried`}>
        {view.carried === null
          ? 'Click a slot to pick up; right-click for half or one; Shift-click to move.'
          : `Holding ${stackWords(view.carried, nameOf)}; click a slot to put it down.`}
      </p>
      {view.note !== undefined && (
        <p className="text-xs text-warning" data-testid={`${prefix}-note`}>
          {view.note}
        </p>
      )}
    </div>
  );
}

/** One working slot: a button that takes left, right and shift clicks. */
function WorkingSlot(props: {
  stack: Stack | null;
  label: string;
  large: boolean;
  locked: boolean;
  testId: string;
  nameOf(item: string): string;
  iconOf?: ((item: string) => ReactNode) | undefined;
  onClick(button: ScreenClick['button'], shift: boolean): void;
}) {
  const { stack } = props;
  const words = stack === null ? 'empty' : stackWords(stack, props.nameOf);
  const label = `${props.label}: ${words}${props.locked ? ' (locked while open)' : ''}`;
  return (
    <button
      type="button"
      data-testid={props.testId}
      data-item={stack?.id ?? ''}
      data-count={stack?.count ?? 0}
      aria-label={label}
      title={label}
      disabled={props.locked}
      className={`relative grid cursor-pointer place-items-center rounded-sm border-2 border-t-black/50 border-r-white/40 border-b-white/40 border-l-black/50 text-xs disabled:cursor-default ${props.locked ? 'bg-warning/30' : 'bg-black/20'} ${props.large ? 'size-11' : 'size-8'}`}
      onClick={(event) => props.onClick('left', event.shiftKey)}
      onContextMenu={(event) => {
        event.preventDefault();
        if (!props.locked) props.onClick('right', event.shiftKey);
      }}
    >
      {stack !== null && (
        <>
          <span aria-hidden>{props.iconOf?.(stack.id) ?? initialsOf(props.nameOf(stack.id))}</span>
          {stack.count > 1 && (
            <span aria-hidden className="absolute right-0.5 bottom-0 font-semibold text-xs">
              {stack.count}
            </span>
          )}
        </>
      )}
    </button>
  );
}

/** A cooker's flame or arrow, filled from the bottom or the left as it goes (0 to 1). */
function Meter(props: {
  testId: string;
  label: string;
  value: number;
  lit: boolean;
  icon: ReactNode;
}) {
  const percent = Math.round(Math.min(1, Math.max(0, props.value)) * 100);
  return (
    <span
      role="img"
      aria-label={`${props.label}: ${percent} %`}
      data-value={percent}
      data-testid={props.testId}
      data-lit={props.lit ? 'true' : 'false'}
      className={`relative grid place-items-center ${props.lit ? 'text-warning' : 'text-muted/40'}`}
    >
      {props.icon}
      <span
        aria-hidden
        className="absolute bottom-0 left-0 h-1 bg-warning"
        style={{ width: `${percent}%` }}
      />
    </span>
  );
}
