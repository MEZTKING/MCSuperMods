/**
 * My style's main side (ADR 0140 D4, B946): `<msmHome>/art/my-style.json` survives a restart
 * (a new service over the same home reads it back), every write is checked by the library and
 * stored in MSM's own layout, a saved style file's text gives the same bytes back, a hand-broken
 * file is moved aside with a notice and never crashes a read, Forget removes the file, and the
 * three channels are in the IPC contract.
 */
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { minecraftArt } from '@msm/plugin-library';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ART_DIR, ART_STYLE_FILE, createArtStyleService } from '../../src/main/platform/art-style';
import { writeFileAtomic } from '../../src/main/platform/node-platform';
import { InvokeChannels, ipcContract } from '../../src/shared/ipc-contract';

const { addPick, emptyArtStyle, pickCount, parseArtStyle, serialiseArtStyle } = minecraftArt;

let msmHome: string;

beforeEach(async () => {
  msmHome = await mkdtemp(join(tmpdir(), 'msm-art-style-'));
});

afterEach(async () => {
  await rm(msmHome, { recursive: true, force: true });
});

const service = () =>
  createArtStyleService({
    msmHome,
    writeFileAtomic,
    now: () => new Date('2026-12-06T10:05:09.000Z'),
  });

/** A style with three picks, as the Draw dialog would record them. */
function threePicks(): minecraftArt.ArtStyle {
  let style = emptyArtStyle();
  for (let seed = 0; seed < 3; seed++) {
    style = addPick(style, {
      recipe: 'stone',
      knobs: {
        engine: 'blockloom',
        seed,
        finish: 'rugged',
        grain: 60 + seed,
        contrast: 50,
        hue: 0,
        modifiers: [],
      },
      palette: ['#202020', '#606060', '#a0a0a0'],
    });
  }
  return style;
}

const stylePath = () => join(msmHome, ART_DIR, ART_STYLE_FILE);

describe('My style in main (ADR 0140 D4)', () => {
  it('has no style and no notice before anything is stored', async () => {
    expect(await service().read()).toEqual({ text: null, notice: null });
  });

  it('stores a style atomically and reads it back after a restart', async () => {
    const text = serialiseArtStyle(threePicks());
    const written = await service().write(text);
    expect(written).toEqual({ ok: true, text });
    expect(await readFile(stylePath(), 'utf8')).toBe(text);
    // No temporary file is left beside it.
    expect(await readdir(join(msmHome, ART_DIR))).toEqual([ART_STYLE_FILE]);
    // A new service over the same home: the app started again.
    const read = await service().read();
    expect(read).toEqual({ text, notice: null });
    const parsed = parseArtStyle(read.text ?? '');
    expect(parsed.ok && pickCount(parsed.style)).toBe(3);
  });

  it('stores the style in MSM layout whatever the layout of the text given', async () => {
    const style = threePicks();
    const messy = JSON.stringify(JSON.parse(serialiseArtStyle(style)));
    const written = await service().write(messy);
    expect(written).toEqual({ ok: true, text: serialiseArtStyle(style) });
  });

  it('gives a saved style file the same bytes back when it is used again', async () => {
    const first = await service().write(serialiseArtStyle(threePicks()));
    if (!first.ok) throw new Error('refused');
    // Save my style as a file writes the stored text; Use a style file gives that text back.
    const saved = new TextEncoder().encode((await service().read()).text ?? '');
    await service().forget();
    const again = await service().write(new TextDecoder().decode(saved));
    expect(again).toEqual(first);
    expect(new Uint8Array(await readFile(stylePath()))).toEqual(saved);
  });

  it('refuses a text that is not a style and keeps the stored one', async () => {
    const text = serialiseArtStyle(threePicks());
    await service().write(text);
    const refused = await service().write('{"schema":"something else"}');
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.problems[0]).toMatch(/not an MSM style file/);
    expect(await readFile(stylePath(), 'utf8')).toBe(text);
  });

  it('moves a hand-broken file aside and says so in plain sentences', async () => {
    await mkdir(join(msmHome, ART_DIR), { recursive: true });
    await writeFile(stylePath(), '{"schema": "msm.art-style", "version": 1, "picks": {"stone": [');
    const styles = service();
    const read = await styles.read();
    expect(read.text).toBeNull();
    expect(read.notice).toContain('Your style file could not be used.');
    expect(read.notice).toContain('my-style.broken-2026-12-06_10-05-09.json');
    expect(read.notice).toContain('it is not JSON');
    const names = (await readdir(join(msmHome, ART_DIR))).sort();
    expect(names).toEqual(['my-style.broken-2026-12-06_10-05-09.json']);
    // The notice stays for this run, until the style is written again.
    expect((await styles.read()).notice).toBe(read.notice);
    const text = serialiseArtStyle(emptyArtStyle());
    expect(await styles.write(text)).toEqual({ ok: true, text });
    expect(await styles.read()).toEqual({ text, notice: null });
  });

  it('moves aside a style with bad values, keeping an earlier broken file', async () => {
    await mkdir(join(msmHome, ART_DIR), { recursive: true });
    await writeFile(join(msmHome, ART_DIR, 'my-style.broken-2026-12-06_10-05-09.json'), 'old');
    const bad = JSON.parse(serialiseArtStyle(threePicks()));
    bad.picks.stone[0].knobs.grain = 500;
    await writeFile(stylePath(), JSON.stringify(bad));
    const read = await service().read();
    expect(read.text).toBeNull();
    expect(read.notice).toContain('my-style.broken-2026-12-06_10-05-09-2.json');
    expect(read.notice).toContain('grain that is not a whole number from 0 to 100');
    expect(
      await readFile(join(msmHome, ART_DIR, 'my-style.broken-2026-12-06_10-05-09.json'), 'utf8'),
    ).toBe('old');
  });

  it('treats a file that is not text as broken', async () => {
    await mkdir(join(msmHome, ART_DIR), { recursive: true });
    await writeFile(stylePath(), new Uint8Array([0xff, 0xfe, 0x00, 0x80]));
    const read = await service().read();
    expect(read.text).toBeNull();
    expect(read.notice).toContain('It is not text.');
  });

  it('forgets the style', async () => {
    const styles = service();
    await styles.write(serialiseArtStyle(threePicks()));
    await styles.forget();
    expect(await styles.read()).toEqual({ text: null, notice: null });
    // Forgetting with nothing stored is fine.
    await styles.forget();
  });

  it('has the three channels in the IPC contract (msm:v1:artStyle:*)', () => {
    expect(InvokeChannels.artStyleRead).toBe('msm:v1:artStyle:read');
    expect(InvokeChannels.artStyleWrite).toBe('msm:v1:artStyle:write');
    expect(InvokeChannels.artStyleForget).toBe('msm:v1:artStyle:forget');
    const write = ipcContract[InvokeChannels.artStyleWrite].request;
    expect(write.safeParse({ text: '{}' }).success).toBe(true);
    expect(write.safeParse({ text: 1 }).success).toBe(false);
    expect(write.safeParse({ text: '{}', path: '/etc/passwd' }).success).toBe(false);
    expect(ipcContract[InvokeChannels.artStyleRead].request.safeParse(undefined).success).toBe(
      true,
    );
  });
});
