/**
 * The session's side of **Fill it in for me** (B1266): the history and **What this mod does**
 * read for the drafts of `publish/drafts/`. Loaded on the first press, in one chunk.
 *
 * @packageDocumentation
 */

import type { ElementKindRegistry, Project } from '@msm/core';
import type { PublishRoute } from '@msm/interop';
import type { HistoryPlatform } from '../../../../shared/history';
import { changelogDraft, historyChanges } from '../../publish/drafts/changelog';
import { descriptionDraft } from '../../publish/drafts/description';
import type { PublishRecord } from '../../publish/record';
import type { ProjectSession } from '../../session/project-session';
import { whatsInModModel } from '../../whats-in-mod/model';

/** The changelog's draft of the mod now, from main's history when the window has it. */
export async function fillChangelog(
  project: Project,
  registry: ElementKindRegistry,
  record: PublishRecord,
): Promise<string> {
  const history = (globalThis as { msm?: { history?: HistoryPlatform } }).msm?.history;
  return changelogDraft({
    project,
    record,
    history: await historyChanges(history, project, registry),
  });
}

/** The description's draft from the expanded mod (the saved one when it cannot be expanded). */
export async function fillDescription(
  session: Pick<ProjectSession, 'expandedProject' | 'target'>,
  saved: Project,
  routes: readonly PublishRoute[],
): Promise<string> {
  let model = whatsInModModel({ project: saved });
  try {
    const expansion = await session.expandedProject();
    model = whatsInModModel({ project: expansion.project, saved, origins: expansion.origins });
  } catch {
    // No schemas yet: the saved mod as it is.
  }
  return descriptionDraft(model, { mcVersion: session.target.mcVersion, routes });
}
