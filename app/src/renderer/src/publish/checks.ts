/**
 * The checks before a publish (ADR 0152 D12), each one sentence: what blocks **Publish** and what
 * is only said. The brought-in licences and the AI question are B1267's (`checks-licence.ts`,
 * `checks-ai.ts`), answered in the check step. Pure.
 *
 * @packageDocumentation
 */

import type { Json, Problem } from '@msm/core';
import {
  MODRINTH_GALLERY_MAX_BYTES,
  MODRINTH_ICON_MAX_BYTES,
  MODRINTH_ROUTE_FACTS,
  MODRINTH_SLUG,
  type PublishPicture,
  type PublishRoute,
} from '@msm/interop';
import type { Target } from '@msm/plugin-api';
import type { BuiltRoute } from './build-files';
import {
  neoforgeNestsRuntime,
  nestsRuntime,
  publishJarOptions,
  routeDependencies,
} from './dependencies';
import { modrinthLicence } from './licence';
import type { PublishForm } from './plan';
import { isSemverLike, versionNumberProblem } from './version';

/** One check: `blocks` keeps **Publish** off; `says` is only shown. */
export interface PublishCheck {
  /** Stable, for the dialog's keys and the tests. */
  readonly id: string;
  readonly level: 'blocks' | 'says';
  readonly sentence: string;
  readonly route?: PublishRoute;
  /** The route's errors, for the dialog to list in its own words. */
  readonly problems?: readonly Problem[];
  /**
   * A blocking check the user can answer in the check step (B1267): the tick box's words, or
   * the AI question's. Answered, it no longer keeps **Publish** off.
   */
  readonly confirm?: string;
}

/** Everything {@link publishChecks} reads. */
export interface PublishCheckInput {
  readonly form: PublishForm;
  readonly target: Target;
  /** The ticked routes' files. */
  readonly built: readonly BuiltRoute[];
  /** For a new project: the licence id and the link given with **Something else**. */
  readonly licence: string | null;
  readonly licenceLink?: string | null;
  /** The numbers the project already has (`takenNumbers`). */
  readonly taken: ReadonlySet<string>;
  readonly icon: PublishPicture | null;
  readonly gallery: readonly { readonly bytes: Uint8Array }[];
  /** Modrinth's game versions as read on the press, or `null` before they are read. */
  readonly modrinthGameVersions: readonly string[] | null;
  /** **Check the name**'s answer for a new project, or `null` before it is pressed. */
  readonly slugFree?: boolean | null;
  /** For a recorded or existing project: whether the token's owner is on its team, once read. */
  readonly member?: boolean | null;
  /** The Fabric jar export's options the user had chosen, for D3's sentence. */
  readonly jarOptions?: Readonly<Record<string, Json>>;
}

const errorsOf = (problems: readonly Problem[]): Problem[] =>
  problems.filter((problem) => problem.severity === 'error');

/** A pack's notes that something was left out for the Fabric mod (ADR 0066, the needs-jar notes). */
const LEFT_OUT = /(?:^|\.)(?:mod-only-reference|needs-jar)$/;

/** The NeoForge jar's note for each element NeoForge cannot carry (B1409). */
const NEOFORGE_LEFT_OUT = 'export.neoforge.left-out';

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function routeChecks(
  built: BuiltRoute | undefined,
  route: PublishRoute,
  target: Target,
): PublishCheck[] {
  const out: PublishCheck[] = [];
  const name = MODRINTH_ROUTE_FACTS[route].words;
  const subject = `T${name.slice(1)}`;
  if (built === undefined) {
    return [
      {
        id: `${route}.not-built`,
        level: 'blocks',
        route,
        sentence: `${subject} is not built yet.`,
      },
    ];
  }
  const reports = [
    built.report,
    ...(built.resources === undefined ? [] : [built.resources.report]),
  ];
  const errors = reports.flatMap((report) => errorsOf(report.problems));
  if (errors.length > 0) {
    out.push({
      id: `${route}.errors`,
      level: 'blocks',
      route,
      problems: errors,
      sentence: `${subject} has ${plural(errors.length, 'problem', 'problems')} to fix before it can be published.`,
    });
  } else if (
    built.data === undefined ||
    (built.resources !== undefined && built.resources.data === undefined)
  ) {
    out.push({
      id: `${route}.no-file`,
      level: 'blocks',
      route,
      sentence: `${subject} has no file to publish.`,
    });
  }
  if (route === 'fabric-mod' && built.data !== undefined) {
    if (built.modJson == null || !nestsRuntime(built.modJson)) {
      out.push({
        id: 'fabric-mod.runtime',
        level: 'blocks',
        route,
        sentence:
          'The Fabric mod does not carry MCSuperMods’ runtime inside, so players could not play it.',
      });
    }
    const dependencies = routeDependencies(route, target, built.modJson ?? null);
    for (const [index, sentence] of dependencies.missing.entries()) {
      out.push({ id: `fabric-mod.dependency.${index}`, level: 'blocks', route, sentence });
    }
    if (dependencies.dependencies.some((entry) => entry.type === 'required')) {
      out.push({
        id: 'fabric-mod.fabric-api',
        level: 'says',
        route,
        sentence: 'Players need Fabric API too; Modrinth lists it beside your mod.',
      });
    }
  }
  const leftOut = reports.flatMap((report) =>
    report.problems.filter(
      (problem) => problem.severity !== 'error' && LEFT_OUT.test(problem.code),
    ),
  );
  if (route === 'neoforge-mod' && built.data !== undefined) {
    if (built.neoforge == null || !neoforgeNestsRuntime(built.neoforge)) {
      out.push({
        id: 'neoforge-mod.runtime',
        level: 'blocks',
        route,
        sentence:
          'The NeoForge mod does not carry MCSuperMods’ runtime inside, so players could not play it.',
      });
    }
    const dependencies = routeDependencies(route, target, null, built.neoforge ?? null);
    for (const [index, sentence] of dependencies.missing.entries()) {
      out.push({ id: `neoforge-mod.dependency.${index}`, level: 'blocks', route, sentence });
    }
    const neoforgeLeftOut = built.report.problems.filter(
      (problem) => problem.code === NEOFORGE_LEFT_OUT,
    );
    if (neoforgeLeftOut.length > 0) {
      out.push({
        id: 'neoforge-mod.left-out',
        level: 'says',
        route,
        problems: neoforgeLeftOut,
        sentence: `The NeoForge mod leaves out ${plural(neoforgeLeftOut.length, 'thing', 'things')} NeoForge cannot carry.`,
      });
    }
  }
  if (route !== 'fabric-mod' && route !== 'neoforge-mod' && leftOut.length > 0) {
    out.push({
      id: `${route}.left-out`,
      level: 'says',
      route,
      problems: leftOut,
      sentence: `${subject} leaves out ${plural(leftOut.length, 'thing', 'things')} only the Fabric mod carries.`,
    });
  }
  return out;
}

/**
 * The checks of D12 for the form and the built files, blocking ones first in the order the
 * dialog lists them.
 */
export function publishChecks(input: PublishCheckInput): PublishCheck[] {
  const { form, target } = input;
  const checks: PublishCheck[] = [];
  const block = (id: string, sentence: string) => checks.push({ id, level: 'blocks', sentence });
  const say = (id: string, sentence: string) => checks.push({ id, level: 'says', sentence });

  if (form.routes.length === 0) block('routes.none', 'Tick at least one way to publish.');
  for (const route of form.routes) {
    checks.push(
      ...routeChecks(
        input.built.find((entry) => entry.route === route),
        route,
        target,
      ),
    );
  }

  const where = form.where;
  if (where.kind === 'new') {
    const licence = modrinthLicence(input.licence, input.licenceLink ?? null);
    if (!licence.ok) block('licence', licence.problem);
    if (where.title.trim() === '') block('title', 'Give your project a title.');
    if (where.summary.trim() === '') {
      block('summary', 'Write a summary: one or two sentences about what your mod adds.');
    }
    if (!MODRINTH_SLUG.test(where.slug.trim())) {
      block(
        'slug',
        'The address of your project needs 3 to 64 letters, digits, dashes or underscores.',
      );
    } else if (input.slugFree === false) {
      block(
        'slug.taken',
        `Another project on Modrinth already has the address ${where.slug.trim()}.`,
      );
    }
  } else if (input.member === false) {
    block(
      'member',
      'Your Modrinth account is not on this project’s team, so MCSuperMods cannot add versions to it.',
    );
  }

  const number = form.version.number.trim();
  const numberProblem = versionNumberProblem(number, input.taken);
  if (numberProblem !== null) block('version', numberProblem);

  if (
    input.icon !== null &&
    where.kind === 'new' &&
    input.icon.bytes.byteLength > MODRINTH_ICON_MAX_BYTES
  ) {
    block('icon.size', 'The icon is larger than Modrinth takes (256 KB), even made smaller.');
  }
  for (const [index, picture] of input.gallery.entries()) {
    if (picture.bytes.byteLength > MODRINTH_GALLERY_MAX_BYTES) {
      block(
        `gallery.${index}.size`,
        `Picture ${index + 1} is larger than Modrinth takes (5 MB), even made smaller.`,
      );
    }
  }

  if (
    input.modrinthGameVersions !== null &&
    !input.modrinthGameVersions.includes(target.mcVersion)
  ) {
    block('game-version', `Modrinth does not list Minecraft ${target.mcVersion} yet.`);
  }

  const refused = publishJarOptions(input.jarOptions).refused;
  if (refused !== null && form.routes.includes('fabric-mod'))
    say('fabric-mod.separate-runtime', refused);
  else if (refused !== null && form.routes.includes('neoforge-mod'))
    say('neoforge-mod.separate-runtime', refused);
  if (numberProblem === null && !isSemverLike(number)) {
    say(
      'version.semver',
      'Modrinth would rather have numbers like 1.2.0; yours can still be used.',
    );
  }
  if (where.kind === 'new') {
    say(
      'draft',
      'Your new project starts as a draft: only you see it until you submit it for review on Modrinth.',
    );
  }
  return [
    ...checks.filter((check) => check.level === 'blocks'),
    ...checks.filter((check) => check.level === 'says'),
  ];
}

/**
 * Whether any check keeps **Publish** off; a check with {@link PublishCheck.confirm} whose id is
 * in `answered` does not (B1267: the licence ticks and the AI question).
 */
export function publishBlocked(
  checks: readonly PublishCheck[],
  answered: ReadonlySet<string> = new Set(),
): boolean {
  return checks.some(
    (check) => check.level === 'blocks' && !(check.confirm !== undefined && answered.has(check.id)),
  );
}
