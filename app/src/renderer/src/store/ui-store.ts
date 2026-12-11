/**
 * UI state (Zustand): the latest session snapshot plus purely visual state. Project data is
 * owned by the {@link ProjectSession}; this store only mirrors it.
 *
 * @packageDocumentation
 */

import {
  type ElementRef,
  findElement,
  type Problem,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import { create } from 'zustand';
import type { MinecraftProgress } from '../../../shared/ipc-channels';
import type { GameLocationList, LauncherSettings, MinecraftStatus } from '../../../shared/platform';
import type { SessionSnapshot } from '../session/project-session';

/** A transient message shown in the status bar. */
export interface StatusMessage {
  kind: 'info' | 'error';
  text: string;
  /** A button shown with the message (for example "Reveal" after an export). */
  action?: { label: string; run(): void } | undefined;
}

/** The editor area's tabs. */
export type EditorTab = 'form' | 'json';

/** The right dock's tabs (`plugins`: the plugins' panels, B852). */
export type RightDockTab = 'preview' | 'problems' | 'assistant' | 'plugins';

/** What the UI knows about the Minecraft installation and asset extraction. */
export interface MinecraftUiState {
  /** The last status read from main, or `null` before the first read. */
  status: MinecraftStatus | null;
  /** Progress of a running extraction, or `null` when none is running. */
  progress: MinecraftProgress | null;
  /**
   * The game locations main found (ADR 0019), or `null` before the first read or when they
   * could not be read. Refreshed with the status.
   */
  locations?: GameLocationList | null;
  /** The launcher folders the user added in Settings, or `null` before they are read. */
  launchers?: LauncherSettings | null;
}

/** The UI store's shape. */
export interface UiState {
  snapshot: SessionSnapshot | null;
  selectedId: ResourceLocation | null;
  /**
   * The kind of the selected element (ADR 0156 D7: two things of different kinds may share a
   * name), or `null` with no selection, or while the selected id is not in the project yet.
   */
  selectedKind: string | null;
  /** RFC 6901 pointer of the focused field in the selected element, or `null`. */
  selectedPointer: string | null;
  /**
   * The span within the value at {@link UiState.selectedPointer} to put the caret at (a
   * function problem's `range`), or `null`. Cleared whenever the pointer changes.
   */
  selectedRange: { start: number; end: number } | null;
  activeTab: EditorTab;
  rightDock: RightDockTab;
  /**
   * Whether the right dock shows beside Home while no mod is open (B970). Home takes the whole
   * window until something opens a dock tab ({@link UiState.setRightDock}); the dock's Close
   * button, or opening or closing a mod, hides it again. Ignored while a mod is open.
   */
  homeDockOpen: boolean;
  minecraft: MinecraftUiState;
  message: StatusMessage | null;
  /** Problems reported by the last export or install (cleared by the next one). */
  exportProblems: readonly Problem[];
  /** The namespace the last element was created in (New element dialog), or `null`. */
  lastNamespace: string | null;

  setSnapshot(snapshot: SessionSnapshot): void;
  /**
   * Selects an element (and optionally a field in it); clears the field otherwise. Give the
   * element as `{ id, kind }` when another shares its id; an id alone selects the one element
   * with it, or the first by kind order when two share it.
   */
  select(element: ResourceLocation | SelectedElement | null, pointer?: string | null): void;
  selectPointer(pointer: string | null): void;
  /**
   * Selects an element, switches to the Form tab and focuses `pointer` there; `range` puts
   * the caret at its start within that value (a function line's column).
   */
  navigateTo(
    element: ResourceLocation | SelectedElement,
    pointer: string | null,
    range?: { start: number; end: number } | null,
  ): void;
  setExportProblems(problems: readonly Problem[]): void;
  setActiveTab(tab: EditorTab): void;
  /** Selects a dock tab; with no mod open it also shows the dock beside Home (B970). */
  setRightDock(tab: RightDockTab): void;
  /** Hides the dock beside Home again (B970); a mod's dock is not affected. */
  closeHomeDock(): void;
  setMinecraftStatus(status: MinecraftStatus | null): void;
  setMinecraftProgress(progress: MinecraftProgress | null): void;
  setMinecraftLocations(locations: GameLocationList | null): void;
  setLauncherSettings(launchers: LauncherSettings | null): void;
  setMessage(message: StatusMessage | null): void;
  setLastNamespace(namespace: string | null): void;
}

/** An element named by its id and kind, as {@link UiState.select} takes it. */
export type SelectedElement = ElementRef & { readonly id: ResourceLocation };

/**
 * The kind of the element `id` of `project`: `kind` when the project has that element, else the
 * first kind by kind order that holds the id (ADR 0156 D4's reads), else `null`.
 */
export function selectedKindOf(
  project: Project | null | undefined,
  id: ResourceLocation | null,
  kind: string | null,
): string | null {
  if (project === null || project === undefined || id === null) return null;
  return findElement(project, id, kind ?? undefined)?.kind ?? null;
}

/** The id and kind a select or navigate call names, the kind resolved against `snapshot`. */
function selection(
  element: ResourceLocation | SelectedElement | null,
  snapshot: SessionSnapshot | null,
): { selectedId: ResourceLocation | null; selectedKind: string | null } {
  if (element === null) return { selectedId: null, selectedKind: null };
  if (typeof element !== 'string') return { selectedId: element.id, selectedKind: element.kind };
  return { selectedId: element, selectedKind: selectedKindOf(snapshot?.project, element, null) };
}

/** The UI store. */
export const useUiStore = create<UiState>()((set) => ({
  snapshot: null,
  selectedId: null,
  selectedKind: null,
  selectedPointer: null,
  selectedRange: null,
  activeTab: 'form',
  rightDock: 'problems',
  homeDockOpen: false,
  minecraft: { status: null, progress: null, locations: null, launchers: null },
  message: null,
  exportProblems: [],
  lastNamespace: null,
  setSnapshot: (snapshot) =>
    set((state) => {
      // The selected element by its id and kind (ADR 0156 D7); an id selected before its element
      // was in the project takes the kind it has now.
      const kind =
        state.selectedKind === null
          ? selectedKindOf(snapshot.project, state.selectedId, null)
          : selectedKindOf(snapshot.project, state.selectedId, state.selectedKind);
      const stillExists = state.selectedId !== null && kind !== null;
      // Opening or closing a mod hides the dock beside Home again (B970).
      const projectChanged =
        ((state.snapshot?.project ?? null) !== null) !== (snapshot.project !== null) ||
        (state.snapshot?.root ?? null) !== snapshot.root;
      const dock = projectChanged ? { homeDockOpen: false } : {};
      return stillExists
        ? { snapshot, ...dock, ...(kind === state.selectedKind ? {} : { selectedKind: kind }) }
        : {
            snapshot,
            ...dock,
            selectedId: null,
            selectedKind: null,
            selectedPointer: null,
            selectedRange: null,
          };
    }),
  select: (element, pointer = null) =>
    set((state) => ({
      ...selection(element, state.snapshot),
      selectedPointer: pointer,
      selectedRange: null,
    })),
  selectPointer: (selectedPointer) => set({ selectedPointer, selectedRange: null }),
  navigateTo: (element, selectedPointer, range = null) =>
    set((state) => ({
      ...selection(element, state.snapshot),
      selectedPointer,
      selectedRange: range,
      activeTab: 'form',
    })),
  setExportProblems: (exportProblems) => set({ exportProblems }),
  setActiveTab: (activeTab) => set({ activeTab }),
  setRightDock: (rightDock) => set({ rightDock, homeDockOpen: true }),
  closeHomeDock: () => set({ homeDockOpen: false }),
  setMinecraftStatus: (status) => set((state) => ({ minecraft: { ...state.minecraft, status } })),
  setMinecraftProgress: (progress) =>
    set((state) => ({ minecraft: { ...state.minecraft, progress } })),
  setMinecraftLocations: (locations) =>
    set((state) => ({ minecraft: { ...state.minecraft, locations } })),
  setLauncherSettings: (launchers) =>
    set((state) => ({ minecraft: { ...state.minecraft, launchers } })),
  setMessage: (message) => set({ message }),
  setLastNamespace: (lastNamespace) => set({ lastNamespace }),
}));
