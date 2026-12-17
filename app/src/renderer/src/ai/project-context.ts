/**
 * The volatile project facts sent with each AI helper run and returned by `project_summary`
 * (ADR 0041 D3): target, namespaces, element counts per kind, whether an `msm:mod` element
 * exists and the pending changeset's summary. Counts describe the project as it is; the
 * pending changes are summarised separately. When the caller knows them, also the mod's name and
 * the thing that is open (ADR 0125 D6), which Minecraft it is made for when not Java (ADR 0160
 * D9), and, while the mod is shared, who else works on it (ADR 0162 D12).
 *
 * @packageDocumentation
 */

import type { AiProjectContext } from '@msm/ai';
import { EDITION_SETTING, type ResourceLocation } from '@msm/core';
import type { PendingChangeset } from '../changeset/changeset';
import { displayNameOf, findProjectElement } from '../session/plain-problems';
import type { ProjectSession } from '../session/project-session';

/** What the app knows beside the project (ADR 0125 D6). */
export interface ProjectContextExtras {
  /** The selected element, if any: the thing "this" or "it" in a message means. */
  openId?: ResourceLocation | null;
  /**
   * The others here while the mod is shared (the presence's people, ADR 0162 D12): each one's id
   * (`host` for the host) and shown name.
   */
  people?: readonly { readonly who: string; readonly name: string }[];
}

/** The `msm:mod` kind: the mod metadata every Fabric mod project needs once. */
export const MOD_KIND = 'msm:mod';

/** The project context of the open project, or an empty context when none is open. */
export function projectContextOf(
  session: ProjectSession,
  changeset: PendingChangeset,
  extras: ProjectContextExtras = {},
): AiProjectContext {
  const project = session.snapshot.project;
  let targetId = project?.targets[0] ?? '';
  let mcVersion = '';
  try {
    const target = session.target;
    targetId = target.id;
    mcVersion = target.mcVersion;
  } catch {
    // No built-in target: keep the project's own id.
  }
  const kindCounts: Record<string, number> = {};
  let hasModElement = false;
  let modName: string | undefined;
  for (const namespace of project?.namespaces ?? []) {
    for (const element of namespace.elements) {
      kindCounts[element.kind] = (kindCounts[element.kind] ?? 0) + 1;
      if (element.kind === MOD_KIND && !hasModElement) {
        hasModElement = true;
        modName = displayNameOf(element);
      }
    }
  }
  const open =
    extras.openId === undefined || extras.openId === null
      ? undefined
      : findProjectElement(project ?? null, extras.openId);
  const edition = project?.settings[EDITION_SETTING];
  // Working together (ADR 0162 D12; B1484): who else is here, the host named for a guest.
  const role = session.together?.role;
  const people = extras.people ?? [];
  return {
    targetId,
    mcVersion,
    namespaces: (project?.namespaces ?? []).map((namespace) => namespace.name),
    kindCounts,
    hasModElement,
    pendingSummary: changeset.summary().text,
    ...(modName === undefined ? {} : { modName }),
    // Read in place, as `projectEdition` reads it, so the edition's module stays out of the first
    // paint; an unknown value is Java's (ADR 0160 D1).
    ...(edition === 'bedrock' || edition === 'both' ? { edition } : {}),
    ...(role && {
      together: {
        role,
        host: people.find((person) => person.who === 'host')?.name,
        // The host's own id is `host`, so a host's others never hold it.
        others: people.flatMap((person) => (person.who === 'host' ? [] : person.name)),
      },
    }),
    ...(open === undefined
      ? {}
      : { open: { id: open.id, kind: open.kind, name: displayNameOf(open) } }),
  };
}
