/**
 * Names a new mod's files may have (B1240): one name every system can hold, and project paths of
 * such names. Its own module, so main checks a folder name without bundling the writer.
 *
 * @packageDocumentation
 */

/** Names Windows cannot hold as a file or folder, whatever the ending. */
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
/** Characters Windows does not allow in a name (and control characters). */
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are refused.
const WINDOWS_BAD = /[<>:"|?*\\/\u0000-\u001f]/;

/** Whether `name` is one folder or file name every system can hold. */
export function isPortableName(name: string): boolean {
  return (
    name.length > 0 &&
    name.length <= 255 &&
    name !== '.' &&
    name !== '..' &&
    !WINDOWS_BAD.test(name) &&
    !WINDOWS_RESERVED.test(name) &&
    !name.endsWith('.') &&
    !name.endsWith(' ')
  );
}

/** Whether `path` is a relative project path of portable names separated by `/`. */
export function isPortableProjectPath(path: string): boolean {
  if (path.length === 0 || path.length > 1024 || path.startsWith('/')) return false;
  return path.split('/').every(isPortableName);
}
