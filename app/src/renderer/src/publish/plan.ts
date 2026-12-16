/**
 * The plan of a publish (ADR 0152 D3 to D8): what the dialog's form, the built files and the
 * chosen pictures make into B1261's `PublishPlan`, the one value the dry run shows and main sends.
 * Pure: no request, no token, nothing written.
 *
 * @packageDocumentation
 */

import {
  MODRINTH_ROUTE_FACTS,
  type PublishFile,
  type PublishGalleryItem,
  type PublishPicture,
  type PublishPlan,
  type PublishRoute,
  type PublishVersion,
} from '@msm/interop';
import type { Target } from '@msm/plugin-api';
import type { BuiltRoute } from './build-files';
import { routeDependencies } from './dependencies';
import { PUBLISH_ROUTES, publishFileName, ROUTE_NAMES } from './routes';

/** The page of a new project (D6). */
export interface NewProjectForm {
  readonly kind: 'new';
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  /** The description, Markdown, exactly as the box holds it. */
  readonly body: string;
  readonly categories: readonly string[];
  readonly additionalCategories: readonly string[];
  /** Modrinth's licence fields (`modrinthLicence`). */
  readonly licenceId: string;
  readonly licenceUrl: string | null;
  readonly links?: {
    readonly source?: string | null;
    readonly issues?: string | null;
    readonly wiki?: string | null;
    readonly discord?: string | null;
  };
}

/** Where the versions go (D4). */
export type WhereForm =
  | NewProjectForm
  | { readonly kind: 'recorded' | 'existing'; readonly projectId: string };

/** The dialog's form. */
export interface PublishForm {
  readonly where: WhereForm;
  readonly version: {
    readonly number: string;
    /** What changed, exactly as the box holds it. */
    readonly changelog: string;
    readonly type: 'release' | 'beta' | 'alpha';
  };
  /** The ticked routes. */
  readonly routes: readonly PublishRoute[];
}

/** Everything {@link buildPublishPlan} reads. */
export interface PublishPlanInput {
  readonly form: PublishForm;
  /** The target the files were built for. */
  readonly target: Target;
  /** The mod's id and name (`currentModId`, the `msm:mod` name or the mod's). */
  readonly modId: string;
  readonly modName: string;
  /** The ticked routes' files (`ProjectSession.buildPublishFiles`). */
  readonly built: readonly BuiltRoute[];
  /** The icon (a new project only) and the gallery pictures, already fitted (B1262). */
  readonly icon: PublishPicture | null;
  readonly gallery: readonly Omit<PublishGalleryItem, 'featured'>[];
}

/** A plan, or the sentence that says why there is none. */
export type PublishPlanResult = { ok: true; plan: PublishPlan } | { ok: false; reason: string };

function filesOf(built: BuiltRoute, modId: string, number: string): PublishFile[] | null {
  if (built.data === undefined) return null;
  const files: PublishFile[] = [
    { fileName: publishFileName(built.route, modId, number), bytes: built.data },
  ];
  if (built.resources !== undefined) {
    if (built.resources.data === undefined) return null;
    files.push({
      fileName: publishFileName('data-pack-resources', modId, number),
      bytes: built.resources.data,
      fileType: 'required-resource-pack',
    });
  }
  return files;
}

/**
 * The plan (D8): the project step (a new project as a draft with its icon, or the recorded or
 * found one by id), one version a ticked route in the dialog's order with the same number and
 * changelog, its dependencies, loaders and game version, and the gallery with the first picture
 * featured. A ticked route without a built file gives no plan (the checks say why first).
 */
export function buildPublishPlan(input: PublishPlanInput): PublishPlanResult {
  const { form } = input;
  const number = form.version.number.trim();
  const routes = PUBLISH_ROUTES.filter((route) => form.routes.includes(route));
  if (routes.length === 0) return { ok: false, reason: 'Tick at least one way to publish.' };
  const versions: PublishVersion[] = [];
  for (const route of routes) {
    const built = input.built.find((entry) => entry.route === route);
    const files = built === undefined ? null : filesOf(built, input.modId, number);
    if (built === undefined || files === null) {
      return {
        ok: false,
        reason: `T${MODRINTH_ROUTE_FACTS[route].words.slice(1)} could not be built.`,
      };
    }
    const facts = MODRINTH_ROUTE_FACTS[route];
    versions.push({
      route,
      files,
      data: {
        name: `${input.modName} ${number} (${ROUTE_NAMES[route]})`,
        versionNumber: number,
        changelog: form.version.changelog,
        dependencies: routeDependencies(
          route,
          input.target,
          built.modJson ?? null,
          built.neoforge ?? null,
        ).dependencies,
        gameVersions: [input.target.mcVersion],
        versionType: form.version.type,
        loaders: [...facts.loaders],
        featured: false,
        environment: facts.environment,
      },
    });
  }
  const where = form.where;
  const project: PublishPlan['project'] =
    where.kind === 'new'
      ? {
          kind: 'new',
          slug: where.slug.trim(),
          icon: input.icon,
          data: {
            title: where.title.trim(),
            summary: where.summary.trim(),
            body: where.body,
            categories: [...where.categories],
            additionalCategories: [...where.additionalCategories],
            licenceId: where.licenceId,
            licenceUrl: where.licenceUrl,
            sourceUrl: where.links?.source ?? null,
            issuesUrl: where.links?.issues ?? null,
            wikiUrl: where.links?.wiki ?? null,
            discordUrl: where.links?.discord ?? null,
          },
        }
      : { kind: where.kind, projectId: where.projectId };
  const gallery = input.gallery.map((item, index) => ({ ...item, featured: index === 0 }));
  return { ok: true, plan: { project, versions, gallery } };
}
