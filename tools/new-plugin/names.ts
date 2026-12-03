/**
 * Plugin names for `tools/new-plugin`: the pattern, the reserved namespaces and the error the
 * scaffolds throw. Only erasable TypeScript syntax and `node:` imports are allowed here.
 */

/** Valid plugin folder names: lower-case, starting with a letter. */
export const PLUGIN_NAME_PATTERN = /^[a-z][a-z0-9-]*$/;

/** Names an external plugin may not take: the reserved namespaces of ADR 0035 D2. */
export const RESERVED_EXTERNAL_NAMES: readonly string[] = ['minecraft', 'msm'];

export class NewPluginError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NewPluginError';
  }
}

/** Throws a {@link NewPluginError} unless `name` is a valid plugin folder name. */
export function validatePluginName(name: string): void {
  if (!PLUGIN_NAME_PATTERN.test(name)) {
    throw new NewPluginError(
      `Invalid plugin name ${JSON.stringify(name)}: it must match ${PLUGIN_NAME_PATTERN}.`,
    );
  }
}

/** Throws a {@link NewPluginError} unless `name` is a valid external plugin name. */
export function validateExternalPluginName(name: string): void {
  validatePluginName(name);
  if (RESERVED_EXTERNAL_NAMES.includes(name)) {
    throw new NewPluginError(
      `Invalid plugin name ${JSON.stringify(name)}: the namespaces ${RESERVED_EXTERNAL_NAMES.join(' and ')} are reserved.`,
    );
  }
}

/** `my-thing` → `My thing`. */
export function displayName(name: string): string {
  const words = name.replaceAll('-', ' ');
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}
