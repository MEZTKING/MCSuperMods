/**
 * The World designer's controls (ADR 0139 D4, D15; B926): one component per kind of control of
 * `design-model.ts` (slider, steps, switch, number, block) and the editors of the biome mix, the
 * one biome, the land kinds of my own, the noises and the Nether's and the End's biomes (B1035).
 * **Where it goes** (the file and field each changes) is listed under its group's More options
 * ({@link WhereLines}; ADR 0143 D16).
 *
 * A slider tells the screen whether it is held: changes while the pointer is down are `drag`
 * changes (the map draws a coarse picture at most every 100 ms and nothing is saved yet), and
 * letting go is the **release** that saves the change as one undo step and draws the full map.
 * A change made by the keys, a step, a switch or a box is a release at once.
 */

import type { DesignerBiome, Json, Target } from '@msm/plugin-api';
import { X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Button, iconButtonClass } from '../../components/ui/Button';
import { MoreOptions } from '../../components/ui/MoreOptions';
import { inputClass } from '../../forms';
import {
  type BiomeEntry,
  biomeList,
  type DesignerControl,
  type DesignLand,
  type DimensionBiomesControl,
  LOOKS,
  landIdFor,
  makeOwnLand,
  NOISES_BY_GROUP,
  type NumberControl,
  ORE_AMOUNTS,
  ORES,
  type OwnLand,
  ownLands,
  rangeOf,
  readControl,
  type SliderControl,
  type StepOption,
  type StepsControl,
  sharePercents,
  snap,
  valueAt,
  withBiomeList,
  withOwnLands,
  withValueAt,
  writeControl,
} from './design-model';
import type { DesignerPhase } from './map-requests';
import { BUTTON_WORDS, idName } from './words';

/** How a control hands on its changes. */
export interface EditApi {
  /** A change: `drag` while a control is held, `release` for a change that is done. */
  edit(next: Json, phase: DesignerPhase): void;
  /** The held control was let go (the screen saves the held change). */
  release(): void;
}

/** What every control receives. */
export interface ControlProps {
  readonly control: DesignerControl;
  readonly data: Json;
  readonly land: DesignLand;
  readonly target: Target;
  /** The design's path (`<ns>:<path>`), for Where it goes. */
  readonly designId: string;
  readonly api: EditApi;
}

/** A number in a control's readout: at most two decimals. */
export function formatValue(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** **Where it goes** for a control on a design. */
export function whereItGoes(control: DesignerControl, designId: string): string {
  const path = designId.includes(':') ? designId.slice(designId.indexOf(':') + 1) : designId;
  return control.where.replaceAll('<id>', path);
}

/**
 * The pointer handlers of a held control: down marks it held until the pointer is let go
 * anywhere, then the screen is told once.
 */
function useHeld(api: EditApi): {
  held(): boolean;
  onPointerDown(): void;
  onPointerUp(): void;
} {
  const held = useRef(false);
  const apiRef = useRef(api);
  apiRef.current = api;
  const end = useRef<() => void>(() => undefined);
  end.current = () => {
    if (!held.current) return;
    held.current = false;
    apiRef.current.release();
  };
  useEffect(() => {
    const onUp = (): void => end.current();
    globalThis.addEventListener?.('pointerup', onUp);
    globalThis.addEventListener?.('pointercancel', onUp);
    return () => {
      globalThis.removeEventListener?.('pointerup', onUp);
      globalThis.removeEventListener?.('pointercancel', onUp);
    };
  }, []);
  return {
    held: () => held.current,
    onPointerDown: () => {
      held.current = true;
    },
    onPointerUp: () => end.current(),
  };
}

/** The label, the Where it goes line and the control under them. */
function Field(props: {
  control: DesignerControl;
  designId: string;
  htmlFor?: string;
  readout?: ReactNode;
  children: ReactNode;
}) {
  const { control } = props;
  return (
    <div className="flex min-w-0 flex-col gap-1" data-testid={`designer-control-${control.id}`}>
      <div className="flex items-baseline justify-between gap-2">
        {props.htmlFor === undefined ? (
          <span className="text-sm">{control.label}</span>
        ) : (
          <label className="text-sm" htmlFor={props.htmlFor}>
            {control.label}
          </label>
        )}
        {props.readout}
      </div>
      {props.children}
    </div>
  );
}

/**
 * **Where it goes** for a group's controls (ADR 0143 D16): the file and field each changes, one
 * line a control, shown only under the group's More options (ids are not in the default view).
 */
export function WhereLines(props: { controls: readonly DesignerControl[]; designId: string }) {
  if (props.controls.length === 0) return null;
  return (
    <div className="flex flex-col gap-1" data-testid="designer-where-lines">
      <h4 className="font-medium text-sm">Where it goes</h4>
      <ul className="flex flex-col gap-1">
        {props.controls.map((control) => (
          <li key={control.id} className="flex flex-col text-sm">
            <span>{control.label}</span>
            <span
              className="text-muted [overflow-wrap:anywhere]"
              data-testid={`designer-where-${control.id}`}
            >
              {whereItGoes(control, props.designId)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A slider with its value and, for a field that may be left out, its switch. */
function SliderField(props: ControlProps & { control: SliderControl }) {
  const { control, data, land, api } = props;
  const id = useId();
  const pointer = useHeld(api);
  const value = readControl(data, control);
  const { min, max } = rangeOf(control, land);
  const on = control.optional === undefined || typeof value === 'number';
  const fallback = control.optional?.start ?? (min <= 0 && max >= 0 ? 0 : min);
  const numeric = typeof value === 'number' ? value : fallback;
  const set = (raw: number, phase: DesignerPhase): void =>
    api.edit(writeControl(data, control, snap(control, raw, land)), phase);
  return (
    <Field
      control={control}
      designId={props.designId}
      htmlFor={id}
      readout={
        <output
          className="text-muted text-xs tabular-nums"
          data-testid={`designer-${control.id}-value`}
        >
          {on
            ? `${formatValue(numeric)}${control.unit === undefined ? '' : ` ${control.unit}`}`
            : ''}
        </output>
      }
    >
      {control.optional !== undefined && (
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            className="size-[24px] shrink-0"
            data-testid={`designer-${control.id}-on`}
            checked={on}
            onChange={(event) =>
              api.edit(
                writeControl(
                  data,
                  control,
                  event.target.checked ? (control.optional as { start: number }).start : undefined,
                ),
                'release',
              )
            }
          />
          {on ? 'On' : control.optional.off}
        </label>
      )}
      <input
        id={id}
        type="range"
        data-testid={`designer-${control.id}`}
        className="w-full accent-[var(--color-accent,currentColor)]"
        min={min}
        max={max}
        step={control.step}
        value={numeric}
        disabled={!on}
        aria-valuetext={`${formatValue(numeric)}${control.unit === undefined ? '' : ` ${control.unit}`}`}
        onPointerDown={pointer.onPointerDown}
        onPointerUp={pointer.onPointerUp}
        onChange={(event) => set(Number(event.target.value), pointer.held() ? 'drag' : 'release')}
      />
      <div className="flex justify-between text-muted text-xs">
        <span>{control.low}</span>
        <span>{control.high}</span>
      </div>
    </Field>
  );
}

const sameValue = (a: Json | undefined, b: Json | null): boolean =>
  b === null ? a === undefined : JSON.stringify(a) === JSON.stringify(b);

/** A row of named steps. */
function StepsField(props: ControlProps & { control: StepsControl }) {
  const { control, data, api } = props;
  const value = readControl(data, control);
  return (
    <Field control={control} designId={props.designId}>
      <div role="radiogroup" aria-label={control.label} className="flex flex-wrap gap-1">
        {control.options.map((option, index) => {
          const chosen = sameValue(value, option.value);
          return (
            // biome-ignore lint/a11y/useSemanticElements: a row of buttons reads better than radios here.
            <button
              key={option.label}
              type="button"
              role="radio"
              aria-checked={chosen}
              data-testid={`designer-${control.id}-${index}`}
              className={`min-h-[28px] rounded-control border px-2 text-sm ${
                chosen ? 'border-accent text-text' : 'border-border text-muted'
              }`}
              onClick={() =>
                api.edit(writeControl(data, control, option.value ?? undefined), 'release')
              }
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

/** An on or off switch. */
function SwitchField(props: ControlProps) {
  const { control, data, api } = props;
  const id = useId();
  return (
    <Field control={control} designId={props.designId}>
      <label className="flex items-center gap-2 text-sm" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          className="size-[24px] shrink-0"
          data-testid={`designer-${control.id}`}
          checked={readControl(data, control) === true}
          onChange={(event) =>
            api.edit(
              writeControl(
                data,
                control,
                control.id === 'continents_on'
                  ? event.target.checked
                  : event.target.checked || undefined,
              ),
              'release',
            )
          }
        />
        {readControl(data, control) === true ? 'On' : 'Off'}
      </label>
    </Field>
  );
}

/** A number box; empty leaves the field out. */
function NumberField(props: ControlProps & { control: NumberControl }) {
  const { control, data, api } = props;
  const id = useId();
  const value = readControl(data, control);
  const shown = typeof value === 'number' ? String(value) : '';
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = (): void => {
    const trimmed = text.trim();
    if (trimmed === '') {
      if (value !== undefined) api.edit(writeControl(data, control, undefined), 'release');
      return;
    }
    let next = Number(trimmed);
    if (!Number.isFinite(next)) {
      setText(shown);
      return;
    }
    if (control.integer) next = Math.round(next);
    next = Math.min(control.max, Math.max(control.min, next));
    if (next !== value) api.edit(writeControl(data, control, next), 'release');
    else setText(shown);
  };
  return (
    <Field control={control} designId={props.designId} htmlFor={id}>
      <input
        id={id}
        inputMode="decimal"
        data-testid={`designer-${control.id}`}
        className={inputClass}
        placeholder="Left out: the plugin's own"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
      />
    </Field>
  );
}

/** A block from a short list. */
function BlockField(
  props: ControlProps & { control: DesignerControl & { options: readonly StepOption[] } },
) {
  const { control, data, api } = props;
  const id = useId();
  const value = readControl(data, control);
  const current = typeof value === 'string' ? value : 'minecraft:stone';
  const options = props.control.options.some((option) => option.value === current)
    ? props.control.options
    : [...props.control.options, { value: current, label: idName(current) }];
  return (
    <Field control={control} designId={props.designId} htmlFor={id}>
      <select
        id={id}
        data-testid={`designer-${control.id}`}
        className={inputClass}
        value={current}
        onChange={(event) => api.edit(writeControl(data, control, event.target.value), 'release')}
      >
        {options.map((option) => (
          <option key={String(option.value)} value={String(option.value)}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

// --- The biomes --------------------------------------------------------------------------------

const CLIMATE_LABELS: Readonly<Record<string, string>> = {
  frozen: 'Frozen',
  cold: 'Cold',
  temperate: 'Temperate',
  warm: 'Warm',
};

/** The vanilla biomes the target offers, by climate (empty without the fact). */
function biomeFacts(target: Target): readonly DesignerBiome[] {
  return target.worldgen.designer?.biomes ?? [];
}

/** A select of the target's biomes, grouped by climate, and the land kinds of my own. */
function BiomeSelect(props: {
  value: BiomeEntry;
  target: Target;
  lands: readonly OwnLand[];
  testId: string;
  label: string;
  kinds?: readonly DesignerBiome['kind'][];
  onPick(entry: { biome?: string; land?: string }): void;
}) {
  const facts = biomeFacts(props.target).filter(
    (biome) => props.kinds === undefined || props.kinds.includes(biome.kind),
  );
  const current =
    props.value.land !== undefined ? `land:${props.value.land}` : (props.value.biome ?? '');
  const known = facts.some((biome) => biome.id === current) || current.startsWith('land:');
  return (
    <select
      aria-label={props.label}
      data-testid={props.testId}
      className={inputClass}
      value={current}
      onChange={(event) => {
        const next = event.target.value;
        props.onPick(next.startsWith('land:') ? { land: next.slice(5) } : { biome: next });
      }}
    >
      {!known && current !== '' && <option value={current}>{idName(current)}</option>}
      {props.lands.length > 0 && (
        <optgroup label="Land kinds of my own">
          {props.lands.map((land) => (
            <option key={land.id} value={`land:${land.id}`}>
              {land.name}
            </option>
          ))}
        </optgroup>
      )}
      {['frozen', 'cold', 'temperate', 'warm'].map((climate) => {
        const list = facts.filter((biome) => biome.climate === climate);
        if (list.length === 0) return null;
        return (
          <optgroup key={climate} label={CLIMATE_LABELS[climate]}>
            {list.map((biome) => (
              <option key={biome.id} value={biome.id}>
                {idName(biome.id)}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );
}

type LayoutChoice = 'mix' | 'bands' | 'fixed' | 'like';

const LAYOUT_LABELS: Readonly<Record<LayoutChoice, string>> = {
  mix: 'Mixed by climate: each about its share',
  bands: 'In bands, coldest first',
  fixed: 'One biome everywhere',
  like: "Minecraft's own biomes (Like Minecraft)",
};

/** A share slider of the mix. */
function ShareSlider(props: {
  value: number;
  percent: number;
  label: string;
  testId: string;
  api: EditApi;
  onShare(share: number, phase: DesignerPhase): void;
}) {
  const pointer = useHeld(props.api);
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        aria-label={props.label}
        data-testid={props.testId}
        className="min-w-0 flex-1"
        value={props.value}
        onPointerDown={pointer.onPointerDown}
        onPointerUp={pointer.onPointerUp}
        onChange={(event) =>
          props.onShare(Number(event.target.value), pointer.held() ? 'drag' : 'release')
        }
      />
      <span className="w-12 text-right text-muted text-xs tabular-nums">{`${Math.round(props.percent)} %`}</span>
    </div>
  );
}

/** The biome mix: how the biomes are laid out, which ones, and how much of each. */
function BiomeMixField(props: ControlProps) {
  const { data, land, target, api } = props;
  const list = biomeList(data);
  const lands = ownLands(data);
  const layout = (valueAt(data, ['biomes', 'layout']) as LayoutChoice | undefined) ?? 'mix';
  const like = land === 'minecraft' && valueAt(data, ['minecraft', 'like_minecraft']) === true;
  const choice: LayoutChoice = like ? 'like' : layout;
  const choices: LayoutChoice[] =
    land === 'minecraft' ? ['mix', 'bands', 'fixed', 'like'] : ['mix', 'bands', 'fixed'];
  const percents = sharePercents(list);
  const layoutId = useId();
  const setList = (next: readonly BiomeEntry[], phase: DesignerPhase = 'release'): void =>
    api.edit(withBiomeList(data, next), phase);
  const facts = biomeFacts(target);
  const shown = choice === 'fixed' ? list.slice(0, 1) : list;

  const setLayout = (next: LayoutChoice): void => {
    let out = withValueAt(data, ['biomes', 'layout'], next === 'like' ? 'mix' : next);
    if (land === 'minecraft') {
      out = withValueAt(out, ['minecraft', 'like_minecraft'], next === 'like' ? true : undefined);
    }
    if (next !== 'like' && biomeList(out).length === 0) {
      out = withBiomeList(out, [{ biome: 'minecraft:plains', share: 100 }]);
    }
    api.edit(out, 'release');
  };
  const addBiome = (): void => {
    const used = new Set(list.map((entry) => entry.biome));
    const next = facts.find((biome) => biome.kind === 'land' && !used.has(biome.id));
    const share = list.length === 0 ? 100 : Math.round(100 / (list.length + 1));
    setList([...list, { biome: next?.id ?? 'minecraft:plains', share }]);
  };

  return (
    <Field control={props.control} designId={props.designId}>
      <label className="flex flex-col gap-1 text-xs" htmlFor={layoutId}>
        How they are laid out
        <select
          id={layoutId}
          data-testid="designer-biome-layout"
          className={inputClass}
          value={choice}
          onChange={(event) => setLayout(event.target.value as LayoutChoice)}
        >
          {choices.map((entry) => (
            <option key={entry} value={entry}>
              {LAYOUT_LABELS[entry]}
            </option>
          ))}
        </select>
      </label>
      {choice === 'like' ? (
        <p className="text-muted text-xs" data-testid="designer-like-minecraft">
          Minecraft's own biome layout. The map draws it after you have pressed Play once; until
          then it draws one biome.
        </p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="designer-biome-list">
          {shown.map((entry, index) => {
            const name =
              entry.land !== undefined
                ? (lands.find((own) => own.id === entry.land)?.name ?? entry.land)
                : idName(entry.biome ?? '');
            const climate = facts.find((biome) => biome.id === entry.biome);
            return (
              <li
                // Entries are edited in place; their order is their key.
                key={index}
                className="flex flex-col gap-1 rounded border border-border p-1.5"
                data-testid={`designer-biome-${index}`}
              >
                <div className="flex items-center gap-1">
                  <BiomeSelect
                    value={entry}
                    target={target}
                    lands={lands}
                    label={`Biome ${index + 1}`}
                    testId={`designer-biome-${index}-pick`}
                    onPick={(picked) =>
                      setList(
                        list.map((item, i) =>
                          i === index ? { ...picked, share: item.share } : item,
                        ),
                      )
                    }
                  />
                  {choice !== 'fixed' && (
                    <button
                      type="button"
                      className={iconButtonClass}
                      aria-label={`Remove ${name}`}
                      data-testid={`designer-biome-${index}-remove`}
                      disabled={list.length <= 1}
                      onClick={() => setList(list.filter((_, i) => i !== index))}
                    >
                      <X size={14} aria-hidden />
                    </button>
                  )}
                </div>
                {choice === 'mix' && (
                  <ShareSlider
                    value={Math.round(entry.share)}
                    percent={percents[index] ?? 0}
                    label={`How much ${name}`}
                    testId={`designer-biome-${index}-share`}
                    api={api}
                    onShare={(share, phase) =>
                      setList(
                        list.map((item, i) => (i === index ? { ...item, share } : item)),
                        phase,
                      )
                    }
                  />
                )}
                {entry.biome !== undefined && (
                  <div>
                    <Button
                      className="text-xs"
                      data-testid={`designer-biome-${index}-own`}
                      title={BUTTON_WORDS.make_own?.words.join(', ')}
                      onClick={() =>
                        api.edit(
                          makeOwnLand(data, index, `My ${name.toLowerCase()}`, climate),
                          'release',
                        )
                      }
                    >
                      Make it a land kind of my own
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {choice !== 'like' && choice !== 'fixed' && (
        <div>
          <Button data-testid="designer-add-biome" onClick={addBiome}>
            Add a biome
          </Button>
        </div>
      )}
      <p className="text-muted text-xs">
        Vanilla biomes keep their own ores and structures. Make one a land kind of my own to change
        them in this world type only.
      </p>
    </Field>
  );
}

/** One biome everywhere (Caves only and Empty). */
function BiomeOneField(props: ControlProps) {
  const { data, target, api } = props;
  const entry = biomeList(data)[0] ?? { biome: 'minecraft:plains', share: 100 };
  return (
    <Field control={props.control} designId={props.designId}>
      <BiomeSelect
        value={entry}
        target={target}
        lands={[]}
        label="The biome"
        testId="designer-biome-one"
        onPick={(picked) =>
          api.edit(
            withValueAt(
              withBiomeList(data, [{ ...picked, share: 100 }]),
              ['biomes', 'layout'],
              'fixed',
            ),
            'release',
          )
        }
      />
    </Field>
  );
}

// --- The Nether's and the End's biomes (B1035) ---------------------------------------------------

/** One biome of a Nether or End list. */
interface DimensionBiome {
  readonly biome: string;
  readonly share: number;
}

/** The biomes of a Nether or End list as the editor reads them. */
function dimensionBiomes(value: Json | undefined): {
  layout: 'mix' | 'fixed';
  list: DimensionBiome[];
} | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const list = Array.isArray(value.list) ? value.list : [];
  return {
    layout: value.layout === 'fixed' ? 'fixed' : 'mix',
    list: list.flatMap((entry) =>
      typeof entry === 'object' &&
      entry !== null &&
      !Array.isArray(entry) &&
      typeof entry.biome === 'string'
        ? [{ biome: entry.biome, share: typeof entry.share === 'number' ? entry.share : 0 }]
        : [],
    ),
  };
}

type DimensionLayout = 'mix' | 'fixed' | 'minecraft';

/**
 * The Nether's biomes or the End's outer biomes (ADR 0139 D16, D17): mixed with shares (each
 * about its share) or one biome everywhere, from the target's own list; the End's may be left
 * where Minecraft's End lays them.
 */
function DimensionBiomesField(props: ControlProps & { control: DimensionBiomesControl }) {
  const { control, data, target, api } = props;
  const facts =
    control.facts === 'nether'
      ? (target.worldgen.designer?.nether?.biomes ?? [])
      : (target.worldgen.designer?.end?.outerBiomes ?? []);
  const nameOf = (id: string): string => facts.find((biome) => biome.id === id)?.name ?? idName(id);
  const current = dimensionBiomes(readControl(data, control));
  const layout: DimensionLayout = current === null ? 'minecraft' : current.layout;
  const list = current?.list ?? [];
  const choices: DimensionLayout[] =
    control.optional === undefined ? ['mix', 'fixed'] : ['minecraft', 'mix', 'fixed'];
  const labels: Readonly<Record<DimensionLayout, string>> = {
    mix: 'Mixed: each about its share',
    fixed: 'One biome everywhere',
    minecraft: control.optional ?? '',
  };
  const percents = sharePercents(list);
  const layoutId = useId();
  const prefix = `designer-${control.id}`;
  const write = (
    next: { layout: 'mix' | 'fixed'; list: DimensionBiome[] } | null,
    phase: DesignerPhase = 'release',
  ): void =>
    api.edit(
      writeControl(data, control, next === null ? undefined : (next as unknown as Json)),
      phase,
    );
  const setLayout = (next: DimensionLayout): void => {
    if (next === 'minecraft') {
      write(null);
      return;
    }
    const start = list.length > 0 ? list : facts.map((biome) => ({ biome: biome.id, share: 1 }));
    write({
      layout: next,
      list: next === 'fixed' ? start.slice(0, 1).map((entry) => ({ ...entry, share: 100 })) : start,
    });
  };
  const used = new Set(list.map((entry) => entry.biome));
  const free = facts.filter((biome) => !used.has(biome.id));
  const shown = layout === 'fixed' ? list.slice(0, 1) : list;
  return (
    <Field control={control} designId={props.designId}>
      <label className="flex flex-col gap-1 text-xs" htmlFor={layoutId}>
        How they are laid out
        <select
          id={layoutId}
          data-testid={`${prefix}-layout`}
          className={inputClass}
          value={layout}
          onChange={(event) => setLayout(event.target.value as DimensionLayout)}
        >
          {choices.map((entry) => (
            <option key={entry} value={entry}>
              {labels[entry]}
            </option>
          ))}
        </select>
      </label>
      {layout === 'minecraft' ? null : (
        <ul className="flex flex-col gap-2" data-testid={`${prefix}-list`}>
          {shown.map((entry, index) => {
            const name = nameOf(entry.biome);
            return (
              <li
                // Entries are edited in place; their order is their key.
                key={index}
                className="flex flex-col gap-1 rounded border border-border p-1.5"
                data-testid={`${prefix}-${index}`}
              >
                <div className="flex items-center gap-1">
                  <select
                    aria-label={`${control.facts === 'nether' ? 'Nether' : 'Outer'} biome ${index + 1}`}
                    data-testid={`${prefix}-${index}-pick`}
                    className={inputClass}
                    value={entry.biome}
                    onChange={(event) =>
                      write({
                        layout,
                        list: list.map((item, i) =>
                          i === index ? { biome: event.target.value, share: item.share } : item,
                        ),
                      })
                    }
                  >
                    {facts.some((biome) => biome.id === entry.biome) ? null : (
                      <option value={entry.biome}>{name}</option>
                    )}
                    {facts
                      .filter((biome) => biome.id === entry.biome || !used.has(biome.id))
                      .map((biome) => (
                        <option key={biome.id} value={biome.id}>
                          {biome.name}
                        </option>
                      ))}
                  </select>
                  {layout === 'mix' && (
                    <button
                      type="button"
                      className={iconButtonClass}
                      aria-label={`Remove ${name}`}
                      data-testid={`${prefix}-${index}-remove`}
                      disabled={list.length <= 1}
                      onClick={() => write({ layout, list: list.filter((_, i) => i !== index) })}
                    >
                      <X size={14} aria-hidden />
                    </button>
                  )}
                </div>
                {layout === 'mix' && (
                  <ShareSlider
                    value={Math.round(entry.share)}
                    percent={percents[index] ?? 0}
                    label={`How much ${name}`}
                    testId={`${prefix}-${index}-share`}
                    api={api}
                    onShare={(share, phase) =>
                      write(
                        {
                          layout,
                          list: list.map((item, i) => (i === index ? { ...item, share } : item)),
                        },
                        phase,
                      )
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {layout === 'mix' && (
        <div>
          <Button
            data-testid={`${prefix}-add`}
            disabled={free.length === 0}
            onClick={() => {
              const next = free[0];
              if (next === undefined) return;
              write({
                layout,
                list: [...list, { biome: next.id, share: Math.round(100 / (list.length + 1)) }],
              });
            }}
          >
            Add a biome
          </Button>
        </div>
      )}
    </Field>
  );
}

// --- Land kinds of my own ------------------------------------------------------------------------

const TOP_BLOCKS: readonly StepOption[] = [
  { value: null, label: "The look's own" },
  { value: 'minecraft:grass_block', label: 'Grass block' },
  { value: 'minecraft:sand', label: 'Sand' },
  { value: 'minecraft:red_sand', label: 'Red sand' },
  { value: 'minecraft:snow_block', label: 'Snow block' },
  { value: 'minecraft:podzol', label: 'Podzol' },
  { value: 'minecraft:mycelium', label: 'Mycelium' },
  { value: 'minecraft:moss_block', label: 'Moss block' },
];

/** One land kind of my own. */
function OwnLandCard(props: {
  land: OwnLand;
  index: number;
  data: Json;
  target: Target;
  api: EditApi;
}) {
  const { land, index, data, target, api } = props;
  const lands = ownLands(data);
  const prefix = `designer-land-${index}`;
  const [name, setName] = useState(land.name);
  useEffect(() => setName(land.name), [land.name]);
  const update = (patch: Record<string, Json | undefined>): void => {
    const next = lands.map((entry, i) => {
      if (i !== index) return entry;
      const out: Record<string, Json> = { ...entry };
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) delete out[key];
        else out[key] = value;
      }
      return out as OwnLand;
    });
    api.edit(withOwnLands(data, next), 'release');
  };
  const ores = (land.ores ?? {}) as Record<string, Json>;
  const counts = (land.ore_counts ?? {}) as Record<string, Json>;
  const structures = Array.isArray(land.structures) ? (land.structures as string[]) : [];
  const facts = target.worldgen.designer;
  const nameId = useId();
  const lookId = useId();
  const topId = useId();
  const setOre = (ore: string, value: Json | null): void => {
    const next: Record<string, Json> = { ...ores };
    if (value === null) delete next[ore];
    else next[ore] = value;
    update({ ores: Object.keys(next).length === 0 ? undefined : next });
  };
  const setCount = (ore: string, text: string): void => {
    const next: Record<string, Json> = { ...counts };
    const value = Number(text);
    if (text.trim() === '' || !Number.isFinite(value)) delete next[ore];
    else next[ore] = Math.max(0, Math.min(256, Math.round(value)));
    update({ ore_counts: Object.keys(next).length === 0 ? undefined : next });
  };
  const remove = (): void => {
    const list = biomeList(data).filter((entry) => entry.land !== land.id);
    const out = withBiomeList(
      withOwnLands(
        data,
        lands.filter((_, i) => i !== index),
      ),
      list,
    );
    api.edit(out, 'release');
  };
  return (
    <li className="flex flex-col gap-2 rounded border border-border p-2" data-testid={prefix}>
      <div className="flex items-center gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs" htmlFor={nameId}>
          Its name
          <input
            id={nameId}
            className={inputClass}
            data-testid={`${prefix}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => {
              const trimmed = name.trim();
              if (trimmed !== '' && trimmed !== land.name) update({ name: trimmed });
              else setName(land.name);
            }}
          />
        </label>
        <Button data-testid={`${prefix}-remove`} onClick={remove}>
          {BUTTON_WORDS.remove_land?.label ?? 'Remove'}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs" htmlFor={lookId}>
          Its look
          <select
            id={lookId}
            className={inputClass}
            data-testid={`${prefix}-look`}
            value={String(land.look ?? 'plains')}
            onChange={(event) => update({ look: event.target.value })}
          >
            {LOOKS.map((look) => (
              <option key={String(look.value)} value={String(look.value)}>
                {look.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs" htmlFor={topId}>
          Top block
          <select
            id={topId}
            className={inputClass}
            data-testid={`${prefix}-top`}
            value={typeof land.top_block === 'string' ? land.top_block : ''}
            onChange={(event) => update({ top_block: event.target.value || undefined })}
          >
            {TOP_BLOCKS.map((block) => (
              <option
                key={String(block.value)}
                value={block.value === null ? '' : String(block.value)}
              >
                {block.label}
              </option>
            ))}
            {typeof land.top_block === 'string' &&
              !TOP_BLOCKS.some((block) => block.value === land.top_block) && (
                <option value={land.top_block}>{idName(land.top_block)}</option>
              )}
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-[24px] shrink-0"
          data-testid={`${prefix}-carvers`}
          checked={land.carvers === true}
          onChange={(event) => update({ carvers: event.target.checked })}
        />
        Caves and canyons carved into it (vanilla's carvers)
      </label>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-xs">Ores</legend>
        {ORES.filter(
          (ore) => facts?.ores[ore as keyof typeof facts.ores] !== undefined || facts === undefined,
        ).map((ore) => (
          <div key={ore} className="flex flex-wrap items-center gap-1 text-xs">
            <span className="w-16">{idName(ore)}</span>
            {ORE_AMOUNTS.map((amount) => {
              const chosen = sameValue(ores[ore], amount.value);
              return (
                <button
                  key={amount.label}
                  type="button"
                  aria-pressed={chosen}
                  data-testid={`${prefix}-ore-${ore}-${amount.label.toLowerCase()}`}
                  className={`min-h-[28px] rounded-control border px-1.5 ${
                    chosen ? 'border-accent text-text' : 'border-border text-muted'
                  }`}
                  onClick={() => setOre(ore, amount.value)}
                >
                  {amount.label}
                </button>
              );
            })}
          </div>
        ))}
      </fieldset>
      <details>
        <summary className="cursor-pointer text-xs">{`Structures that may start here (${structures.length})`}</summary>
        <div className="mt-1 grid grid-cols-2 gap-1 text-xs" data-testid={`${prefix}-structures`}>
          {(facts?.structures ?? []).map((structure) => (
            <label key={structure.id} className="flex items-center gap-1">
              <input
                type="checkbox"
                className="size-[24px] shrink-0"
                checked={structures.includes(structure.id)}
                onChange={(event) => {
                  const next = event.target.checked
                    ? [...structures, structure.id].sort()
                    : structures.filter((id) => id !== structure.id);
                  update({ structures: next.length === 0 ? undefined : next });
                }}
              />
              {idName(structure.id)}
            </label>
          ))}
        </div>
      </details>
      <MoreOptions storageKey={`world-designer-land-${index}`}>
        <p className="text-muted text-xs">{`Its biome file: worldgen/biome/<design>/${land.id}`}</p>
        <div className="grid grid-cols-2 gap-1 text-xs">
          {ORES.map((ore) => (
            <label key={ore} className="flex items-center gap-1">
              <span className="w-16">{`${idName(ore)} a chunk`}</span>
              <input
                className={inputClass}
                inputMode="numeric"
                data-testid={`${prefix}-count-${ore}`}
                defaultValue={typeof counts[ore] === 'number' ? String(counts[ore]) : ''}
                placeholder="Its step's own"
                onBlur={(event) => setCount(ore, event.target.value)}
              />
            </label>
          ))}
        </div>
      </MoreOptions>
    </li>
  );
}

/** The land kinds of my own (ADR 0139 D6). */
function LandsField(props: ControlProps) {
  const { data, target, api } = props;
  const lands = ownLands(data);
  const add = (): void => {
    const id = landIdFor(
      'my_land',
      lands.map((land) => land.id),
    );
    const land: OwnLand = { id, name: 'My land', look: 'plains', carvers: true };
    const list = biomeList(data);
    const share = list.length === 0 ? 100 : Math.round(100 / (list.length + 1));
    api.edit(
      withBiomeList(withOwnLands(data, [...lands, land]), [...list, { land: id, share }]),
      'release',
    );
  };
  return (
    <Field control={props.control} designId={props.designId}>
      {lands.length === 0 ? (
        <p className="text-muted text-xs">
          None yet. A land kind of my own is a biome this world type makes itself: its ores and
          structures change in this world type only.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lands.map((land, index) => (
            <OwnLandCard
              key={land.id}
              land={land}
              index={index}
              data={data}
              target={target}
              api={api}
            />
          ))}
        </ul>
      )}
      <div>
        <Button data-testid="designer-add-land" onClick={add}>
          {BUTTON_WORDS.add_land?.label ?? 'Add a land kind of my own'}
        </Button>
      </div>
    </Field>
  );
}

// --- The noises -----------------------------------------------------------------------------------

/** One noise's octave and amplitudes. */
function NoiseRow(props: { name: string; data: Json; api: EditApi }) {
  const { name, data, api } = props;
  const path = ['more', 'noises', name];
  const shape = valueAt(data, path) as { octave?: number; amplitudes?: number[] } | undefined;
  const octave = typeof shape?.octave === 'number' ? String(shape.octave) : '';
  const amplitudes = Array.isArray(shape?.amplitudes) ? shape.amplitudes.join(', ') : '';
  const write = (patch: {
    octave?: number | undefined;
    amplitudes?: number[] | undefined;
  }): void => {
    const next: Record<string, Json> = { ...(shape ?? {}) } as Record<string, Json>;
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) delete next[key];
      else next[key] = value;
    }
    api.edit(withValueAt(data, path, Object.keys(next).length === 0 ? undefined : next), 'release');
  };
  return (
    <div
      className="grid grid-cols-[6rem_4rem_1fr] items-center gap-1 text-xs"
      data-testid={`designer-noise-${name}`}
    >
      <span>{idName(name)}</span>
      <input
        aria-label={`${idName(name)}: lowest octave`}
        className={inputClass}
        defaultValue={octave}
        key={`o-${octave}`}
        placeholder="own"
        onBlur={(event) => {
          const text = event.target.value.trim();
          const value = Math.round(Number(text));
          write({
            octave:
              text === '' || !Number.isFinite(value)
                ? undefined
                : Math.max(-16, Math.min(0, value)),
          });
        }}
      />
      <input
        aria-label={`${idName(name)}: amplitudes`}
        className={inputClass}
        defaultValue={amplitudes}
        key={`a-${amplitudes}`}
        placeholder="own"
        onBlur={(event) => {
          const values = event.target.value
            .split(/[\s,]+/)
            .filter((part) => part !== '')
            .map(Number)
            .filter((value) => Number.isFinite(value));
          write({ amplitudes: values.length === 0 ? undefined : values.slice(0, 16) });
        }}
      />
    </div>
  );
}

/** The noises' octaves and amplitudes (More options; the ids stay fixed, ADR 0139 D2). */
function NoisesField(props: ControlProps) {
  const names = Object.values(NOISES_BY_GROUP).flat();
  return (
    <Field control={props.control} designId={props.designId}>
      <p className="text-muted text-xs">
        The lowest octave and one weight an octave, the first the largest. Left empty: the plugin's
        own. Changing them reshapes the same world: the noises keep their ids.
      </p>
      {names.map((name) => (
        <NoiseRow key={name} name={name} data={props.data} api={props.api} />
      ))}
    </Field>
  );
}

/** One control of any kind. */
export function DesignerControlView(props: ControlProps) {
  const control = props.control;
  switch (control.type) {
    case 'slider':
      return <SliderField {...props} control={control} />;
    case 'steps':
      return <StepsField {...props} control={control} />;
    case 'switch':
      return <SwitchField {...props} />;
    case 'number':
      return <NumberField {...props} control={control} />;
    case 'block':
      return <BlockField {...props} control={control} />;
    case 'biome_mix':
      return <BiomeMixField {...props} />;
    case 'biome_one':
      return <BiomeOneField {...props} />;
    case 'lands':
      return <LandsField {...props} />;
    case 'noises':
      return <NoisesField {...props} />;
    case 'dimension_biomes':
      return <DimensionBiomesField {...props} control={control} />;
  }
}
