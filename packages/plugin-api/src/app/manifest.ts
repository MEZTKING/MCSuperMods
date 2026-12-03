/**
 * The manifest `msm-plugin.json` of a third-party plugin: version 1 (ADR 0035 D2) and version 2
 * (ADR 0137 D4 and D13: `permissions`, `experimental`, `viewKit`, `locales`, `data`), and
 * {@link validateManifest}, which checks either without any dependency. The app's own schema
 * must agree with it (B842 compares them on a table of manifests). Since 1.31.0.
 *
 * @packageDocumentation
 */

import { isProjectRelativePath } from '../paths';
import type { NetworkPermission, PluginPermission, PluginPermissionCode } from './permissions';
import { PLUGIN_PERMISSION_CODES, POINT_PERMISSIONS } from './permissions';
import { APP_POINT_NAMES, type AppPointName, EXPERIMENTAL_POINTS } from './points';
import { VIEW_KIT_VERSION } from './views';

/**
 * The newest manifest version this API describes.
 *
 * @experimental
 */
export const MANIFEST_VERSION = 2 as const;

/**
 * The content points a manifest may declare in `capabilities` (ADR 0035 D2), in both versions.
 *
 * @experimental
 */
export const CONTENT_CAPABILITIES = Object.freeze([
  'elementKinds',
  'elementTemplates',
  'projectStarters',
  'examples',
  'validators',
  'exporters',
  'importers',
] as const);

/**
 * A content point a manifest may declare.
 *
 * @experimental
 */
export type ContentCapability = (typeof CONTENT_CAPABILITIES)[number];

/**
 * A point a version 2 manifest may declare: a content point or an app point.
 *
 * @experimental
 */
export type PluginCapabilityName = ContentCapability | AppPointName;

/**
 * Namespaces no third-party plugin may use, in its id or its contributions' ids.
 *
 * @experimental
 */
export const RESERVED_PLUGIN_NAMESPACES: readonly string[] = Object.freeze(['minecraft', 'msm']);

/**
 * The limits {@link validateManifest} checks.
 *
 * @experimental
 */
export const MANIFEST_LIMITS = Object.freeze({
  /** Characters of the id. */
  id: 64,
  /** Characters of the name. */
  name: 80,
  /** Characters of the version and of the API range. */
  version: 64,
  /** Characters of a path. */
  path: 512,
  /** Schema files. */
  schemas: 16,
  /** Characters of the description. */
  description: 1000,
  /** Characters of the author. */
  author: 200,
  /** Characters of the licence. */
  licence: 100,
  /** Characters of the homepage. */
  homepage: 512,
  /** Hosts of the `network` permission. */
  networkHosts: 20,
  /** Locale files. */
  locales: 32,
} as const);

/**
 * What both manifest versions share.
 *
 * @experimental
 */
export interface PluginManifestBase {
  /** `/^[a-z][a-z0-9.-]*$/`, at most 64 characters, not in a reserved namespace. */
  id: string;
  /** The plugin's name, in plain words. */
  name: string;
  /** The plugin's own semver version. */
  version: string;
  /** The semver range of plugin API versions it supports, such as `^1.31.0`. */
  apiVersion: string;
  /** The bundle, a path inside the plugin's folder. */
  main: string;
  /** mcdoc symbol exports, paths inside the plugin's folder; empty when absent. */
  schemas: string[];
  /** One plain sentence about the plugin. */
  description?: string;
  /** Who made it. */
  author?: string;
  /** The licence's name. */
  licence?: string;
  /** An `https:` page about it. */
  homepage?: string;
}

/**
 * A version 1 manifest (ADR 0035 D2): content points only, no permissions.
 *
 * @experimental
 */
export interface PluginManifestV1 extends PluginManifestBase {
  /** Always 1. */
  manifestVersion: 1;
  /** The content points it contributes. */
  capabilities: ContentCapability[];
}

/**
 * A version 2 manifest (ADR 0137 D4 and D13).
 *
 * @example
 * ```json
 * {
 *   "manifestVersion": 2,
 *   "id": "sample.greetings",
 *   "name": "Greetings",
 *   "version": "2.0.0",
 *   "apiVersion": "^1.31.0",
 *   "main": "main.js",
 *   "capabilities": ["elementKinds", "commands", "views"],
 *   "experimental": ["commands", "views"],
 *   "permissions": ["project:read", "project:write"],
 *   "viewKit": 1,
 *   "locales": ["locales/de.json"]
 * }
 * ```
 *
 * @experimental
 */
export interface PluginManifestV2 extends PluginManifestBase {
  /** Always 2. */
  manifestVersion: 2;
  /** The content and app points it contributes. */
  capabilities: PluginCapabilityName[];
  /** What it may reach, shown before install; none when absent. */
  permissions?: PluginPermission[];
  /** The experimental points it uses; every declared experimental point must be listed. */
  experimental?: AppPointName[];
  /** The view kit version its views are written for; required with `views`. */
  viewKit?: number;
  /** Its `locales/<language>.json` files. */
  locales?: string[];
  /** A JSON file of Tier 1 points ({@link PluginDataFile}), read before any code runs. */
  data?: string;
}

/**
 * Either manifest version.
 *
 * @experimental
 */
export type PluginManifest = PluginManifestV1 | PluginManifestV2;

/**
 * One reason a manifest was refused.
 *
 * @experimental
 */
export interface ManifestProblem {
  /** Always `plugin.manifest-invalid`. */
  code: 'plugin.manifest-invalid';
  /** RFC 6901 pointer into the manifest, `''` for the whole of it. */
  path: string;
  /** Why, in a sentence. */
  message: string;
}

/**
 * The result of {@link validateManifest}.
 *
 * @experimental
 */
export type ManifestValidation =
  | { ok: true; manifest: PluginManifest }
  | { ok: false; problems: ManifestProblem[] };

const PLUGIN_ID = /^[a-z][a-z0-9.-]*$/;
const PLUGIN_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const PLUGIN_API_RANGE = /^[0-9A-Za-z.^~<>=|*+ -]+$/;
const HOMEPAGE = /^https:\/\/\S+$/;
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const LOCALE_FILE = /^locales\/[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*\.json$/;

const V1_KEYS = new Set([
  'manifestVersion',
  'id',
  'name',
  'version',
  'apiVersion',
  'main',
  'schemas',
  'capabilities',
  'description',
  'author',
  'licence',
  'homepage',
]);
const V2_KEYS = new Set([...V1_KEYS, 'permissions', 'experimental', 'viewKit', 'locales', 'data']);

/**
 * Whether `host` is an exact lower-case DNS name with at least two labels and a last label
 * that is not all digits (so no address literal), as the `network` permission needs.
 *
 * @experimental
 */
export function isPermittedHost(host: string): boolean {
  if (host.length === 0 || host.length > 253) return false;
  const labels = host.split('.');
  if (labels.length < 2) return false;
  if (!labels.every((label) => HOST_LABEL.test(label))) return false;
  return !/^\d+$/.test(labels[labels.length - 1] ?? '');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Checks a parsed `msm-plugin.json` of either version, without running anything and without
 * dependencies. Unknown fields are refused. On success it returns the manifest normalised as the
 * app's schema does (`name` and `apiVersion` trimmed, `schemas` filled in as `[]`); on failure,
 * every problem found, each with a pointer.
 *
 * Version 2 also checks: each permission is known and listed once, `network` comes with exact
 * host names (no wildcard, no address literal, at most 20); every declared experimental point
 * is in `experimental`; `aiTools` comes with `ai:tools` and `exportSteps` with `game:hooks`;
 * `viewKit` is a kit version this API knows and is given with `views`; `locales` are
 * `locales/<language>.json`; `data` is a path inside the plugin's folder.
 *
 * @example
 * ```ts
 * const result = validateManifest(JSON.parse(text));
 * if (!result.ok) for (const problem of result.problems) console.log(problem.path, problem.message);
 * ```
 *
 * @param json - The manifest as parsed JSON.
 * @returns The normalised manifest, or the problems.
 * @experimental
 */
export function validateManifest(json: unknown): ManifestValidation {
  const problems: ManifestProblem[] = [];
  const fail = (path: string, message: string): void => {
    problems.push({ code: 'plugin.manifest-invalid', path, message });
  };
  if (!isRecord(json)) {
    fail('', 'The manifest must be a JSON object.');
    return { ok: false, problems };
  }
  const version = json.manifestVersion;
  if (version !== 1 && version !== 2) {
    fail('/manifestVersion', 'The manifestVersion must be 1 or 2.');
  }
  const keys = version === 2 ? V2_KEYS : V1_KEYS;
  for (const key of Object.keys(json)) {
    if (!keys.has(key)) fail('', `Unknown field ${JSON.stringify(key)}.`);
  }

  const text = (
    key: string,
    options: {
      min?: number;
      max: number;
      trim?: boolean;
      pattern?: RegExp;
      patternMessage?: string;
    },
  ): string | undefined => {
    const value = json[key];
    if (typeof value !== 'string') {
      fail(`/${key}`, `The ${key} must be a string.`);
      return undefined;
    }
    const checked = options.trim === true ? value.trim() : value;
    if (checked.length < (options.min ?? 0)) fail(`/${key}`, `The ${key} must not be empty.`);
    if (checked.length > options.max) {
      fail(`/${key}`, `The ${key} must be at most ${options.max} characters.`);
    }
    if (options.pattern !== undefined && !options.pattern.test(checked)) {
      fail(`/${key}`, options.patternMessage ?? `The ${key} is not in the right form.`);
    }
    return checked;
  };
  const optionalText = (key: string, max: number, pattern?: RegExp, message?: string) =>
    json[key] === undefined
      ? undefined
      : text(key, {
          max,
          ...(pattern === undefined ? {} : { pattern }),
          ...(message === undefined ? {} : { patternMessage: message }),
        });
  const relativePath = (pointer: string, value: unknown): value is string => {
    if (
      typeof value !== 'string' ||
      value.length === 0 ||
      value.length > MANIFEST_LIMITS.path ||
      !isProjectRelativePath(value)
    ) {
      fail(pointer, 'The path must be relative, use "/" and stay inside the plugin folder.');
      return false;
    }
    return true;
  };

  const id = text('id', {
    min: 1,
    max: MANIFEST_LIMITS.id,
    pattern: PLUGIN_ID,
    patternMessage: 'The id must match /^[a-z][a-z0-9.-]*$/.',
  });
  if (id !== undefined && RESERVED_PLUGIN_NAMESPACES.includes(id.split('.')[0] ?? id)) {
    fail('/id', 'The id must not start with "msm." or "minecraft." (reserved namespaces).');
  }
  const name = text('name', { min: 1, max: MANIFEST_LIMITS.name, trim: true });
  const pluginVersion = text('version', {
    max: MANIFEST_LIMITS.version,
    pattern: PLUGIN_VERSION,
    patternMessage: 'The version must be semver.',
  });
  const apiVersion = text('apiVersion', {
    min: 1,
    max: MANIFEST_LIMITS.version,
    trim: true,
    pattern: PLUGIN_API_RANGE,
    patternMessage: 'The apiVersion must be a semver range.',
  });
  const main = json.main;
  relativePath('/main', main);

  let schemas: string[] = [];
  if (json.schemas !== undefined) {
    if (!Array.isArray(json.schemas)) {
      fail('/schemas', 'The schemas must be a list of paths.');
    } else {
      if (json.schemas.length > MANIFEST_LIMITS.schemas) {
        fail('/schemas', `At most ${MANIFEST_LIMITS.schemas} schema files.`);
      }
      json.schemas.forEach((entry, index) => {
        relativePath(`/schemas/${index}`, entry);
      });
      schemas = json.schemas as string[];
    }
  }

  const allowed: readonly string[] =
    version === 2 ? [...CONTENT_CAPABILITIES, ...APP_POINT_NAMES] : CONTENT_CAPABILITIES;
  const capabilities: string[] = [];
  if (!Array.isArray(json.capabilities)) {
    fail('/capabilities', 'The capabilities must be a list of contribution points.');
  } else {
    if (json.capabilities.length > allowed.length) {
      fail('/capabilities', `At most ${allowed.length} capabilities.`);
    }
    json.capabilities.forEach((entry, index) => {
      if (typeof entry !== 'string' || !allowed.includes(entry)) {
        fail(`/capabilities/${index}`, `Unknown capability ${JSON.stringify(entry)}.`);
      } else {
        capabilities.push(entry);
      }
    });
  }

  const description = optionalText('description', MANIFEST_LIMITS.description);
  const author = optionalText('author', MANIFEST_LIMITS.author);
  const licence = optionalText('licence', MANIFEST_LIMITS.licence);
  const homepage = optionalText(
    'homepage',
    MANIFEST_LIMITS.homepage,
    HOMEPAGE,
    'The homepage must be an https: URL.',
  );

  const extra: Partial<PluginManifestV2> = {};
  if (version === 2) {
    const granted = new Set<PluginPermissionCode>();
    if (json.permissions !== undefined) {
      if (!Array.isArray(json.permissions)) {
        fail('/permissions', 'The permissions must be a list.');
      } else {
        const permissions: PluginPermission[] = [];
        json.permissions.forEach((entry, index) => {
          const pointer = `/permissions/${index}`;
          let code: PluginPermissionCode | undefined;
          if (typeof entry === 'string') {
            if (entry === 'network') {
              fail(pointer, 'The network permission must name its hosts.');
            } else if ((PLUGIN_PERMISSION_CODES as readonly string[]).includes(entry)) {
              code = entry as PluginPermissionCode;
              permissions.push(entry as Exclude<PluginPermissionCode, 'network'>);
            } else {
              fail(pointer, `Unknown permission ${JSON.stringify(entry)}.`);
            }
          } else if (isRecord(entry) && entry.code === 'network') {
            const unknown = Object.keys(entry).filter((key) => key !== 'code' && key !== 'hosts');
            if (unknown.length > 0) fail(pointer, `Unknown field ${JSON.stringify(unknown[0])}.`);
            const hosts = entry.hosts;
            if (!Array.isArray(hosts) || hosts.length === 0) {
              fail(`${pointer}/hosts`, 'The network permission must name at least one host.');
            } else {
              if (hosts.length > MANIFEST_LIMITS.networkHosts) {
                fail(`${pointer}/hosts`, `At most ${MANIFEST_LIMITS.networkHosts} hosts.`);
              }
              const seen = new Set<string>();
              hosts.forEach((host, hostIndex) => {
                if (typeof host !== 'string' || !isPermittedHost(host)) {
                  fail(
                    `${pointer}/hosts/${hostIndex}`,
                    `${JSON.stringify(host)} is not an exact host name (no wildcard, address, port or scheme).`,
                  );
                } else if (seen.has(host)) {
                  fail(`${pointer}/hosts/${hostIndex}`, `The host ${host} is listed twice.`);
                } else {
                  seen.add(host);
                }
              });
              code = 'network';
              permissions.push({ code: 'network', hosts } as NetworkPermission);
            }
          } else {
            fail(pointer, 'A permission is a code or { "code": "network", "hosts": [...] }.');
          }
          if (code !== undefined) {
            if (granted.has(code)) fail(pointer, `The permission ${code} is listed twice.`);
            granted.add(code);
          }
        });
        extra.permissions = permissions;
      }
    }

    const experimental = new Set<string>();
    if (json.experimental !== undefined) {
      if (!Array.isArray(json.experimental)) {
        fail('/experimental', 'The experimental list must be a list of point names.');
      } else {
        json.experimental.forEach((entry, index) => {
          if (
            typeof entry !== 'string' ||
            !(APP_POINT_NAMES as readonly string[]).includes(entry)
          ) {
            fail(`/experimental/${index}`, `Unknown point ${JSON.stringify(entry)}.`);
          } else if (experimental.has(entry)) {
            fail(`/experimental/${index}`, `The point ${entry} is listed twice.`);
          } else {
            experimental.add(entry);
          }
        });
        extra.experimental = [...experimental] as AppPointName[];
      }
    }
    for (const capability of capabilities) {
      if ((EXPERIMENTAL_POINTS as readonly string[]).includes(capability)) {
        if (!experimental.has(capability)) {
          fail(
            '/experimental',
            `The point ${capability} is experimental: list it in "experimental" to use it.`,
          );
        }
      }
    }
    for (const [point, permission] of Object.entries(POINT_PERMISSIONS)) {
      if (capabilities.includes(point) && !granted.has(permission)) {
        fail('/permissions', `The point ${point} needs the permission ${permission}.`);
      }
    }

    if (json.viewKit !== undefined) {
      const kit = json.viewKit;
      if (typeof kit !== 'number' || !Number.isInteger(kit) || kit < 1 || kit > VIEW_KIT_VERSION) {
        fail('/viewKit', `The viewKit must be a kit version from 1 to ${VIEW_KIT_VERSION}.`);
      } else {
        extra.viewKit = kit;
      }
    } else if (capabilities.includes('views')) {
      fail('/viewKit', 'A plugin with views must name the viewKit it is written for.');
    }

    if (json.locales !== undefined) {
      if (!Array.isArray(json.locales)) {
        fail('/locales', 'The locales must be a list of locales/<language>.json paths.');
      } else {
        if (json.locales.length > MANIFEST_LIMITS.locales) {
          fail('/locales', `At most ${MANIFEST_LIMITS.locales} locale files.`);
        }
        const seen = new Set<string>();
        json.locales.forEach((entry, index) => {
          if (typeof entry !== 'string' || !LOCALE_FILE.test(entry)) {
            fail(`/locales/${index}`, 'A locale file is locales/<language>.json.');
          } else if (seen.has(entry)) {
            fail(`/locales/${index}`, `The file ${entry} is listed twice.`);
          } else {
            seen.add(entry);
          }
        });
        extra.locales = [...seen];
      }
    }

    if (json.data !== undefined && relativePath('/data', json.data)) {
      extra.data = json.data;
    }
  }

  if (problems.length > 0) return { ok: false, problems };
  const base: PluginManifestBase = {
    id: id as string,
    name: name as string,
    version: pluginVersion as string,
    apiVersion: apiVersion as string,
    main: main as string,
    schemas,
    ...(description === undefined ? {} : { description }),
    ...(author === undefined ? {} : { author }),
    ...(licence === undefined ? {} : { licence }),
    ...(homepage === undefined ? {} : { homepage }),
  };
  const manifest: PluginManifest =
    version === 2
      ? {
          manifestVersion: 2,
          ...base,
          capabilities: capabilities as PluginCapabilityName[],
          ...extra,
        }
      : { manifestVersion: 1, ...base, capabilities: capabilities as ContentCapability[] };
  return { ok: true, manifest };
}
