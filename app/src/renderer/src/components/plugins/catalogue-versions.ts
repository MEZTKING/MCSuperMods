/**
 * Versions and the re-check's words, shared by the plugins' model (`catalogue-model.ts`) and the
 * templates' (`template-catalogue.ts`, B1461) without either loading the other. Pure.
 *
 * @packageDocumentation
 */

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Compares two versions: negative when `a` is older (a pre-release is older than its release). */
export function compareVersions(a: string, b: string): number {
  const ma = SEMVER.exec(a);
  const mb = SEMVER.exec(b);
  if (ma === null || mb === null) return a < b ? -1 : a > b ? 1 : 0;
  for (let part = 1; part <= 3; part += 1) {
    const diff = Number(ma[part]) - Number(mb[part]);
    if (diff !== 0) return diff;
  }
  const pa = ma[4];
  const pb = mb[4];
  if (pa === undefined || pb === undefined) return pa === pb ? 0 : pa === undefined ? 1 : -1;
  return pa < pb ? -1 : pa > pb ? 1 : 0;
}

/** The words of a version the re-check found not working (main says the same). */
export function doesNotWorkWords(msm: string): string {
  return `Does not work with MCSuperMods ${msm} yet.`;
}
