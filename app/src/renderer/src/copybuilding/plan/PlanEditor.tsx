/**
 * The plan editor's fields (ADR 0145 D6, A13; B1127): the parts of a building plan as a list
 * (**Add a part**, the first open), and each part's fields in CQ18's order: size with the
 * outline's shape, floors, wall colour, roof (shape, colour, pitch), windows, doors, extras with
 * sails. Floor height, a band, corner posts, overhang, ridge, sill, parapet, where the part
 * stands, the outline's cuts and a block instead of a colour are under **More options**.
 *
 * Every change answers a new plan through `onChange`; From photos builds it and the view
 * follows. A colour field tells `onColourField` when it takes the focus, so a click on a photo
 * fills the wall or roof colour last chosen.
 *
 * @packageDocumentation
 */

import type { BuildingPlan, PlanFootprint, PlanMass, PlanMaterial } from '@msm/buildings/plan';
import { type ReactNode, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { MoreOptions } from '../../components/ui/MoreOptions';
import { field } from '../work';
import {
  addDoor,
  addMass,
  blockMaterial,
  changeMass,
  clampTo,
  colourMaterial,
  colourOf,
  firstChimney,
  firstPorch,
  MOST,
  RANGES,
  type Range,
  ROOF_SHAPE_WORDS,
  ROOF_SHAPES,
  removeDoor,
  removeMass,
  SHAPE_WORDS,
  SHAPES,
  SIDE_WORDS,
  SIDES,
  sizeOf,
  windowsOf,
  withDoor,
  withExtra,
  withFootprintNumber,
  withMember,
  withRoof,
  withShape,
  withSize,
  withWindows,
} from './plan-model';

/** The colour field a click on a photo fills. */
export interface ColourField {
  mass: number;
  field: 'walls' | 'roof';
}

export interface PlanEditorProps {
  plan: BuildingPlan;
  onChange(plan: BuildingPlan): void;
  /** The part shown open. */
  open: number;
  onOpen(index: number): void;
  onColourField(target: ColourField): void;
}

const row = 'flex flex-wrap items-center gap-2 text-sm';

/** A whole number kept in `range`. */
function NumberField(props: {
  label: string;
  value: number;
  range: Range;
  onChange(value: number): void;
  testId?: string;
}) {
  // What is typed, while it is typed: a field can be cleared before a new number goes in.
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="flex items-center gap-1 text-sm">
      {props.label}
      <input
        type="number"
        className={`${field} w-16`}
        min={props.range[0]}
        max={props.range[1]}
        value={text ?? props.value}
        onChange={(event) => {
          setText(event.target.value);
          const value = event.target.valueAsNumber;
          if (Number.isFinite(value) && value >= props.range[0] && value <= props.range[1]) {
            props.onChange(clampTo(value, props.range));
          }
        }}
        onBlur={(event) => {
          setText(null);
          if (event.target.value !== '') {
            props.onChange(clampTo(event.target.valueAsNumber, props.range));
          }
        }}
        data-testid={props.testId}
      />
    </label>
  );
}

/** A choice from a list of words. */
function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: readonly T[];
  words: Readonly<Record<T, string>>;
  onChange(value: T): void;
  testId?: string;
}) {
  return (
    <label className="flex items-center gap-1 text-sm">
      {props.label}
      <select
        className={field}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value as T)}
        data-testid={props.testId}
      >
        {props.options.map((option) => (
          <option key={option} value={option}>
            {props.words[option]}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A colour, or the block used in its place with a way back to a colour. */
function ColourInput(props: {
  label: string;
  material: PlanMaterial;
  onChange(material: PlanMaterial): void;
  onFocus?(): void;
  testId?: string;
}) {
  const colour = colourOf(props.material);
  if (colour === null) {
    return (
      <span className={row}>
        {props.label}: {props.material.block?.replace(/^minecraft:/, '')}
        <Button onClick={() => props.onChange(colourMaterial('#808080'))}>Use a colour</Button>
      </span>
    );
  }
  return (
    <label className="flex items-center gap-1 text-sm">
      {props.label}
      <input
        type="color"
        className="h-8 w-10 rounded-control border border-border-strong"
        value={colour}
        onFocus={props.onFocus}
        onClick={props.onFocus}
        onChange={(event) => props.onChange(colourMaterial(event.target.value))}
        data-testid={props.testId}
      />
      <span className="font-mono text-muted text-xs">{colour}</span>
    </label>
  );
}

/** A block in place of a colour (More options). */
function BlockInput(props: {
  label: string;
  material: PlanMaterial;
  onChange(m: PlanMaterial): void;
}) {
  return (
    <label className="flex items-center gap-1 text-sm">
      {props.label}
      <input
        className={`${field} w-40 font-mono`}
        placeholder="stone_bricks"
        defaultValue={props.material.block?.replace(/^minecraft:/, '') ?? ''}
        onBlur={(event) => {
          const text = event.target.value.trim();
          if (text !== '') props.onChange(blockMaterial(text));
        }}
      />
    </label>
  );
}

/** A material that may be left out (a band, corner posts): a box, then its colour. */
function OptionalColour(props: {
  label: string;
  material: PlanMaterial | undefined;
  onChange(material: PlanMaterial | undefined): void;
}) {
  return (
    <span className={row}>
      <label className="flex items-center gap-1">
        <input
          type="checkbox"
          checked={props.material !== undefined}
          onChange={(event) =>
            props.onChange(event.target.checked ? colourMaterial('#d8d2c4') : undefined)
          }
        />
        {props.label}
      </label>
      {props.material !== undefined && (
        <ColourInput label="Colour" material={props.material} onChange={props.onChange} />
      )}
    </span>
  );
}

/** A check box that adds or takes out one extra. */
function Extra(props: {
  label: string;
  on: boolean;
  onChange(on: boolean): void;
  children?: ReactNode;
}) {
  return (
    <span className={row}>
      <label className="flex items-center gap-1">
        <input
          type="checkbox"
          checked={props.on}
          onChange={(event) => props.onChange(event.target.checked)}
        />
        {props.label}
      </label>
      {props.on && props.children}
    </span>
  );
}

/** The outline's own numbers: an L's cut, a T's bar and stem, a U's court, a polygon's corners. */
function OutlineNumbers(props: { footprint: PlanFootprint; onChange(f: PlanFootprint): void }) {
  const f = props.footprint;
  const num = (
    label: string,
    key: 'cutWidth' | 'cutDepth' | 'barDepth' | 'stemWidth' | 'courtWidth' | 'courtDepth',
    value: number,
  ) => (
    <NumberField
      key={key}
      label={label}
      value={value}
      range={[1, 126]}
      onChange={(next) => props.onChange(withFootprintNumber(f, key, next))}
    />
  );
  switch (f.shape) {
    case 'l':
      return (
        <span className={row}>
          {num('Cut width', 'cutWidth', f.cutWidth)}
          {num('Cut depth', 'cutDepth', f.cutDepth)}
          <Choice
            label="Cut corner"
            value={f.cutCorner}
            options={['front_left', 'front_right', 'back_left', 'back_right'] as const}
            words={{
              front_left: 'Front left',
              front_right: 'Front right',
              back_left: 'Back left',
              back_right: 'Back right',
            }}
            onChange={(cutCorner) => props.onChange({ ...f, cutCorner })}
          />
        </span>
      );
    case 't':
      return (
        <span className={row}>
          {num('Back bar depth', 'barDepth', f.barDepth)}
          {num('Front stem width', 'stemWidth', f.stemWidth)}
        </span>
      );
    case 'u':
      return (
        <span className={row}>
          {num('Court width', 'courtWidth', f.courtWidth)}
          {num('Court depth', 'courtDepth', f.courtDepth)}
        </span>
      );
    case 'polygon':
      return (
        <label className="flex flex-col gap-1 text-sm">
          Corners (x,z in blocks; one corner after another)
          <input
            className={`${field} font-mono`}
            defaultValue={f.corners.map((corner) => corner.join(',')).join(' ')}
            onBlur={(event) => {
              const corners = event.target.value
                .trim()
                .split(/\s+/)
                .map((pair) => pair.split(',').map((v) => clampTo(Number(v), [0, 128])))
                .filter((pair) => pair.length === 2) as [number, number][];
              if (corners.length >= 3 && corners.length <= 12) props.onChange({ ...f, corners });
            }}
          />
        </label>
      );
    default:
      return null;
  }
}

/** One part's fields, in CQ18's order. */
function MassFields(props: {
  mass: PlanMass;
  index: number;
  onChange(mass: PlanMass): void;
  onColourField(target: ColourField): void;
}) {
  const { mass, index } = props;
  const set = props.onChange;
  const size = sizeOf(mass.footprint);
  const round = mass.footprint.shape === 'circle';
  const windows = windowsOf(mass);
  const extras = mass.extras ?? {};
  const { porch, sails } = extras;
  const roofSlopes = !['flat', 'dome', 'spire'].includes(mass.roof.shape);
  const ridged = ['gable', 'gambrel', 'shed'].includes(mass.roof.shape);
  const id = `copy-building-plan-${index}`;
  return (
    <div className="flex flex-col gap-2" data-testid={id}>
      <span className={row}>
        <Choice
          label="Shape"
          value={mass.footprint.shape}
          options={SHAPES}
          words={SHAPE_WORDS}
          onChange={(shape) => set({ ...mass, footprint: withShape(mass.footprint, shape) })}
        />
        <NumberField
          label={round ? 'Across' : 'Wide'}
          value={size.width}
          range={round ? RANGES.diameter : RANGES.side}
          onChange={(width) =>
            set({ ...mass, footprint: withSize(mass.footprint, width, size.depth) })
          }
          testId={`${id}-width`}
        />
        {!round && (
          <NumberField
            label="Deep"
            value={size.depth}
            range={RANGES.side}
            onChange={(depth) =>
              set({ ...mass, footprint: withSize(mass.footprint, size.width, depth) })
            }
            testId={`${id}-depth`}
          />
        )}
        <span className="text-muted text-xs">blocks (one block is one metre)</span>
      </span>
      <span className={row}>
        <NumberField
          label="Floors"
          value={mass.floors}
          range={RANGES.floors}
          onChange={(floors) => set({ ...mass, floors })}
          testId={`${id}-floors`}
        />
        <ColourInput
          label="Wall colour"
          material={mass.walls}
          onChange={(walls) => set({ ...mass, walls })}
          onFocus={() => props.onColourField({ mass: index, field: 'walls' })}
          testId={`${id}-walls`}
        />
      </span>
      <span className={row}>
        <Choice
          label="Roof"
          value={mass.roof.shape}
          options={ROOF_SHAPES}
          words={ROOF_SHAPE_WORDS}
          onChange={(shape) => set(withRoof(mass, { shape }))}
          testId={`${id}-roof`}
        />
        <ColourInput
          label="Roof colour"
          material={mass.roof.material}
          onChange={(material) => set(withRoof(mass, { material }))}
          onFocus={() => props.onColourField({ mass: index, field: 'roof' })}
          testId={`${id}-roof-colour`}
        />
        {roofSlopes && (
          <NumberField
            label="Pitch (degrees)"
            value={mass.roof.pitch ?? 40}
            range={RANGES.pitch}
            onChange={(pitch) => set(withRoof(mass, { pitch }))}
          />
        )}
      </span>
      <span className={row}>
        <NumberField
          label="Windows a side"
          value={windows.count}
          range={RANGES.windowCount}
          onChange={(count) => set(withWindows(mass, { count }))}
          testId={`${id}-windows`}
        />
        <NumberField
          label="Wide"
          value={windows.width ?? 1}
          range={RANGES.windowSize}
          onChange={(width) => set(withWindows(mass, { width }))}
        />
        <NumberField
          label="High"
          value={windows.height ?? 2}
          range={RANGES.windowSize}
          onChange={(height) => set(withWindows(mass, { height }))}
        />
        {(mass.windows?.length ?? 0) > 1 && (
          <span className="text-muted text-xs">
            and {(mass.windows?.length ?? 1) - 1} more window rows from the photos, kept as they are
          </span>
        )}
      </span>
      <div className="flex flex-col gap-1">
        {(mass.doors ?? []).map((door, at) => (
          <span key={at} className={row}>
            <Choice
              label={`Door ${at + 1}`}
              value={door.side}
              options={SIDES}
              words={SIDE_WORDS}
              onChange={(side) => set(withDoor(mass, at, { side }))}
            />
            <Choice
              label="Where"
              value={door.place ?? 'centre'}
              options={['left', 'centre', 'right'] as const}
              words={{ left: 'Left', centre: 'Middle', right: 'Right' }}
              onChange={(place) =>
                set(withDoor(mass, at, { place: place === 'centre' ? undefined : place }))
              }
            />
            <NumberField
              label="Wide"
              value={door.width ?? 1}
              range={RANGES.doorWidth}
              onChange={(width) => set(withDoor(mass, at, { width }))}
            />
            <Button onClick={() => set(removeDoor(mass, at))}>Take out</Button>
          </span>
        ))}
        {(mass.doors?.length ?? 0) < MOST.doors && (
          <span>
            <Button onClick={() => set(addDoor(mass))}>Add a door</Button>
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Extra
          label="Chimney"
          on={(extras.chimneys?.length ?? 0) > 0}
          onChange={(on) => set(withExtra(mass, 'chimneys', on ? [firstChimney(mass)] : undefined))}
        />
        <Extra
          label="Porch"
          on={extras.porch !== undefined}
          onChange={(on) => set(withExtra(mass, 'porch', on ? firstPorch(mass) : undefined))}
        >
          {porch !== undefined && (
            <>
              <Choice
                label="Side"
                value={porch.side}
                options={SIDES}
                words={SIDE_WORDS}
                onChange={(side) => set(withExtra(mass, 'porch', { ...porch, side }))}
              />
              <NumberField
                label="Steps"
                value={porch.steps}
                range={RANGES.porchSteps}
                onChange={(steps) => set(withExtra(mass, 'porch', { ...porch, steps }))}
              />
            </>
          )}
        </Extra>
        <Extra
          label="Battlements"
          on={extras.battlements === true}
          onChange={(on) => set(withExtra(mass, 'battlements', on ? true : undefined))}
        />
        <Extra
          label="Windmill sails"
          on={extras.sails !== undefined}
          onChange={(on) =>
            set(withExtra(mass, 'sails', on ? { length: 6, face: 'front' } : undefined))
          }
        >
          {sails !== undefined && (
            <>
              <NumberField
                label="Sail length"
                value={sails.length}
                range={RANGES.sail}
                onChange={(length) => set(withExtra(mass, 'sails', { ...sails, length }))}
              />
              <Choice
                label="On the"
                value={sails.face}
                options={SIDES}
                words={SIDE_WORDS}
                onChange={(face) => set(withExtra(mass, 'sails', { ...sails, face }))}
              />
            </>
          )}
        </Extra>
      </div>
      <MoreOptions storageKey="copy-building-plan">
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-1 text-sm">
            Name of this part
            <input
              className={field}
              maxLength={40}
              value={mass.name ?? ''}
              onChange={(event) =>
                set(
                  withMember(
                    mass,
                    'name',
                    event.target.value === '' ? undefined : event.target.value,
                  ),
                )
              }
            />
          </label>
          <span className={row}>
            <NumberField
              label="Floor height"
              value={mass.floorHeight ?? 4}
              range={RANGES.floorHeight}
              onChange={(floorHeight) => set({ ...mass, floorHeight })}
            />
            <NumberField
              label="Overhang"
              value={mass.roof.overhang ?? 1}
              range={RANGES.overhang}
              onChange={(overhang) => set(withRoof(mass, { overhang }))}
            />
            {ridged && (
              <Choice
                label="Ridge"
                value={mass.roof.ridge ?? 'across'}
                options={['across', 'front_to_back'] as const}
                words={{ across: 'Across the front', front_to_back: 'Front to back' }}
                onChange={(ridge) => set(withRoof(mass, { ridge }))}
              />
            )}
            {mass.roof.shape === 'flat' && (
              <NumberField
                label="Parapet"
                value={mass.roof.parapet ?? 0}
                range={RANGES.parapet}
                onChange={(parapet) => set(withRoof(mass, { parapet }))}
              />
            )}
            <NumberField
              label="Window sill"
              value={windows.sill ?? 1}
              range={RANGES.sill}
              onChange={(sill) => set(withWindows(mass, { sill }))}
            />
          </span>
          <OutlineNumbers
            footprint={mass.footprint}
            onChange={(footprint) => set({ ...mass, footprint })}
          />
          <OptionalColour
            label="A band between floors"
            material={mass.band}
            onChange={(band) => set(withMember(mass, 'band', band))}
          />
          <OptionalColour
            label="Corner posts"
            material={mass.cornerPosts}
            onChange={(cornerPosts) => set(withMember(mass, 'cornerPosts', cornerPosts))}
          />
          <span className={row}>
            Where it stands (blocks from the first part’s corner)
            {(['x', 'y', 'z'] as const).map((axis) => (
              <NumberField
                key={axis}
                label={axis.toUpperCase()}
                value={mass.at?.[axis] ?? 0}
                range={axis === 'y' ? RANGES.atY : RANGES.atXZ}
                onChange={(value) =>
                  set({ ...mass, at: { x: 0, y: 0, z: 0, ...mass.at, [axis]: value } })
                }
              />
            ))}
          </span>
          <span className={row}>
            A block instead of a colour:
            <BlockInput
              label="Walls"
              material={mass.walls}
              onChange={(walls) => set({ ...mass, walls })}
            />
            <BlockInput
              label="Roof"
              material={mass.roof.material}
              onChange={(material) => set(withRoof(mass, { material }))}
            />
          </span>
        </div>
      </MoreOptions>
    </div>
  );
}

/** See the module comment. */
export function PlanEditor(props: PlanEditorProps) {
  const { plan } = props;
  return (
    <div className="flex flex-col gap-2" data-testid="copy-building-plan-editor">
      <label className="flex items-center gap-2 text-sm">
        What it is
        <input
          className={field}
          maxLength={MOST.name}
          value={plan.name}
          onChange={(event) => props.onChange({ ...plan, name: event.target.value || 'Building' })}
          data-testid="copy-building-plan-name"
        />
      </label>
      <ul className="m-0 flex list-none flex-wrap gap-1 p-0" aria-label="Parts">
        {plan.masses.map((mass, index) => (
          <li key={index}>
            <Button
              aria-pressed={index === props.open}
              className={index === props.open ? 'border-accent' : ''}
              onClick={() => props.onOpen(index)}
            >
              {mass.name ?? `Part ${index + 1}`}
            </Button>
          </li>
        ))}
        {plan.masses.length < MOST.masses && (
          <li>
            <Button
              onClick={() => {
                props.onChange(addMass(plan));
                props.onOpen(plan.masses.length);
              }}
              data-testid="copy-building-plan-add-part"
            >
              Add a part
            </Button>
          </li>
        )}
      </ul>
      {plan.masses[props.open] !== undefined && (
        <section
          aria-label={plan.masses[props.open]?.name ?? `Part ${props.open + 1}`}
          className="flex flex-col gap-2 rounded border border-border p-2"
        >
          <MassFields
            key={props.open}
            mass={plan.masses[props.open] as PlanMass}
            index={props.open}
            onChange={(mass) => props.onChange(changeMass(plan, props.open, () => mass))}
            onColourField={props.onColourField}
          />
          {plan.masses.length > 1 && (
            <span>
              <Button
                onClick={() => {
                  props.onChange(removeMass(plan, props.open));
                  props.onOpen(0);
                }}
              >
                Take this part out
              </Button>
            </span>
          )}
        </section>
      )}
    </div>
  );
}
