/**
 * The vanilla pack export's notes for the client batch (ADR 0142 D2, D4, D6 to D8; B1009's pure
 * functions, wired by B1016), used by `ProjectSession` when it builds a vanilla pack.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { ExportReport } from '@msm/exporters';
import { displayNeedsJarProblems, screenNeedsJarProblems } from '@msm/plugin-blocks-items';
import { entityClientNeedsJarProblems } from '@msm/plugin-entities';
import { projectElements } from './validator-problems';

/**
 * `report` with the client batch's infos: one `blocks-items.screen-needs-jar` per screen, one
 * `blocks-items.display-needs-jar` per block showing things on itself and one
 * `entities.client-needs-jar` per mob holding items, giving off particles or with variants of
 * their own model. Vanilla packs can carry none of these.
 *
 * @param report - A vanilla pack export report.
 * @param project - The exported project.
 */
export function withClientNeedsJar(report: ExportReport, project: Project): ExportReport {
  const elements = projectElements(project);
  const notes = [
    ...screenNeedsJarProblems(elements),
    ...displayNeedsJarProblems(elements),
    ...entityClientNeedsJarProblems(elements),
  ];
  return notes.length === 0 ? report : { ...report, problems: [...report.problems, ...notes] };
}
