/**
 * The parts of **What this mod does** (ADR 0151 D8; B1248), found by `import.meta.glob`, so a
 * later brief adds a part as a new `*.part.tsx` file in this folder and edits no shared file
 * (B1249's **What runs when**, B1250's mod card and code, B1251's numbers after a Play).
 *
 * A part module exports `part`: one {@link WhatsInModPart} or a list. The page shows the parts in
 * `order`, each under its title, and leaves out a part whose `shows` says it has nothing for the
 * mod. The orders in use (a new part takes a free number between them):
 *
 * | order | part |
 * |---|---|
 * | 10 | **Adds** (`adds.part.tsx`) |
 * | 20 | **Changes Minecraft's** (`changes.part.tsx`) |
 * | 25 | **Changes for other mods** (`changes.part.tsx`) |
 * | 30 | (B1249: **What runs when**) |
 * | 40 | **Recipes and drops** (`recipes.part.tsx`) |
 * | 50 | **World generation** (`worldgen.part.tsx`) |
 * | 60 | **Pictures, sounds and words** (`looks.part.tsx`) |
 * | 70 | **Kept as is** (`kept.part.tsx`) |
 * | 80 to 89 | (B1250: the mod's card and its code; B1251: what it registered) |
 * | 90 | **Credit and licence** (`credit.part.tsx`) |
 *
 * @packageDocumentation
 */

import type { ElementRef, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import type { ComponentType } from 'react';
import type { BringInPlaces } from '../../bring-in/places';
import type { VanillaAssetReader } from '../../preview/model-chain';
import type { MinecraftChangesView } from '../../session/minecraft-changes';
import type { ProjectSession } from '../../session/project-session';
import type { WhatsInModModel } from '../model';

/** What the page gives every part besides the model. */
export interface WhatsInModHost {
  /** The window's session (for parts that read more of the mod, such as its lowered files). */
  readonly session: ProjectSession;
  /** The saved project (the model is built from the expanded one). */
  readonly project: Project;
  /** The mod's folder, or `null` for one not saved yet. */
  readonly root: string | null;
  /** The mod's Minecraft version. */
  readonly target: Target;
  /** Opens an element in its Studio (where its live view follows every edit). */
  open(ref: ElementRef): void;
  /** Reads one of the mod's files (`assets/<namespace>/<path>`). */
  readAsset(namespace: string, path: string): Promise<Uint8Array>;
  /** The session's changes to Minecraft, once a pass has found any (Compare reads it). */
  readonly minecraftChanges: MinecraftChangesView | undefined;
  /** Minecraft's pictures and models from the user's own game, or `null` when not set up. */
  readonly vanillaAssets: VanillaAssetReader | null;
  /** Reads a file of the mod by its project path, for the live views' pictures. */
  readonly readProject?: (path: string) => Promise<Uint8Array | null>;
  /**
   * Where a brought-in file goes on the mod's version (B1242's places), loaded only for a mod
   * with files kept as is: **Make it editable** reads it.
   */
  readonly bringInPlaces?: BringInPlaces;
  /** Opens the Minecraft folder settings. */
  onSetUp(): void;
}

/** What a part is given. */
export interface WhatsInModPartProps {
  readonly model: WhatsInModModel;
  readonly host: WhatsInModHost;
}

/** One part of the page. */
export interface WhatsInModPart {
  /** Its id: the section's test id is `whats-in-mod-part-<id>`. */
  readonly id: string;
  /** Its place on the page (the table above). */
  readonly order: number;
  /** Its heading. */
  readonly title: string;
  /** Whether it has anything to show for the mod; the page leaves it out otherwise. */
  shows(model: WhatsInModModel, host: WhatsInModHost): boolean;
  /** The part itself. */
  readonly Part: ComponentType<WhatsInModPartProps>;
}

function isPart(entry: unknown): entry is WhatsInModPart {
  if (typeof entry !== 'object' || entry === null) return false;
  const part = entry as Partial<WhatsInModPart>;
  return (
    typeof part.id === 'string' &&
    typeof part.order === 'number' &&
    typeof part.title === 'string' &&
    typeof part.shows === 'function' &&
    (typeof part.Part === 'function' || (typeof part.Part === 'object' && part.Part !== null))
  );
}

/**
 * The parts of glob-imported part modules, in `order` (then by module path and entry order).
 *
 * @param modules - `import.meta.glob('./*.part.tsx', { eager: true })`: each exports `part`, one
 *   part or a list.
 * @throws Error If a module exports no part, or two parts share an id.
 */
export function collectParts(modules: Readonly<Record<string, unknown>>): WhatsInModPart[] {
  const out: WhatsInModPart[] = [];
  const ids = new Set<string>();
  for (const path of Object.keys(modules).sort()) {
    const exported = (modules[path] as { part?: unknown } | null | undefined)?.part;
    const list = Array.isArray(exported) ? exported : [exported];
    for (const entry of list) {
      if (!isPart(entry)) throw new Error(`${path} must export "part", a part of the page.`);
      if (ids.has(entry.id)) throw new Error(`${path}: two parts have the id "${entry.id}".`);
      ids.add(entry.id);
      out.push(entry);
    }
  }
  return out.sort((a, b) => a.order - b.order);
}

/** Every part of this folder. */
export const WHATS_IN_MOD_PARTS: readonly WhatsInModPart[] = collectParts(
  import.meta.glob('./*.part.tsx', { eager: true }),
);
