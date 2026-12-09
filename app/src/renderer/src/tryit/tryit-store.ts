/**
 * Try it's state outside the view (ADR 0085 D13, B390): whether the view is open, the test area
 * itself (so switching to a Studio and back keeps it), the hotbar, the "Smaller picture" choice
 * and whether the first-run card was seen. The area is not saved; closing the project resets it.
 * Only the card and the picture choice are kept in local storage; storage failures are ignored.
 *
 * Imported by the shell, so it holds the area by type only: the simulation stays in the lazy
 * Try it chunk.
 */

import type { Target } from '@msm/plugin-api';
import type { GamesProject, SimFiles } from '@msm/sim';
import { create } from 'zustand';
import type { TryItArea } from './session-source';

const STORAGE_KEY = 'msm.tryit.v1';

interface Stored {
  cardSeen?: boolean;
  smaller?: boolean;
}

function readStored(): Stored {
  try {
    const text = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (text === null || text === undefined) return {};
    const parsed = JSON.parse(text) as unknown;
    return typeof parsed === 'object' && parsed !== null ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

function writeStored(state: Pick<TryItState, 'cardSeen' | 'smaller'>): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        cardSeen: state.cardSeen,
        ...(state.smaller === null ? {} : { smaller: state.smaller }),
      }),
    );
  } catch {
    // Storage is unavailable: the choice lasts for this run only.
  }
}

/** What {@link TryItState.groundRequest} asks for. */
export type GroundRequest =
  | {
      readonly kind: 'generated';
      /** The world's key as the picker lists it (`dimension:<id>`, `preset:<id>:<dim>`), or `null`. */
      readonly sourceKey: string | null;
    }
  | {
      /** B642: a jigsaw structure's assembly as the ground (the assembly view's Walk in it). */
      readonly kind: 'assembled';
      /** The structure's id. */
      readonly structure: string;
      /** The seed the view showed, as typed. */
      readonly seed: string;
      /** No world to cut land from (kept so every request reads `sourceKey`). */
      readonly sourceKey: null;
    }
  | {
      /**
       * B911: one plain building (a structure template) as the ground, with or without a game:
       * the showroom's **See it in Try it** on the mod's building, or (with `games`) a
       * contraption's own building while its example is shown (**Open in Try it**).
       */
      readonly kind: 'building';
      /** The structure template's id. */
      readonly structure: string;
      /** The example's games side holding the building; absent: the mod's own. */
      readonly games?: GamesProject;
      /** No world to cut land from. */
      readonly sourceKey: null;
    };

// --- B742: what a Studio asks Try it to play once the area is ready (`play-request.ts`). ---
/**
 * A story started at a step (its lines run as the player), a game's round watched, or (B890) a
 * game type's library example played from the catalogue's **Try it** without adding it to a mod.
 */
export type PlayRequest =
  | { readonly kind: 'story'; readonly lines: readonly string[] }
  | { readonly kind: 'round'; readonly gameId: string }
  | { readonly kind: 'example'; readonly source: ExampleSource }
  /**
   * B889: a main lobby's visit: practice players arrive, choose a game the lobby's way (the
   * `pick`-th, from 1; the first by default), play its round and come back.
   */
  | { readonly kind: 'main-lobby'; readonly lobbyId: string; readonly pick?: number };
// --- end of B742's block. ---

/** A game type's example as Try it plays it (B890; `play-request.ts` `exampleSourceOf`). */
export interface ExampleSource {
  /** The game type's starter (what **Make this** makes). */
  readonly starterId: string;
  readonly exampleId: string;
  /** The example's name, as the banner says it. */
  readonly name: string;
  /** B911: the banner's sentence in place of "This is the example. Make this to change it." */
  readonly words?: string;
  /** Builds and lowers the example off the mod: its files, target, game id and games side. */
  load(): Promise<LoadedExample>;
}

/** An example built and lowered in memory (never added to the open mod). */
export interface LoadedExample {
  readonly files: SimFiles;
  readonly target: Target;
  /** The example's game (its round is the one played); `null` for a building without one (B911). */
  readonly gameId: string | null;
  /** B911: the building shown as the ground when the example has no game (a contraption). */
  readonly buildingId?: string;
  /** The example's games elements and structure templates. */
  readonly games: GamesProject;
}

/** The example Try it is showing in place of the mod (B890). */
export interface ShownExample {
  readonly starterId: string;
  readonly exampleId: string;
  readonly name: string;
  /** B911: the banner's own sentence, when the source gives one. */
  readonly words?: string;
}

/** The Try it store's shape. */
export interface TryItState {
  /** Whether the view is shown in the editor area. */
  open: boolean;
  /** The test area, made by the view on first open; `null` until then and after a reset. */
  area: TryItArea | null;
  /** The project root the area belongs to. */
  areaRoot: string | null;
  /** Hotbar slots the user filled from the picker, by slot index (0..8). */
  slots: Readonly<Record<number, string>>;
  /** The selected hotbar slot. */
  selected: number;
  /** "Smaller picture": `null` until chosen (the view then decides by the renderer). */
  smaller: boolean | null;
  /** Whether the first-run card was closed once. */
  cardSeen: boolean;
  /** B904: whether **Signal strength** draws the numbers over dust (on by default, F7). */
  signalStrength: boolean;
  setSignalStrength(on: boolean): void;
  /** B1160's seam (ADR 0147 D7, B1163): whether light and night are drawn; on by default. */
  light: boolean;
  setLight(on: boolean): void;
  /** B1160's seam (ADR 0147 D8, B1164): whether Minecraft's sounds play; on by default. */
  sounds: boolean;
  setSounds(on: boolean): void;
  /**
   * A ground the view should open its picker on once the area is ready (B587: a Studio's
   * **Walk in it** asks for My world generation on one of the project's worlds), or `null`.
   */
  groundRequest: GroundRequest | null;
  openView(): void;
  /** Opens the view with the ground picker on My world generation (`sourceKey`: the world). */
  walkIn(sourceKey: string | null): void;
  /** Opens the view and loads a jigsaw structure's assembly as the ground (B642). */
  walkInAssembled(structure: string, seed: string): void;
  /** B911: opens the view on one plain building as the ground (`games`: an example's). */
  tryBuilding(structure: string, games?: GamesProject): void;
  /** Forgets the request once the view has opened its picker. */
  clearGroundRequest(): void;
  close(): void;
  toggle(): void;
  setArea(area: TryItArea, root: string | null): void;
  /** Forgets the area (closing the project); the view is closed. */
  reset(): void;
  setSlot(index: number, id: string): void;
  select(index: number): void;
  setSmaller(smaller: boolean): void;
  seeCard(): void;
  // B742: Play from here and Watch a round (B749 wires the hub's button).
  playRequest: PlayRequest | null;
  /** Opens the view and plays `request` once the area is ready. */
  play(request: PlayRequest): void;
  clearPlayRequest(): void;
  /** B890: the example shown in place of the mod (its files in the area), or `null`. */
  example: ShownExample | null;
  /** Back to the mod: the area takes the mod's files again. */
  leaveExample(): void;
}

const stored = readStored();

export const useTryItStore = create<TryItState>((set, get) => ({
  open: false,
  area: null,
  areaRoot: null,
  slots: {},
  selected: 0,
  smaller: typeof stored.smaller === 'boolean' ? stored.smaller : null,
  cardSeen: stored.cardSeen === true,
  signalStrength: true,
  setSignalStrength(signalStrength) {
    set({ signalStrength });
  },
  light: true,
  setLight(light) {
    set({ light });
  },
  sounds: true,
  setSounds(sounds) {
    set({ sounds });
  },
  groundRequest: null,
  openView() {
    set({ open: true });
  },
  walkIn(sourceKey) {
    set({ open: true, groundRequest: { kind: 'generated', sourceKey } });
  },
  walkInAssembled(structure, seed) {
    set({ open: true, groundRequest: { kind: 'assembled', structure, seed, sourceKey: null } });
  },
  tryBuilding(structure, games) {
    set({
      open: true,
      groundRequest: {
        kind: 'building',
        structure,
        ...(games === undefined ? {} : { games }),
        sourceKey: null,
      },
    });
  },
  clearGroundRequest() {
    set({ groundRequest: null });
  },
  close() {
    set({ open: false });
  },
  toggle() {
    set({ open: !get().open });
  },
  setArea(area, root) {
    const before = get().area;
    if (before !== null && before !== area) before.dispose();
    set({ area, areaRoot: root });
  },
  reset() {
    get().area?.dispose();
    set({
      open: false,
      area: null,
      areaRoot: null,
      slots: {},
      selected: 0,
      groundRequest: null,
      playRequest: null,
      example: null,
    });
  },
  setSlot(index, id) {
    set({ slots: { ...get().slots, [index]: id } });
  },
  select(index) {
    set({ selected: index });
  },
  setSmaller(smaller) {
    set({ smaller });
    writeStored(get());
  },
  seeCard() {
    set({ cardSeen: true });
    writeStored(get());
  },
  // B742.
  playRequest: null,
  play(playRequest) {
    // B890: an example plays in place of the mod; anything else is the mod again.
    const example =
      playRequest.kind === 'example'
        ? {
            starterId: playRequest.source.starterId,
            exampleId: playRequest.source.exampleId,
            name: playRequest.source.name,
            ...(playRequest.source.words === undefined ? {} : { words: playRequest.source.words }),
          }
        : null;
    set({ open: true, playRequest, example });
  },
  clearPlayRequest() {
    set({ playRequest: null });
  },
  example: null,
  leaveExample() {
    set({ example: null });
  },
}));
