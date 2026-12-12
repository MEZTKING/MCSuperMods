/**
 * Which Fabric Loader a modpack's `.mrpack` names (ADR 0151 F19, B1351). Pure, and a module of
 * functions only, so a bundle that does not call them leaves them out (the `.mrpack` writer's
 * module keeps a frozen table at its top level).
 *
 * @packageDocumentation
 */

/**
 * Compares two Fabric Loader versions (ADR 0151 F19, B1351): dot-separated numbers compared
 * number by number (a missing number counts as 0), a pre-release (`-beta.1`) before its release,
 * pre-releases compared part by part as semantic versions do, and a build part (`+…`) ignored.
 * Negative when `a` is older, positive when newer, 0 when equal; `null` when either is not a
 * version of that shape.
 */
export function compareFabricLoaderVersions(a: string, b: string): number | null {
  const parse = (version: string): { numbers: number[]; pre: string[] } | null => {
    const match = /^([0-9]+(?:\.[0-9]+)*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
      version,
    );
    if (match === null) return null;
    return {
      numbers: (match[1] ?? '').split('.').map(Number),
      pre: match[2] === undefined ? [] : match[2].split('.'),
    };
  };
  const left = parse(a);
  const right = parse(b);
  if (left === null || right === null) return null;
  const length = Math.max(left.numbers.length, right.numbers.length);
  for (let i = 0; i < length; i += 1) {
    const difference = (left.numbers[i] ?? 0) - (right.numbers[i] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  // A release is newer than any of its pre-releases.
  if (left.pre.length === 0 || right.pre.length === 0) {
    return Math.sign(right.pre.length - left.pre.length);
  }
  const parts = Math.max(left.pre.length, right.pre.length);
  for (let i = 0; i < parts; i += 1) {
    const x = left.pre[i];
    const y = right.pre[i];
    if (x === undefined || y === undefined) return x === undefined ? -1 : 1;
    if (x === y) continue;
    const xNumber = /^[0-9]+$/.test(x);
    const yNumber = /^[0-9]+$/.test(y);
    if (xNumber && yNumber) return Math.sign(Number(x) - Number(y));
    // Numbers come before words, words compare as text.
    if (xNumber !== yNumber) return xNumber ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

/** Which Fabric Loader a modpack's `.mrpack` names, and whether the pack's own was set aside. */
export interface MrpackLoaderChoice {
  /** The version written as the `fabric-loader` dependency. */
  version: string;
  /**
   * The pack's own version when it was older than the target's (or not comparable) and the
   * target's was written instead; `null` otherwise.
   */
  setAside: string | null;
}

/**
 * The Fabric Loader a modpack's export names (ADR 0151 F19, B1351): the brought-in pack's own
 * when it is not older than the target's, else the target's. A modpack without its own loader
 * (one made in MSM) names the target's, as before.
 */
export function chooseMrpackFabricLoader(
  own: string | undefined,
  target: string,
): MrpackLoaderChoice {
  if (own === undefined) return { version: target, setAside: null };
  const order = compareFabricLoaderVersions(own, target);
  return order !== null && order >= 0
    ? { version: own, setAside: null }
    : { version: target, setAside: own };
}
