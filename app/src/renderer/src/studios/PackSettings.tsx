/**
 * Pack settings (ADR 0148 D1, B1194): what players see of the mod in the pack list, in words.
 * Its common sections are **About the pack** (the mod's name, the description to edit when it is
 * plain text, the pack picture) and **Made for** ("Made for Minecraft" and the version); their More options
 * hold the target's id, the pack formats export writes, and the generated `pack.mcmeta` form
 * (its pack formats hidden, since export writes them) with the filters and overlays. A problem
 * to show opens the form's More options and focuses the field there.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import type { PackFormat, Target } from '@msm/plugin-api';
import { type ReactNode, type RefObject, useEffect, useId, useState } from 'react';
import { MoreOptions } from '../components/ui/MoreOptions';
import {
  type ChangeOptions,
  type FormProblem,
  inputClass,
  isWithin,
  ProblemList,
  type SchemaFormHandle,
} from '../forms';
import { useBlocksItemsStudioHost } from './blocks-items/host';
import { Section } from './worldgen/parts';

/** The format a target writes, for example `97.1` or `46`. */
export function formatLabel({ major, minor }: PackFormat): string {
  return minor === 0 ? String(major) : `${major}.${minor}`;
}

/** The project's pack picture (`pack.png` at the root of a namespace's assets), if it has one. */
export function packPicturePath(project: Project): string | null {
  for (const namespace of project.namespaces) {
    if (namespace.assets.some((asset) => asset.path === 'pack.png')) {
      return `assets/${namespace.name}/pack.png`;
    }
  }
  return null;
}

/** Props of {@link PackSettings}. */
export interface PackSettingsProps {
  target: Target;
  /** The generated `pack.mcmeta` form, shown in a More options. */
  children: ReactNode;
  project?: Project | undefined;
  element?: Element | undefined;
  onChange?:
    | ((pointer: string, value: Json | undefined, options?: ChangeOptions) => void)
    | undefined;
  problems?: readonly FormProblem[] | undefined;
  /** The form's handle, for focusing a field. */
  formRef?: RefObject<SchemaFormHandle | null> | undefined;
  /** A field the UI asked to focus, or `null`: it holds the form's More options open. */
  focusPointer?: string | null | undefined;
  onFocused?: (() => void) | undefined;
}

function asObject(value: Json | undefined): { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
}

/** The pack picture through the host's thumbnails, or words when there is none. */
function PackPicture({ project }: { project: Project | undefined }) {
  const host = useBlocksItemsStudioHost();
  const path = project === undefined ? null : packPicturePath(project);
  const [url, setUrl] = useState<string | null>(null);
  const revision = host?.revision;
  const thumbnail = host?.thumbnail;
  useEffect(() => {
    if (path === null || thumbnail === undefined) {
      setUrl(null);
      return undefined;
    }
    let live = true;
    let made: string | null = null;
    void thumbnail(path, 64)
      .then((bytes) => {
        if (!live || bytes.length === 0) return;
        made = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }));
        setUrl(made);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (made !== null) URL.revokeObjectURL(made);
    };
    // `revision` reloads the picture when the asset changes.
  }, [path, thumbnail, revision]);
  return (
    <div className="flex items-center gap-2 text-sm" data-testid="pack-picture">
      {url !== null && (
        <img src={url} alt="Pack" width={48} height={48} style={{ imageRendering: 'pixelated' }} />
      )}
      <span className="text-muted">
        {path === null
          ? 'No pack picture yet: Home shows your first block or item picture instead.'
          : 'The picture shown beside the pack in the game’s pack list.'}
      </span>
    </div>
  );
}

/** The pack settings view around the generated `pack.mcmeta` form. */
export function PackSettings({
  target,
  children,
  project,
  element,
  onChange,
  problems,
  formRef,
  focusPointer,
  onFocused,
}: PackSettingsProps) {
  const focusing = focusPointer !== null && focusPointer !== undefined;
  const descriptionId = useId();
  // The form is in a More options, held open while a field is asked for (same commit).
  useEffect(() => {
    if (focusPointer === null || focusPointer === undefined) return;
    const form = formRef?.current ?? null;
    if (form === null) {
      onFocused?.();
      return;
    }
    void form.focusPointer(focusPointer).finally(() => onFocused?.());
  }, [focusPointer, formRef, onFocused]);
  const description = asObject(element?.data).pack;
  const text = asObject(description).description;
  const own = (problems ?? []).filter((problem) => isWithin(problem.path, '/pack/description'));
  return (
    <section
      aria-label="Pack settings"
      data-testid="pack-settings"
      className="flex flex-col gap-2 px-2"
    >
      <Section
        title="About the pack"
        testId="pack-about"
        why="What players see of your mod in the game’s pack list."
        more={
          <p className="text-muted text-sm">
            The pack picture is a square picture called pack.png beside your mod’s other pictures.
          </p>
        }
      >
        {project !== undefined && (
          <p className="text-sm" data-testid="pack-name">
            Name: {project.name}
          </p>
        )}
        {element !== undefined && onChange !== undefined && (
          <div className="flex flex-col gap-0.5 text-sm">
            <label htmlFor={descriptionId}>Description</label>
            {typeof text === 'string' || text === undefined ? (
              <textarea
                id={descriptionId}
                className={`${inputClass} max-w-120`}
                data-testid="pack-description"
                rows={2}
                value={typeof text === 'string' ? text : ''}
                onChange={(event) =>
                  onChange('/pack/description', event.target.value, {
                    coalesce: 'typing:/pack/description',
                  })
                }
              />
            ) : (
              <span className="text-muted" data-testid="pack-description-styled">
                Written with colours or styles; change it under More options below.
              </span>
            )}
            <ProblemList problems={own} />
          </div>
        )}
        <PackPicture project={project} />
      </Section>
      <Section
        title="Made for"
        testId="pack-version"
        why="The version of Minecraft this mod is made for."
        more={
          <p className="text-sm" data-testid="pack-target">
            Target: Minecraft {target.mcVersion} (<code className="font-mono">{target.id}</code>),
            resource pack format {formatLabel(target.packFormats.resource)}, data pack format{' '}
            {formatLabel(target.packFormats.data)}. Export writes the pack formats for you.
          </p>
        }
      >
        <p className="text-sm" data-testid="pack-made-for">
          Made for Minecraft {target.mcVersion}.
        </p>
      </Section>
      <MoreOptions storageKey="pack-filters" {...(focusing ? { open: true } : {})}>
        <p className="text-muted text-xs">
          Every setting of the pack, its filters and overlays too.
        </p>
        <div data-testid="schema-form">{children}</div>
      </MoreOptions>
    </section>
  );
}
