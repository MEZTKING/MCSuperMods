/**
 * What the data compare views share (ADR 0150 D7, B1228): Minecraft's file and the user's change
 * as two elements of one kind, each drawn by the kind's own view over the open project (Minecraft's
 * with the change's data swapped for Minecraft's file, so it draws without the extracted cache),
 * side by side under **Minecraft's** and **Yours**. The change is found by its kind and id (ADR
 * 0156), the id read from the pack path.
 *
 * @packageDocumentation
 */

import { type Element, type Json, type Project, utf8 } from '@msm/core';
import { targetFacts } from '@msm/targets';
import { lazy, type ReactNode, Suspense, useMemo } from 'react';
import { useUiStore } from '../../../store/ui-store';
import { useBlocksItemsStudioHost } from '../../../studios/blocks-items/host';
import type { CompareSubject } from './index';
import { changedElement } from './world.compare';

const BundleLiveView = lazy(() => import('../../../liveviews/BundleLiveView'));

/** Bytes as JSON, or `null` when they are missing or not JSON. */
export function jsonOf(bytes: Uint8Array | null): Json | null {
  if (bytes === null) return null;
  try {
    return JSON.parse(utf8.decode(bytes)) as Json;
  } catch {
    return null;
  }
}

/** `project` with `element`'s data (matched by kind and id) replaced by `data`. */
export function withData(project: Project, element: Element, data: Json): Project {
  return {
    ...project,
    namespaces: project.namespaces.map((namespace) => ({
      ...namespace,
      elements: namespace.elements.map((each) =>
        each.id === element.id && each.kind === element.kind ? { ...each, data } : each,
      ),
    })),
  };
}

/** The open project, the change and Minecraft's file as the views need them. */
export interface ChangeSides {
  readonly project: Project;
  readonly element: Element;
  /** Minecraft's file as JSON, or `null` when it could not be read. */
  readonly minecraft: Json | null;
}

/** The change of `subject` in the open project, or `null` when it is not there. */
export function useChangeSides(subject: CompareSubject): ChangeSides | null {
  const project = useUiStore((state) => state.snapshot?.project ?? null);
  // Kept while the project and the subject stay the same, so the views' jobs are not asked again.
  return useMemo(() => {
    if (project === null) return null;
    const element = changedElement(project, subject);
    return element === undefined
      ? null
      : { project, element, minecraft: jsonOf(subject.minecraft) };
  }, [project, subject]);
}

/** Minecraft's and the user's side by side, each under its label. */
export function TwoSides(props: { minecraft: ReactNode; yours: ReactNode; testId: string }) {
  return (
    <div className="flex flex-wrap items-start gap-4" data-testid={props.testId}>
      <figure className="flex min-w-64 flex-1 flex-col gap-1" data-testid="compare-data-minecraft">
        <figcaption className="font-medium text-sm">Minecraft&apos;s</figcaption>
        {props.minecraft}
      </figure>
      <figure className="flex min-w-64 flex-1 flex-col gap-1" data-testid="compare-data-yours">
        <figcaption className="font-medium text-sm">Yours</figcaption>
        {props.yours}
      </figure>
    </div>
  );
}

/** The line shown when Minecraft's file could not be read. */
export function NoMinecraftFile() {
  return (
    <p className="text-muted text-sm" data-testid="compare-data-no-minecraft">
      Minecraft&apos;s file could not be read from your game.
    </p>
  );
}

/** The line shown when the change is not in the open project. */
export function NoChange() {
  return (
    <p className="text-muted text-sm" data-testid="compare-data-none">
      Your change could not be found in this mod.
    </p>
  );
}

/** One side drawn by the kind's own live view. */
function KindView({ project, element }: { project: Project; element: Element }) {
  const host = useBlocksItemsStudioHost();
  const facts = targetFacts(project.targets[0] ?? '');
  return (
    <Suspense fallback={<p className="text-muted text-sm">Loading view…</p>}>
      <BundleLiveView
        project={project}
        element={element}
        vanillaAssets={host?.modelPreview?.vanilla ?? null}
        mcVersion={facts?.mcVersion ?? null}
        onSetup={() => {}}
      />
    </Suspense>
  );
}

/** Both sides drawn by the kind's own view: Minecraft's file in place of the change, and the change. */
export function KindViewsCompare({ subject, testId }: { subject: CompareSubject; testId: string }) {
  const sides = useChangeSides(subject);
  const before = useMemo(
    () =>
      sides === null || sides.minecraft === null
        ? null
        : {
            project: withData(sides.project, sides.element, sides.minecraft),
            element: { ...sides.element, data: sides.minecraft },
          },
    [sides],
  );
  if (sides === null) return <NoChange />;
  return (
    <TwoSides
      testId={testId}
      minecraft={
        before === null ? (
          <NoMinecraftFile />
        ) : (
          <KindView project={before.project} element={before.element} />
        )
      }
      yours={<KindView project={sides.project} element={sides.element} />}
    />
  );
}
