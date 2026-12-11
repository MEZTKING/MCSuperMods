/**
 * **What runs when** for the AI helper's `whats_in_mod` (ADR 0151 D16; B1255), read as the page
 * reads it (B1249): the mod lowered in memory and its function graph from the live views worker's
 * lane. The window's AI controller hands it to the tool executor; it is a lazy chunk of its own
 * and stays out of the Node type project (`tsconfig.node.json` excludes it: the worker client is
 * the window's only).
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { sharedLiveViewClient } from '../liveviews/client';
import { factsOf } from '../liveviews/frame/live-data';
import { RUNS_LANE } from '../liveviews/functions/starters';
import type { ProjectSession } from '../session/project-session';
import { functionSentence, sessionRunsSource } from '../whats-in-mod/parts/runs.part';
import { runsOfGraph, type WhatsInModRuns } from './whats-in-mod-tool';

/** The mod's functions graph for the window's session, or why it cannot be read. */
export async function sessionRuns(
  session: Pick<ProjectSession, 'expandedProject' | 'registry' | 'target'>,
  saved: Project,
): Promise<WhatsInModRuns> {
  const facts = factsOf(saved);
  if (facts === null) return { unavailable: 'The mod’s Minecraft version is not known.' };
  const found = await sessionRunsSource(session, saved);
  const client = sharedLiveViewClient();
  const data = client.setData({ project: {}, vanilla: null, facts });
  const graph = await client.run(RUNS_LANE, data, { kind: 'function_graph', ...found.input });
  if (graph === null) return { unavailable: 'The functions could not be read.' };
  return runsOfGraph(graph, found.owners, functionSentence);
}
