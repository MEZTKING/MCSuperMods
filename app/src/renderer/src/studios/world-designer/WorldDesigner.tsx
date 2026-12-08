/**
 * The World designer (ADR 0139 D7, D12, D14; B926): the Studio of `msm:world_design`, loaded as
 * a chunk of its own (`studios.tsx`). Controls in a column on the left, grouped, each group with
 * More options for its rarer controls; the live map large on the right (`DesignerMap.tsx`).
 *
 * - **Presets** at the top fill every control at once (`presets.ts`); the **kind of land**
 *   switches the controls shown: Minecraft's land shows only the controls ADR 0139 D3 lets it
 *   honour and says why the rest are hidden (L9); Caves only and Empty show only their own.
 * - **Find a control** filters the controls by their labels and search words (`words.ts`).
 * - **Dragging**: a held control changes a draft only, handed to the map at most every 100 ms;
 *   on release the draft is saved as one undo step (the changed top-level fields, coalesced).
 *   Any other change (a step, a switch, a preset) is saved at once.
 * - **Overworld, The Nether, The End** (ADR 0139 D18; B1035): the map's choice of dimension
 *   opens that dimension's groups in the control column (the overworld's eight, **The Nether**
 *   or **The End**); the Nether's and the End's controls show by what each is, and on a version
 *   without a Nether or End of a design's own the group says so in one sentence.
 * - **Hand off** (B925) sits under the controls; the entry points (B927) live elsewhere.
 * - A target without `worldgen.designer` has no World designer and says so.
 */

import type { Json } from '@msm/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MoreOptions } from '../../components/ui/MoreOptions';
import { matchesLocally } from '../../search/local-match';
import { stableKey } from '../../terrain/client';
import type { StudioProps } from '../types';
import { DesignerControlView, type EditApi, WhereLines } from './controls';
import DesignerMap, { type DesignerMapApi, type DesignerMapHooks } from './DesignerMap';
import {
  CONTROLS,
  changedKeys,
  type DesignDimension,
  type DesignerControl,
  type DesignerGroup,
  type DesignLand,
  endKind,
  groupsOf,
  hiddenFor,
  LAND_LABELS,
  LANDS,
  landOf,
  netherKind,
  showsOn,
  withLand,
} from './design-model';
import { HandOff } from './HandOff';
import type { DesignerPhase } from './map-requests';
import { applyPreset, PRESET_OF_LAND, PRESETS, presetById, presetOf } from './presets';
import {
  BUTTON_WORDS,
  CONTROL_WORDS,
  END_MIDDLE_LINE,
  END_WORDS,
  HIDDEN_WHY,
  LAND_WORDS,
  NETHER_BIOMES_LINE,
  NETHER_WORDS,
  NO_DIMENSION_LINE,
  PRESET_WORDS,
} from './words';

/** The coalesce key of the designer's saves (`studios.tsx` lists it). */
export const DESIGNER_COALESCE = 'world-designer';

/** A JSON Pointer token. */
function pointerOf(key: string): string {
  return `/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
}

/**
 * The controls a search finds on a design (plain and More options alike, of every dimension):
 * those its kind of land, its Nether and its End show.
 */
export function controlsMatching(
  query: string,
  land: DesignLand,
  data?: unknown,
): DesignerControl[] {
  if (query.trim() === '') return [];
  return CONTROLS.filter(
    (control) =>
      showsOn(control, land, data) &&
      matchesLocally(query, [control.label, ...(CONTROL_WORDS[control.id] ?? [])]),
  );
}

/**
 * The lines a Nether or End group starts with (ADR 0139 D16 to D18, L11, L12, L16): what the
 * choice is and whether its map needs the Minecraft folder, the Nether's biomes, the End's middle.
 */
function dimensionLines(group: DesignerGroup, data: unknown): readonly [string, string][] {
  if (group.id === 'nether') {
    const kind = netherKind(data);
    return [
      ['kind', NETHER_WORDS[kind]],
      ...(kind === 'minecraft' ? [] : [['biomes', NETHER_BIOMES_LINE] as [string, string]]),
    ];
  }
  if (group.id === 'end') {
    return [
      ['kind', END_WORDS[endKind(data)]],
      ['middle', END_MIDDLE_LINE],
    ];
  }
  return [];
}

/** Props of {@link WorldDesigner}: a Studio's, plus the map's test hooks. */
export type WorldDesignerProps = StudioProps & { readonly mapHooks?: DesignerMapHooks };

/** The World designer; see the module comment. */
export default function WorldDesigner(props: WorldDesignerProps) {
  const { element, target, project, onChange } = props;
  const saved = element.data as Json;
  const [draft, setDraft] = useState<Json>(saved);
  const draftRef = useRef<Json>(saved);
  const savedRef = useRef<Json>(saved);
  savedRef.current = saved;
  const [held, setHeld] = useState(false);
  const heldRef = useRef(false);
  const mapRef = useRef<DesignerMapApi | null>(null);

  // The saved design changed by anything but a held control (undo, a raw edit): show it.
  const savedKey = stableKey(saved);
  useEffect(() => {
    if (heldRef.current) return;
    if (stableKey(draftRef.current) === savedKey) return;
    draftRef.current = savedRef.current;
    setDraft(savedRef.current);
  }, [savedKey]);

  const commit = useCallback(
    (next: Json) => {
      const before = savedRef.current;
      const keys = changedKeys(before, next);
      const after = typeof next === 'object' && next !== null && !Array.isArray(next) ? next : {};
      for (const key of keys) {
        onChange(pointerOf(key), (after as Record<string, Json>)[key], {
          coalesce: DESIGNER_COALESCE,
        });
      }
    },
    [onChange],
  );

  const api = useMemo<EditApi>(
    () => ({
      edit(next: Json, phase: DesignerPhase) {
        draftRef.current = next;
        setDraft(next);
        if (phase === 'drag') {
          if (!heldRef.current) {
            heldRef.current = true;
            setHeld(true);
          }
          mapRef.current?.push(next, 'drag');
          return;
        }
        heldRef.current = false;
        setHeld(false);
        mapRef.current?.push(next, 'release');
        commit(next);
      },
      release() {
        if (!heldRef.current) return;
        heldRef.current = false;
        setHeld(false);
        mapRef.current?.push(draftRef.current, 'release');
        commit(draftRef.current);
      },
    }),
    [commit],
  );

  const [query, setQuery] = useState('');
  const [dimension, setDimension] = useState<DesignDimension>('overworld');
  const land = landOf(draft);
  const current = presetOf(draft);
  const found = useMemo(() => controlsMatching(query, land, draft), [query, land, draft]);
  const hidden = land === 'msm' ? [] : hiddenFor(land);

  if (target.worldgen.designer === undefined) {
    return (
      <p role="status" className="text-muted text-sm" data-testid="designer-no-facts">
        This Minecraft version offers no World designer. Switch the project to another version in
        its settings to design a world type.
      </p>
    );
  }

  const controlProps = {
    data: draft,
    land,
    target,
    designId: element.id,
    api,
  };
  return (
    // The controls beside the map once the editor is wide enough for both (ADR 0143 D19: the
    // controls at least 360 px), else the map under them.
    <div className="@container min-w-0" data-testid="world-designer">
      <div className="grid min-w-0 items-start gap-4 @5xl:grid-cols-[minmax(360px,440px)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3" data-testid="designer-controls">
          <section aria-label="Start from" className="flex flex-col gap-1">
            <h3 className="font-medium text-sm">Start from</h3>
            <div className="flex flex-wrap gap-1" data-testid="designer-presets">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`designer-preset-${preset.id}`}
                  aria-pressed={current?.id === preset.id}
                  title={`${preset.line} (${(PRESET_WORDS[preset.id] ?? []).join(', ')})`}
                  className={`min-h-[28px] rounded-control border px-2 text-sm ${
                    current?.id === preset.id
                      ? 'border-accent text-text'
                      : 'border-border text-muted'
                  }`}
                  onClick={() => api.edit(applyPreset(draft, preset), 'release')}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </section>

          <section aria-label={BUTTON_WORDS.land_kind?.label} className="flex flex-col gap-1">
            <h3 className="font-medium text-sm">{BUTTON_WORDS.land_kind?.label}</h3>
            <div role="radiogroup" className="flex flex-wrap gap-1" data-testid="designer-land">
              {LANDS.map((entry) => (
                // biome-ignore lint/a11y/useSemanticElements: a row of buttons reads better than radios here.
                <button
                  key={entry}
                  type="button"
                  role="radio"
                  aria-checked={entry === land}
                  data-testid={`designer-land-${entry}`}
                  className={`min-h-[28px] rounded-control border px-2 text-sm ${
                    entry === land ? 'border-accent text-text' : 'border-border text-muted'
                  }`}
                  onClick={() => {
                    if (entry === land) return;
                    const start = presetById(PRESET_OF_LAND[entry])?.data ?? {};
                    api.edit(withLand(draft, entry, start), 'release');
                  }}
                >
                  {LAND_LABELS[entry]}
                </button>
              ))}
            </div>
            <p className="text-muted text-sm" data-testid="designer-land-line">
              {LAND_WORDS[land]}
            </p>
            {hidden.length > 0 && land !== 'msm' ? (
              <p className="text-muted text-sm" data-testid="designer-hidden">
                {`${HIDDEN_WHY[land]} Hidden here: ${hidden.join(', ')}.`}
              </p>
            ) : null}
          </section>

          <div className="flex flex-col gap-1">
            <label className="text-sm" htmlFor="designer-find">
              {BUTTON_WORDS.find_control?.label}
            </label>
            <input
              id="designer-find"
              type="search"
              data-testid="designer-find"
              className="rounded border border-border bg-surface px-2 py-1 text-sm"
              placeholder="For example: sea, mountains, caves"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          {query.trim() !== '' ? (
            <section
              aria-label="Controls found"
              className="flex flex-col gap-3"
              data-testid="designer-found"
            >
              {found.length === 0 ? (
                <p className="text-muted text-sm">No control on this kind of land matches.</p>
              ) : (
                <>
                  {found.map((control) => (
                    <DesignerControlView key={control.id} control={control} {...controlProps} />
                  ))}
                  <MoreOptions storageKey="world-designer-found">
                    <WhereLines controls={found} designId={element.id} />
                  </MoreOptions>
                </>
              )}
            </section>
          ) : (
            groupsOf(dimension).map((group) => {
              // A version without a Nether or End of a design's own: one sentence, no control.
              const offered =
                group.dimension === 'overworld' ||
                target.worldgen.designer?.[group.dimension] !== undefined;
              const plain = offered
                ? CONTROLS.filter(
                    (control) =>
                      control.group === group.id && !control.more && showsOn(control, land, draft),
                  )
                : [];
              const more = offered
                ? CONTROLS.filter(
                    (control) =>
                      control.group === group.id && control.more && showsOn(control, land, draft),
                  )
                : [];
              if (offered && plain.length === 0 && more.length === 0) return null;
              return (
                <section
                  key={group.id}
                  aria-label={group.title}
                  className="flex flex-col gap-2 rounded border border-border p-2"
                  data-testid={`designer-group-${group.id}`}
                >
                  <h3 className="font-medium text-sm">{group.title}</h3>
                  <p className="text-muted text-sm">{group.why}</p>
                  {!offered ? (
                    <p className="text-sm" data-testid={`designer-${group.id}-none`}>
                      {NO_DIMENSION_LINE[group.dimension]}
                    </p>
                  ) : (
                    dimensionLines(group, draft).map(([key, line]) => (
                      <p
                        key={key}
                        className="text-muted text-sm"
                        data-testid={`designer-${group.id}-${key}-line`}
                      >
                        {line}
                      </p>
                    ))
                  )}
                  {plain.map((control) => (
                    <DesignerControlView key={control.id} control={control} {...controlProps} />
                  ))}
                  {plain.length > 0 || more.length > 0 ? (
                    <MoreOptions storageKey={`world-designer-${group.id}`}>
                      {more.map((control) => (
                        <DesignerControlView key={control.id} control={control} {...controlProps} />
                      ))}
                      <WhereLines controls={[...plain, ...more]} designId={element.id} />
                    </MoreOptions>
                  ) : null}
                </section>
              );
            })
          )}
          <HandOff project={project} element={element} target={target} onChange={onChange} />
        </div>
        {/* The one live map (ADR 0143 D21), held in view beside the controls. */}
        <div className="min-w-0 @5xl:sticky @5xl:top-0 @5xl:max-w-[calc(100vh-24rem)]">
          <DesignerMap
            project={project}
            element={element}
            kind={props.kind}
            target={target}
            held={held}
            apiRef={mapRef}
            dimension={dimension}
            onDimension={setDimension}
            {...(props.mapHooks === undefined ? {} : { hooks: props.mapHooks })}
          />
        </div>
      </div>
    </div>
  );
}
