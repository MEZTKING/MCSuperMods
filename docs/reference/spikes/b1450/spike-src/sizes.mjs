import { measure } from '/tmp/claude-0/s/250447040010/scratchpad/wt-b1450/tools/check-size/index.ts';
const root = process.argv[2] ?? '/tmp/claude-0/s/250447040010/scratchpad/wt-b1450';
const m = measure(root);
const sum = (a) => a.reduce((s, f) => s + f.bytes, 0);
const out = {};
for (const [k, v] of Object.entries(m)) {
  if (Array.isArray(v)) out[k] = { files: v.length, bytes: sum(v) };
  else if (typeof v === 'number' || v === null) out[k] = v;
  else if (v && typeof v === 'object') out[k] = Object.fromEntries(Object.entries(v).map(([a,b]) => [a, Array.isArray(b) ? sum(b) : b]));
}
console.log(JSON.stringify(out, null, 1));
