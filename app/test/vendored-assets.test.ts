import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { sharedVendoredFolder } from '../vendored-assets';

/**
 * The main build writes a vendored file once by content (ADR 0158 A3): targets whose copies have
 * equal bytes share one emitted file, and unequal copies are emitted each under its own target.
 * Made-up targets and files (MSM's own stand-ins), never Mojang's.
 */
describe('sharedVendoredFolder', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  /** A targets folder with each target's `vendor/<file>` holding the given text. */
  function targets(files: Record<string, Record<string, string>>): string {
    const root = mkdtempSync(join(tmpdir(), 'msm-vendored-'));
    dirs.push(root);
    for (const [folder, entries] of Object.entries(files)) {
      for (const [file, text] of Object.entries(entries)) {
        const path = join(root, folder, 'vendor', ...file.split('/'));
        mkdirSync(join(path, '..'), { recursive: true });
        writeFileSync(path, text);
      }
    }
    return root;
  }

  it('shares one emitted file between two targets with equal bytes', () => {
    const root = targets({
      'mc-1.90.1': { 'mcdoc/symbols.json': '{"a": 1}' },
      'mc-99.0': { 'mcdoc/symbols.json': '{"a": 1}' },
    });
    // The first of the two folders in sorted order names the one file, for both targets.
    expect(sharedVendoredFolder(root, 'mc-99.0', 'mcdoc/symbols.json')).toBe('mc-1.90.1');
    expect(sharedVendoredFolder(root, 'mc-1.90.1', 'mcdoc/symbols.json')).toBe('mc-1.90.1');
  });

  it('shares by the emitted bytes, so JSON equal once compacted is one file', () => {
    const root = targets({
      'mc-1.90.1': { 'mcdoc/symbols.json': '{\n  "a": 1\n}\n' },
      'mc-99.0': { 'mcdoc/symbols.json': '{"a":1}' },
    });
    expect(sharedVendoredFolder(root, 'mc-99.0', 'mcdoc/symbols.json')).toBe('mc-1.90.1');
  });

  it('emits two files for two targets with unequal bytes', () => {
    const root = targets({
      'mc-1.90.1': { 'mcdoc/symbols.json': '{"a": 1}' },
      'mc-99.0': { 'mcdoc/symbols.json': '{"a": 2}' },
    });
    expect(sharedVendoredFolder(root, 'mc-99.0', 'mcdoc/symbols.json')).toBe('mc-99.0');
    expect(sharedVendoredFolder(root, 'mc-1.90.1', 'mcdoc/symbols.json')).toBe('mc-1.90.1');
  });

  it('keeps a file only one target has under that target', () => {
    const root = targets({
      'mc-1.90.1': { 'mcdoc/other.json': '{"a": 1}' },
      'mc-99.0': { 'mcdoc/symbols.json': '{"a": 1}' },
    });
    expect(sharedVendoredFolder(root, 'mc-99.0', 'mcdoc/symbols.json')).toBe('mc-99.0');
  });
});
