/**
 * What a Java export leaves out because it goes only to Bedrock (ADR 0160 D4, ADR 0163 D7): the
 * Bedrock only settings (`msm:bedrock_extras`), the Bedrock files of your own
 * (`msm:bedrock_file`) and the kept Bedrock files (`kept/bedrock/`), named in one info instead of
 * an `export.asset-skipped` each. Loaded by `runExport` only for a project that has any, and
 * imports nothing but types, so the first paint gains no shared chunk.
 *
 * @packageDocumentation
 */

import type { Problem, Project } from '@msm/plugin-api';

/** The code of the one info that names what only goes to Bedrock. */
export const BEDROCK_ONLY_CODE = 'export.bedrock-only';

/** The kinds a Java export lowers to nothing because they go only to Bedrock, in words. */
const BEDROCK_ONLY_KINDS: readonly (readonly [string, string, string])[] = [
  ['msm:bedrock_extras', 'Bedrock only setting', 'Bedrock only settings'],
  ['msm:bedrock_file', 'Bedrock file of your own', 'Bedrock files of your own'],
];

/** The asset folder of a Bedrock file kept by Bring in (ADR 0151 R4, ADR 0160 D4). */
const KEPT_BEDROCK_FOLDER = 'kept/bedrock/';

/**
 * The asset problems with the kept Bedrock files' skips taken out and, when the project has
 * anything only for Bedrock, the one info that names it after them: each element by id, kind
 * by kind, and the kept Bedrock files counted.
 *
 * @param project - The project being exported.
 * @param assetProblems - The problems `assetOutputFiles` found.
 */
export function withBedrockOnly(project: Project, assetProblems: readonly Problem[]): Problem[] {
  const kept = assetProblems.filter(
    (problem) =>
      problem.code === 'export.asset-skipped' &&
      problem.file?.startsWith(KEPT_BEDROCK_FOLDER) === true,
  );
  const problems = assetProblems.filter((problem) => !kept.includes(problem));
  const parts: string[] = [];
  for (const [kind, one, many] of BEDROCK_ONLY_KINDS) {
    const ids = project.namespaces
      .flatMap((namespace) => namespace.elements)
      .filter((element) => element.kind === kind)
      .map((element) => element.id)
      .sort();
    if (ids.length > 0) {
      parts.push(`${ids.length} ${ids.length === 1 ? one : many} (${ids.join(', ')})`);
    }
  }
  if (kept.length > 0) {
    parts.push(`${kept.length} kept Bedrock ${kept.length === 1 ? 'file' : 'files'}`);
  }
  if (parts.length > 0) {
    problems.push({
      severity: 'info',
      code: BEDROCK_ONLY_CODE,
      message: `Bedrock only, so not in this export (Export for Bedrock takes them): ${parts.join(', ')}.`,
    });
  }
  return problems;
}
