/**
 * **Share my mod** (ADR 0083 D4; ADR 0159 D6): the toolbar's one press follows the mod's loader
 * choice through Export as a mod…'s own path, with that dialog's defaults. The loaders are the
 * dialog's rows ticked as it opens (as `loaderRows` gives them): a mod made for Fabric keeps the Fabric jar as
 * before, a mod made for NeoForge gets the NeoForge jar, and a mod made for both gets one jar each
 * (`<mod id>-<version>+fabric.jar`, `+neoforge.jar`). NeoForge on a version without a build is
 * refused in the dialog's words (`noNeoForgeLine`). Loaded on first use, never at first paint (ADR 0126 D4).
 *
 * @packageDocumentation
 */

import type { ProjectLoader } from '@msm/core/loaders';
import type { Problem, Target } from '@msm/plugin-api';
import { noNeoForgeLine } from '../components/wizard/loader-choice';

/** What Share my mod exports: the loaders, and why a loader of the mod is not exported. */
export interface SharePlan {
  /** The loaders to export, in the mod's order; empty when none can be. */
  loaders: ProjectLoader[];
  /** The dialog's reason for a loader left out (NeoForge without a build), or `null`. */
  refused: string | null;
}

/**
 * The loaders Share my mod exports for the open mod: Export as a mod…'s rows as the dialog opens
 * (`loaderRows`, without the dialog's chunk; the tests hold the two the same).
 *
 * @param loaders - The mod's loaders in its order (`ProjectSession.playLoaders`: Fabric alone when
 *   it names none), passed in so this chunk shares nothing with the first paint's.
 * @param target - Its version's facts.
 */
export function sharePlan(
  loaders: readonly ProjectLoader[],
  target: Pick<Target, 'mcVersion' | 'neoforge'> | null,
): SharePlan {
  const without = target !== null && target.neoforge === undefined;
  return {
    loaders: loaders.filter((loader) => loader === 'fabric' || !without),
    refused:
      without && target !== null && loaders.includes('neoforge')
        ? noNeoForgeLine(target.mcVersion)
        : null,
  };
}

/** Whether a plan is today's Fabric jar alone, saved as `<mod id>.jar` by the Fabric export. */
export function fabricAlone(plan: SharePlan): boolean {
  return plan.loaders.length === 1 && plan.loaders[0] === 'fabric';
}

/**
 * Said when nothing can be shared: the mod is made for NeoForge alone on a version NeoForge has
 * no build for.
 *
 * @param refused - The dialog's reason.
 */
export function shareRefusedLine(refused: string): string {
  return `Your mod could not be made: ${refused}.`;
}

/**
 * Said when errors block the export: nothing is saved.
 *
 * @param errors - How many things to fix.
 */
export function shareBlockedLine(errors: number): string {
  return `Your mod could not be made: ${errors} thing(s) to fix first. See Things to fix.`;
}

/**
 * What the window says once the file or files are saved, with the loaders' needs, a loader left
 * out by the version and how many things the NeoForge file leaves out.
 *
 * @param plan - What was exported.
 * @param problems - The export's problems (its `export.neoforge.left-out` warnings counted).
 */
export function shareSavedLine(plan: SharePlan, problems: readonly Problem[]): string {
  const { loaders } = plan;
  let text: string;
  if (loaders.length > 1) {
    text =
      'Your mod is saved as two files, one for Fabric and one for NeoForge. Friends put the one for their mod loader in their mods folder.';
  } else if (loaders[0] === 'neoforge') {
    text =
      'Your mod is saved as one file. Friends put it in their mods folder, in a Minecraft with NeoForge.';
  } else {
    text =
      'Your mod is saved as one file. Friends put it in their mods folder, next to Fabric’s mod library.';
  }
  if (plan.refused !== null) text = `${text} Only the Fabric file: ${plan.refused}.`;
  const leftOut = problems.filter((problem) => problem.code === 'export.neoforge.left-out').length;
  if (leftOut > 0) {
    text = `${text} ${leftOut} thing(s) are left out of the NeoForge file; Problems says which.`;
  }
  return text;
}

/** Share my mod's words for the export the window runs. */
export interface ShareWords {
  /** The message when `errors` things to fix block the export. */
  blocked(errors: number): string;
  /** The message once saved, from the export's problems. */
  saved(result: { problems: readonly Problem[] }): string;
  /** The bar under the toolbar once saved, with **Where is it?** for every file saved. */
  bar(result: SavedFiles, shell: Reveal): SharedBar;
}

/** Where the export saved its file or files (`ExportResult`, `ExportModResult`). */
export interface SavedFiles {
  location?: string | undefined;
  locations?: readonly string[] | undefined;
}

/** The window's way to show a file or open a folder in the file manager (`PlatformAdapter['shell']`). */
export interface Reveal {
  showItemInFolder(path: string): Promise<void>;
  /** Opens a folder MSM just saved to (main checks it); absent where the platform has none. */
  openFolder?(path: string): Promise<void>;
}

/** The bar's line and what **Where is it?** does. */
export interface SharedBar {
  line: string;
  show(): Promise<void>;
}

/** The bar's line for one file. */
export const SHARE_DONE_LINE =
  'Your mod is saved. Give the file to friends: they put it in their mods folder.';

/** The bar's line for a mod made for Both. */
export const SHARE_DONE_BOTH_LINE =
  'Your mod is saved as two files. Give the files to friends: one for Fabric, one for NeoForge. They put the one for their mod loader in their mods folder.';

/** A path's folder, for either kind of separator. */
function folderOf(path: string): string {
  return path.replace(/[\\/][^\\/]*$/, '');
}

/**
 * The bar once saved. **Where is it?** shows a single file selected in its folder. For a mod made
 * for Both whose two files are in one folder it opens that folder, so both files are in view (the
 * file manager can select one file only; ADR 0159 F10); when the files went to different folders,
 * each folder is shown with its file selected. Without `openFolder`, the first file is selected.
 *
 * @param result - Where the files were saved.
 * @param shell - The window's file manager call.
 */
export function sharedBar(result: SavedFiles, shell: Reveal): SharedBar {
  const files = result.locations ?? (result.location === undefined ? [] : [result.location]);
  const shown = new Map<string, string>();
  for (const file of files) if (!shown.has(folderOf(file))) shown.set(folderOf(file), file);
  return {
    line: files.length > 1 ? SHARE_DONE_BOTH_LINE : SHARE_DONE_LINE,
    show: async () => {
      const [folder] = shown.keys();
      if (files.length > 1 && shown.size === 1 && folder !== undefined && shell.openFolder) {
        // A drive's or the root's folder keeps its separator, as main's `dirname` gives it.
        await shell.openFolder(
          folder === '' ? '/' : /^[A-Za-z]:$/.test(folder) ? `${folder}\\` : folder,
        );
        return;
      }
      for (const file of shown.values()) await shell.showItemInFolder(file);
    },
  };
}

/**
 * Runs Share my mod: the plan for the open mod, its refusal said in words, or the window's export
 * (`run`) for its loaders, with no loaders for today's Fabric jar.
 *
 * @param loaders - The mod's loaders in its order.
 * @param target - Its version's facts.
 * @param say - The window's message.
 * @param run - The window's export with these words and loaders.
 */
export async function shareMod(
  loaders: readonly ProjectLoader[],
  target: Pick<Target, 'mcVersion' | 'neoforge'> | null,
  say: (message: { kind: 'error'; text: string }) => void,
  run: (words: ShareWords, loaders: ProjectLoader[] | undefined) => Promise<void>,
): Promise<void> {
  const plan = sharePlan(loaders, target);
  if (plan.loaders.length === 0) {
    say({ kind: 'error', text: shareRefusedLine(plan.refused ?? '') });
    return;
  }
  await run(
    {
      blocked: shareBlockedLine,
      saved: (result) => shareSavedLine(plan, result.problems),
      bar: sharedBar,
    },
    fabricAlone(plan) ? undefined : plan.loaders,
  );
}
