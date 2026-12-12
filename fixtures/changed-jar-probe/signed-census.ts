/**
 * The B1341 spike's CJ11: how many of the census's mods (B1237's sample, `docs/reference/spikes/b1237/census.json`)
 * are signed jars. Counts only: no slug, name or file is written, and nothing downloaded touches the disk.
 *
 * Two sources (Node >= 22.18 strips types; only erasable TypeScript and `node:` imports, plus this folder's reader):
 *
 *   MSM_REAL_PACKS_DIR=<folder> node fixtures/changed-jar-probe/signed-census.ts
 *       reads every `.jar` under the folder (the user's own copies of real mods), as the plan's rule for real files says;
 *   node fixtures/changed-jar-probe/signed-census.ts --modrinth [--update]
 *       for each target and each mod sample of the census (Fabric, Fabric content, Forge, NeoForge, Quilt), asks
 *       Modrinth's public API (no key, a generic user agent, one call every 400 ms at most) for each sampled project's
 *       newest file for that target's Minecraft and loader today, fetches it from `cdn.modrinth.com` into memory only,
 *       checks its SHA-512 against Modrinth's, reads its central directory and `META-INF/MANIFEST.MF`, and drops it.
 *
 * A jar counts as **signed** when it holds a signature file (`META-INF/<name>.SF`) and its signature block
 * (`.RSA`, `.DSA` or `.EC`); as **digests only** when its manifest lists per-entry digests without a signature.
 * `--update` writes the counts to `docs/reference/spikes/b1341/signed.json`.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { readStoredEntries } from './changed-jar.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const API = 'https://api.modrinth.com/v2';
const USER_AGENT = 'MCSuperMods-spike/1.0';
const API_GAP_MS = 400;
const SAMPLES = ['fabric', 'fabric-content', 'forge', 'neoforge', 'quilt'] as const;
const LOADER: Record<(typeof SAMPLES)[number], string> = {
  fabric: 'fabric',
  'fabric-content': 'fabric',
  forge: 'forge',
  neoforge: 'neoforge',
  quilt: 'quilt',
};

/** What one jar is, as far as signing goes. */
type Kind = 'signed' | 'digests only' | 'unsigned' | 'not read';

interface Counts {
  files: number;
  signed: number;
  digestsOnly: number;
  unsigned: number;
  notRead: number;
}

const empty = (): Counts => ({ files: 0, signed: 0, digestsOnly: 0, unsigned: 0, notRead: 0 });

function add(counts: Counts, kind: Kind): void {
  counts.files++;
  if (kind === 'signed') counts.signed++;
  else if (kind === 'digests only') counts.digestsOnly++;
  else if (kind === 'unsigned') counts.unsigned++;
  else counts.notRead++;
}

/** Reads a jar's central directory and manifest from memory. */
export function signingOf(jar: Buffer): Kind {
  let entries: ReturnType<typeof readStoredEntries>;
  try {
    entries = readStoredEntries(jar);
  } catch {
    return 'not read';
  }
  const names = entries.map((entry) => entry.name.toUpperCase());
  const signatures = names.filter((name) => /^META-INF\/[^/]+\.SF$/.test(name));
  const blocks = names.filter((name) => /^META-INF\/[^/]+\.(RSA|DSA|EC)$/.test(name));
  if (signatures.length > 0 && blocks.length > 0) return 'signed';
  const manifest = entries.find((entry) => entry.name.toUpperCase() === 'META-INF/MANIFEST.MF');
  if (manifest === undefined) return 'unsigned';
  const localName = jar.readUInt16LE(manifest.localOffset + 26);
  const localExtra = jar.readUInt16LE(manifest.localOffset + 28);
  const start = manifest.localOffset + 30 + localName + localExtra;
  const stored = jar.subarray(start, start + manifest.compressedSize);
  let text: string;
  try {
    text = (manifest.method === 8 ? inflateRawSync(stored) : stored).toString('utf8');
  } catch {
    return 'not read';
  }
  return /^SHA(-?\d+)?-Digest:/im.test(text) ? 'digests only' : 'unsigned';
}

async function jarsUnder(folder: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) found.push(...(await jarsUnder(path)));
    else if (entry.name.toLowerCase().endsWith('.jar')) found.push(path);
  }
  return found;
}

let lastCall = 0;

async function fetchOnce(url: string): Promise<Response> {
  const wait = lastCall + API_GAP_MS - Date.now();
  if (wait > 0) await new Promise((done) => setTimeout(done, wait));
  lastCall = Date.now();
  return fetch(url, { headers: { 'User-Agent': USER_AGENT } });
}

interface VersionFile {
  url: string;
  primary: boolean;
  hashes: { sha512: string };
}

/** The project's newest file for the loader and Minecraft version, in memory and checked; `undefined` if none. */
async function newestFile(slug: string, loader: string, mc: string): Promise<Buffer | undefined> {
  const query = `loaders=${encodeURIComponent(JSON.stringify([loader]))}&game_versions=${encodeURIComponent(JSON.stringify([mc]))}`;
  const answer = await fetchOnce(`${API}/project/${encodeURIComponent(slug)}/version?${query}`);
  if (!answer.ok) return undefined;
  const versions = (await answer.json()) as { files: VersionFile[] }[];
  const files = versions[0]?.files ?? [];
  const file = files.find((item) => item.primary) ?? files[0];
  if (file === undefined) return undefined;
  const url = new URL(file.url);
  if (url.protocol !== 'https:' || url.hostname !== 'cdn.modrinth.com') return undefined;
  const response = await fetchOnce(file.url);
  if (!response.ok) return undefined;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha512').update(bytes).digest('hex') !== file.hashes.sha512) return undefined;
  return bytes;
}

async function fromModrinth(): Promise<Record<string, Record<string, Counts>>> {
  const census = JSON.parse(
    await readFile(join(ROOT, 'docs/reference/spikes/b1237/census.json'), 'utf8'),
  ) as { targets: Record<string, Record<string, { files: { slug: string }[] }>> };
  const result: Record<string, Record<string, Counts>> = {};
  for (const [target, samples] of Object.entries(census.targets)) {
    const mc = target.replace(/^mc-/, '');
    result[target] = {};
    for (const sample of SAMPLES) {
      const counts = empty();
      for (const { slug } of samples[sample]?.files ?? []) {
        let bytes: Buffer | undefined;
        try {
          bytes = await newestFile(slug, LOADER[sample], mc);
        } catch {
          bytes = undefined;
        }
        add(counts, bytes === undefined ? 'not read' : signingOf(bytes));
        process.stdout.write(`[signed-census] ${target} ${sample} ${counts.files}\n`);
      }
      result[target][sample] = counts;
    }
  }
  return result;
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const folder = process.env.MSM_REAL_PACKS_DIR;
  let result: Record<string, unknown>;
  if (argv.includes('--modrinth')) {
    result = {
      source: "the census's sampled projects, newest file for the target",
      ...(await fromModrinth()),
    };
  } else if (folder !== undefined && folder !== '') {
    const counts = empty();
    for (const jar of await jarsUnder(folder)) add(counts, signingOf(await readFile(jar)));
    result = { source: 'MSM_REAL_PACKS_DIR', all: counts };
  } else {
    process.stdout.write(
      'MSM_REAL_PACKS_DIR is not set and --modrinth was not given: nothing counted.\n',
    );
    return 0;
  }
  const text = `${JSON.stringify(result, null, 2)}\n`;
  process.stdout.write(text);
  if (argv.includes('--update')) {
    await writeFile(join(ROOT, 'docs/reference/spikes/b1341/signed.json'), text);
  }
  return 0;
}

const invoked = process.argv[1];
if (invoked !== undefined && resolve(invoked) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(
        `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
      );
      process.exitCode = 1;
    },
  );
}
