import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { writeChangedJar, readStoredEntries } from '/tmp/claude-0/s/250447040010/scratchpad/wt-b1400/app/src/main/bring-in/changed-jar.ts';

const [, , input, output, putPath, removePath] = process.argv;
const original = new Uint8Array(readFileSync(input));
const put = new Map<string, Uint8Array>();
if (putPath) put.set(putPath, new TextEncoder().encode('{"b1400": "changed"}\n'));
const remove = new Set<string>(removePath ? [removePath] : []);
const { bytes, stats } = writeChangedJar(original, { put, remove });
writeFileSync(output, bytes);
const before = new Map(readStoredEntries(original).map((e) => [e.name, e]));
const after = readStoredEntries(bytes);
const nested = after.filter((e) => e.name.startsWith('META-INF/'));
console.log(JSON.stringify({ input, entries: before.size, stats: { ...stats, signatureFiles: stats.signatureFiles.length }, metaInf: nested.map((e) => e.name) }));
console.log('sha256', createHash('sha256').update(bytes).digest('hex').slice(0, 16));
