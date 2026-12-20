/**
 * **Export as a mod…** (ADR 0026; ADR 0159 D6, B1412): one row a mod loader of the mod's loaders
 * (`msm.loaders`, Fabric when the mod names none), each saying what its jar gets and what a
 * NeoForge jar leaves out, with the exporter's declared options under More options (ADR 0027 D2).
 * A mod made for Fabric alone sees one row and the dialog it always had. The host runs the export
 * and asks where to save each jar. Presentational: the host owns the session and the export.
 *
 * Loaded on first use (ADR 0126 D4): the window imports the shared parts from
 * `exporter-options.tsx`, re-exported here for the dialog's tests.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { type ProjectLoader, projectLoaders } from '@msm/core/loaders';
import type { ElementKind, ExporterOption, Project, Target } from '@msm/plugin-api';
import { useEffect, useId, useState } from 'react';
import { useUiStore } from '../store/ui-store';
import { LicenceShareLines } from './bring-in/LicenceShareLines';
import { defaultOptionValues, ExporterOptionFields } from './exporter-options';
import { Modal } from './NewElementDialog';
import { Button } from './ui/Button';
import { MoreOptions } from './ui/MoreOptions';
import { CheckOtherVersionsLine } from './upgrade/CheckOtherVersionsLine';
import { noNeoForgeLine } from './wizard/loader-choice';

export {
  defaultOptionValues,
  ExporterOptionFields,
  type ExporterOptionFieldsProps,
  GECKOLIB_DOWNLOAD_MESSAGE,
  GECKOLIB_MISSING_CODE,
  GECKOLIB_TEST_DOWNLOAD_MESSAGE,
  projectNeedsGeckolib,
} from './exporter-options';

export interface ExportModDialogProps {
  /** The content-jar exporter's declared options. */
  options: readonly ExporterOption[];
  /**
   * Whether the project has entities: the jar then also nests GeckoLib, which needs a one-off
   * download, and the dialog says so.
   */
  hasEntities?: boolean;
  /**
   * Whether the jar nests GeckoLib (ADR 0072 D5, `projectNeedsGeckolib`). `false` with
   * entities shows {@link FABRIC_JAR_VANILLA_RENDERER_NOTE} instead of the GeckoLib note;
   * absent keeps the GeckoLib note for any entity.
   */
  needsGeckolib?: boolean;
  /** The open mod: its loaders come from its settings (absent: Fabric alone). */
  project?: Project | null;
  /** The mod's version: whether it has NeoForge, and its test build (`Target.neoforge`). */
  target?: Pick<Target, 'mcVersion' | 'neoforge'> | null;
  /**
   * The kinds, for what a NeoForge jar leaves out (`ElementKind.neoforgeLeftOut`) and its notes
   * (`ElementKind.neoforgeNote`, FX14); with the
   * lowering's target, so the sentences are the export's own.
   */
  leftOut?: { kinds: { get(kindId: string): ElementKind | undefined }; target: Target };
  /** Runs today's Fabric export with the chosen values (every declared option is present). */
  onExport(values: Record<string, Json>): void;
  /**
   * Runs the export for the ticked loaders, when they are anything but Fabric alone (ADR 0159 D6);
   * absent: only the Fabric export is offered.
   */
  onExportMod?(values: Record<string, Json>, loaders: readonly ProjectLoader[]): void;
  onClose(): void;
  /** Opens **Move to another Minecraft version** at its other versions (ADR 0136 D7). */
  onCheckOtherVersions?(): void;
  /** **Publish to Modrinth…** with the chosen values (ADR 0152 D1); absent hides the button. */
  onPublish?(values: Record<string, Json>): void;
}

/** Beside **Publish to Modrinth…** (ADR 0152 D1). */
export const FABRIC_JAR_PUBLISH_LINE = 'Or put it on Modrinth for players to find.';

/** The dialog's title. */
export const FABRIC_JAR_DIALOG_TITLE = 'Save the mod as a file';

/** The dialog's first line: what it does, in the user's words (ADR 0130 D2). */
export const FABRIC_JAR_DIALOG_INTRO =
  'Saves your whole mod as one file (a .jar). Put it in the mods folder of a Minecraft that has Fabric, or give it to friends.';

/** Explains what the jar holds and needs in game, in plain words. */
export const FABRIC_JAR_DIALOG_NOTE =
  'The file holds your mod’s blocks, items, mobs, pictures and rules. Players need Minecraft with Fabric to use it.';

/** The same, by the mods' own names (under More options). */
export const FABRIC_JAR_REQUIREMENTS =
  'Players need Fabric Loader and Fabric API in their mods folder.';

/** Shown when the mod has mobs (ADR 0029 D4). */
export const FABRIC_JAR_GECKOLIB_NOTE =
  'Your mod has mobs, so the file also holds GeckoLib, which draws their models and animations. MCSuperMods downloads GeckoLib once from Modrinth and keeps it for later.';

/** Shown when the mod has mobs but none needs GeckoLib on this version (ADR 0072 D5). */
export const FABRIC_JAR_VANILLA_RENDERER_NOTE =
  'Your mod’s mobs are drawn by MCSuperMods’ own renderer on this Minecraft version, so the file needs no GeckoLib.';

/** The first line of a mod made for NeoForge or for both loaders (ADR 0159 D6). */
export const MOD_DIALOG_INTRO =
  'Saves your whole mod as one file (a .jar) for each mod loader you tick. Put each file in the mods folder of a Minecraft that has that loader, or give them to friends.';

/** What every jar holds, for a mod made for NeoForge or for both. */
export const MOD_DIALOG_NOTE =
  'Each file holds your mod’s blocks, items, mobs, pictures and rules, the same in each.';

/** What each loader's jar gets and needs, one line a row. */
export const LOADER_ROW_WORDS: Readonly<Record<ProjectLoader, { label: string; line: string }>> = {
  fabric: {
    label: 'Fabric',
    line: 'For Minecraft with Fabric. Players also need Fabric’s mod library in their mods folder.',
  },
  neoforge: {
    label: 'NeoForge',
    line: 'For Minecraft with NeoForge. Players need nothing else.',
  },
};

/** Said under the NeoForge row when the version's NeoForge build is a test (`beta`) build. */
export const NEOFORGE_ROW_TEST_BUILD = "Made with NeoForge's test build.";

/** What NeoForge players need, by name (under More options). */
export const NEOFORGE_REQUIREMENTS = 'Players need NeoForge only: the file holds the rest.';

/** One row of the dialog: a loader, whether it can be exported here and why not. */
export interface LoaderRow {
  loader: ProjectLoader;
  /** Why this version cannot have the loader's jar, or `null`. */
  reason: string | null;
  /** NeoForge's test build. */
  testBuild: boolean;
}

/**
 * The dialog's rows: the mod's loaders in its order (Fabric alone when it names none), NeoForge
 * greyed with "NeoForge has no build for Minecraft <version> yet" on a version without it.
 *
 * @param project - The open mod, or nothing (Fabric alone).
 * @param target - Its version's facts.
 */
export function loaderRows(
  project: Pick<Project, 'settings'> | null | undefined,
  target: Pick<Target, 'mcVersion' | 'neoforge'> | null | undefined,
): LoaderRow[] {
  const loaders =
    project === null || project === undefined
      ? ['fabric' as const]
      : projectLoaders(project.settings ?? {});
  return loaders.map((loader) => ({
    loader,
    reason:
      loader === 'neoforge' &&
      target !== null &&
      target !== undefined &&
      target.neoforge === undefined
        ? noNeoForgeLine(target.mcVersion)
        : null,
    testBuild: loader === 'neoforge' && target?.neoforge === 'beta',
  }));
}

/** The NeoForge jar's left-out sentences and notes (FX14), read once the exporter loads. */
function useLeftOut(
  project: Project | null | undefined,
  leftOut: ExportModDialogProps['leftOut'],
  wanted: boolean,
): { leftOut: readonly string[]; notes: readonly string[] } {
  const [sentences, setSentences] = useState<{
    leftOut: readonly string[];
    notes: readonly string[];
  }>({ leftOut: [], notes: [] });
  useEffect(() => {
    if (!wanted || project === null || project === undefined || leftOut === undefined) return;
    let live = true;
    void import('../session/export-mod')
      .then(async (neoforge) => {
        const input = { project, kinds: leftOut.kinds, target: leftOut.target };
        return Promise.all([neoforge.neoforgeLeftOut(input), neoforge.neoforgeNotes(input)]);
      })
      .then(([found, notes]) => {
        const unique = (entries: readonly { sentence: string }[]) => [
          ...new Set(entries.map((entry) => entry.sentence)),
        ];
        if (live) setSentences({ leftOut: unique(found), notes: unique(notes) });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [project, leftOut, wanted]);
  return sentences;
}

export function ExportModDialog({
  options,
  hasEntities,
  needsGeckolib,
  project,
  target,
  leftOut,
  onExport,
  onExportMod,
  onClose,
  onCheckOtherVersions,
  onPublish,
}: ExportModDialogProps) {
  const [values, setValues] = useState<Record<string, Json>>(() => defaultOptionValues(options));
  const changes = useUiStore((state) => state.snapshot?.minecraftChanges?.records.length ?? 0);
  const base = useId();
  const rows = loaderRows(project, target);
  const fabricOnly = rows.length === 1 && rows[0]?.loader === 'fabric';
  const [ticked, setTicked] = useState<ReadonlySet<ProjectLoader>>(
    () => new Set(rows.filter((row) => row.reason === null).map((row) => row.loader)),
  );
  const chosen = rows
    .filter((row) => row.reason === null && ticked.has(row.loader))
    .map((row) => row.loader);
  const neoforgeWords = useLeftOut(project, leftOut, chosen.includes('neoforge'));
  const all = (): Record<string, Json> => ({ ...defaultOptionValues(options), ...values });
  return (
    <Modal
      title={FABRIC_JAR_DIALOG_TITLE}
      error={null}
      size="medium"
      testId="fabric-jar-dialog"
      submitLabel="Export…"
      busy={chosen.length === 0}
      onCancel={onClose}
      onSubmit={() => {
        if (chosen.length === 1 && chosen[0] === 'fabric') onExport(all());
        else if (chosen.length > 0) onExportMod?.(all(), chosen);
      }}
    >
      <p className="text-sm" data-testid="fabric-jar-dialog-intro">
        {fabricOnly ? FABRIC_JAR_DIALOG_INTRO : MOD_DIALOG_INTRO}
      </p>
      <p className="text-muted text-sm">{fabricOnly ? FABRIC_JAR_DIALOG_NOTE : MOD_DIALOG_NOTE}</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm" data-testid="mod-loader-rows">
        {rows.map((row) => {
          const words = LOADER_ROW_WORDS[row.loader];
          return (
            <li key={row.loader} data-testid={`mod-loader-row-${row.loader}`}>
              <div className="flex items-start gap-2">
                {!fabricOnly && (
                  <input
                    id={`${base}-${row.loader}`}
                    type="checkbox"
                    className="mt-1"
                    data-testid={`mod-loader-tick-${row.loader}`}
                    checked={row.reason === null && ticked.has(row.loader)}
                    disabled={row.reason !== null}
                    onChange={(event) => {
                      const next = new Set(ticked);
                      if (event.target.checked) next.add(row.loader);
                      else next.delete(row.loader);
                      setTicked(next);
                    }}
                  />
                )}
                <span className="flex flex-col">
                  {fabricOnly ? (
                    <span className="font-semibold">{words.label}</span>
                  ) : (
                    <label htmlFor={`${base}-${row.loader}`} className="font-semibold">
                      {words.label}
                    </label>
                  )}
                  <span className="text-muted">{row.reason ?? words.line}</span>
                  {row.reason === null && row.testBuild && (
                    <span className="text-muted text-xs" data-testid="mod-loader-test-build">
                      {NEOFORGE_ROW_TEST_BUILD}
                    </span>
                  )}
                  {row.loader === 'neoforge' &&
                    row.reason === null &&
                    neoforgeWords.leftOut.map((sentence) => (
                      <span
                        key={sentence}
                        className="text-muted text-xs"
                        data-testid="mod-loader-left-out"
                      >
                        Left out: {sentence}
                      </span>
                    ))}
                  {row.loader === 'neoforge' &&
                    row.reason === null &&
                    neoforgeWords.notes.map((sentence) => (
                      <span
                        key={sentence}
                        className="text-muted text-xs"
                        data-testid="mod-loader-note"
                      >
                        Note: {sentence}
                      </span>
                    ))}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {changes > 0 && (
        <p className="text-sm" data-testid="fabric-jar-minecraft-changes">
          Changes {changes} of Minecraft&apos;s own files.
        </p>
      )}
      <LicenceShareLines testId="fabric-jar-licence" />
      {hasEntities === true && needsGeckolib !== false && (
        <p className="text-muted text-sm" data-testid="fabric-jar-geckolib-note">
          {FABRIC_JAR_GECKOLIB_NOTE}
        </p>
      )}
      {hasEntities === true && needsGeckolib === false && (
        <p className="text-muted text-sm" data-testid="fabric-jar-vanilla-renderer-note">
          {FABRIC_JAR_VANILLA_RENDERER_NOTE}
        </p>
      )}
      {onPublish && (
        <p
          className="flex flex-wrap items-center gap-2 text-sm"
          data-testid="fabric-jar-publish-line"
        >
          {FABRIC_JAR_PUBLISH_LINE}
          <Button data-testid="fabric-jar-publish" onClick={() => onPublish(all())}>
            Publish to Modrinth…
          </Button>
        </p>
      )}
      <MoreOptions storageKey="dialog-fabric-jar">
        {rows.some((row) => row.loader === 'fabric') && (
          <p className="text-muted text-sm" data-testid="fabric-jar-requirements">
            {FABRIC_JAR_REQUIREMENTS}
          </p>
        )}
        {rows.some((row) => row.loader === 'neoforge' && row.reason === null) && (
          <p className="text-muted text-sm" data-testid="neoforge-jar-requirements">
            {NEOFORGE_REQUIREMENTS}
          </p>
        )}
        {options.length > 0 && (
          <ExporterOptionFields
            options={options}
            values={values}
            onChange={(id, value) => setValues((current) => ({ ...current, [id]: value }))}
          />
        )}
        {onCheckOtherVersions && (
          <CheckOtherVersionsLine
            onOpen={onCheckOtherVersions}
            testId="fabric-jar-other-versions"
          />
        )}
      </MoreOptions>
    </Modal>
  );
}

export default ExportModDialog;
