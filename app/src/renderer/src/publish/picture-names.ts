/**
 * The names of Try it's pictures (ADR 0152 D7; B1262): `.msm/pictures/<yyyy>-<mm>-<dd>-<n>.png`.
 * Pure and small: Try it's **Take a picture** and Publish to Modrinth's candidates share it.
 *
 * @packageDocumentation
 */

/** The project folder **Take a picture** saves into (MSM's own, never exported). */
export const PICTURES_FOLDER = '.msm/pictures';

/** A Try it picture's file name: `<yyyy>-<mm>-<dd>-<n>.png`. */
export const TRYIT_PICTURE_NAME = /^(\d{4}-\d{2}-\d{2})-([1-9]\d{0,5})\.png$/;

/** Whether `name` is a picture Try it saved. */
export function isTryItPictureName(name: string): boolean {
  return TRYIT_PICTURE_NAME.test(name);
}

/** Try it picture names, newest first (by date, then by number). */
export function sortTryItPictures(names: readonly string[]): string[] {
  const parsed = names
    .map((name) => ({ name, match: TRYIT_PICTURE_NAME.exec(name) }))
    .filter((one): one is { name: string; match: RegExpExecArray } => one.match !== null);
  return parsed
    .sort(
      (a, b) =>
        (b.match[1] ?? '').localeCompare(a.match[1] ?? '') ||
        Number(b.match[2]) - Number(a.match[2]),
    )
    .map((one) => one.name);
}

/** The name of the next picture Try it saves on `date` among `existing` names. */
export function nextTryItPictureName(date: Date, existing: readonly string[]): string {
  const day = localDay(date);
  let last = 0;
  for (const name of existing) {
    const match = TRYIT_PICTURE_NAME.exec(name);
    if (match?.[1] === day) last = Math.max(last, Number(match[2]));
  }
  return `${day}-${last + 1}.png`;
}

/** `yyyy-mm-dd` in the computer's own time. */
function localDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
