/**
 * No picture from a `blob:` address. The window's content security policy (`app/src/renderer/
 * index.html`) lets pictures load from `'self'` and `data:` only, so an `<img>` or a CSS
 * `background-image` whose address comes from `URL.createObjectURL` shows blank (B1268 found it
 * in the Publish dialog; the pack picture, the upgrade's vanilla files and the On Bedrock pictures
 * had it too). Pictures use `pngDataUrl` (`components/AssetList.tsx`) instead.
 *
 * This walks every `.ts` and `.tsx` file under `app/src/renderer/src/` and fails on any
 * `createObjectURL` outside the allow-list below, whose uses are not pictures.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const RENDERER = join(import.meta.dirname, '..', '..', '..', 'src', 'renderer', 'src');

/** Files (under `app/src/renderer/src/`) whose `createObjectURL` is not a picture, with reasons. */
const ALLOWED: Readonly<Record<string, string>> = {
  'audio/player.ts': 'Sound for an <audio> element; the policy allows `media-src blob:`.',
  'plugins/sandbox/host.ts': "A plugin worker's script; the policy allows `worker-src blob:`.",
};

function sources(folder: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) found.push(...sources(path));
    else if (/\.tsx?$/.test(name)) found.push(path);
  }
  return found;
}

describe('pictures load from data: addresses', () => {
  const files = sources(RENDERER).map((path) => ({
    name: relative(RENDERER, path).split(sep).join('/'),
    text: readFileSync(path, 'utf8'),
  }));

  it('uses createObjectURL only where the result is not a picture', () => {
    const offenders = files
      .filter((file) => /\bcreateObjectURL\b/.test(file.text) && ALLOWED[file.name] === undefined)
      .map((file) => file.name);
    expect(offenders).toEqual([]);
  });

  it('keeps the allow-list current', () => {
    for (const name of Object.keys(ALLOWED)) {
      const file = files.find((candidate) => candidate.name === name);
      expect(file?.text, name).toMatch(/\bcreateObjectURL\b/);
    }
  });

  it('allows no image MIME type in the allowed files', () => {
    for (const name of Object.keys(ALLOWED)) {
      const text = files.find((candidate) => candidate.name === name)?.text ?? '';
      expect(text, name).not.toMatch(/type:\s*'image\//);
    }
  });
});
