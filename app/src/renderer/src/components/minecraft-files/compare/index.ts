/**
 * The views of **Compare with Minecraft's** (ADR 0150 D7, B1225): each `*.compare.tsx` beside this
 * file exports `compare`, one {@link CompareEntry} (or a list), discovered here with
 * `import.meta.glob`, so a kind's own view (two crafting pictures, two advancement trees, two
 * structures: C2) is a new file and never edits a shared one. The view that takes two subjects
 * draws Minecraft's file and the user's side by side; the text view shows the two files' text
 * under More options for every file that is text. A lazy chunk: only `CompareView` loads it.
 *
 * @packageDocumentation
 */

import type { ComponentType } from 'react';

/** What a compare view draws: Minecraft's file and the user's at one pack path. */
export interface CompareSubject {
  /** The pack path (`assets/minecraft/textures/block/stone.png`). */
  readonly packPath: string;
  /** The kind of the element holding the change, for an element. */
  readonly kindId?: string;
  /** Minecraft's own file, read from the user's game when asked; `null` when it cannot be read. */
  readonly minecraft: Uint8Array | null;
  /** The user's file: the element's data as JSON text, or the project's own bytes. */
  readonly yours: Uint8Array | null;
  /** For a picture: Minecraft's `.png.mcmeta`, when it has one (a moving picture's timing). */
  readonly minecraftMeta?: Uint8Array | null;
  /** For a picture: the project's `.png.mcmeta`, when it has one. */
  readonly yoursMeta?: Uint8Array | null;
}

/** One compare view. */
export interface CompareEntry {
  readonly id: string;
  /**
   * `side-by-side` draws the two in the kind's own view (the first that accepts wins, by
   * `order`); `text` is shown under More options for every subject it accepts.
   */
  readonly place: 'side-by-side' | 'text';
  /** Lower first among side-by-side views that accept a subject. */
  readonly order?: number;
  accepts(subject: CompareSubject): boolean;
  readonly component: ComponentType<{ subject: CompareSubject }>;
}

function isEntry(value: unknown): value is CompareEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Partial<CompareEntry>;
  return (
    typeof entry.id === 'string' &&
    (entry.place === 'side-by-side' || entry.place === 'text') &&
    typeof entry.accepts === 'function' &&
    (typeof entry.component === 'function' ||
      (typeof entry.component === 'object' && entry.component !== null))
  );
}

/**
 * The entries of glob-imported compare modules, by module path then entry order.
 *
 * @param modules - `import.meta.glob('./*.compare.tsx', { eager: true })`: each exports
 *   `compare`, one entry or a list.
 * @throws Error If a module exports no entry, or an entry is not one.
 */
export function collectCompareViews(modules: Readonly<Record<string, unknown>>): CompareEntry[] {
  const out: CompareEntry[] = [];
  for (const path of Object.keys(modules).sort()) {
    const exported = (modules[path] as { compare?: unknown } | null | undefined)?.compare;
    const list = Array.isArray(exported) ? exported : [exported];
    for (const entry of list) {
      if (!isEntry(entry)) throw new Error(`${path} must export "compare", a compare view.`);
      out.push(entry);
    }
  }
  return out;
}

/** Every compare view of this folder. */
export const COMPARE_VIEWS: readonly CompareEntry[] = collectCompareViews(
  import.meta.glob('./*.compare.tsx', { eager: true }),
);

/** The views for `subject`: the first side-by-side view that accepts it, and the text views. */
export function compareViewsFor(
  subject: CompareSubject,
  views: readonly CompareEntry[] = COMPARE_VIEWS,
): { sideBySide: CompareEntry | null; text: CompareEntry[] } {
  const sideBySide =
    views
      .filter((view) => view.place === 'side-by-side' && view.accepts(subject))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0] ?? null;
  return {
    sideBySide,
    text: views.filter((view) => view.place === 'text' && view.accepts(subject)),
  };
}
