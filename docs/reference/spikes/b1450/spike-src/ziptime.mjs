import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { zipSync, unzipSync } = require('fflate');
import { randomBytes } from 'node:crypto';
// 20 elements of 1 KB JSON and 20 pictures of 2 KB, and the largest library example's shape (112 x 0.85 KB + 9 pictures).
function run(n, el, pics, pic) {
  const files = {};
  for (let i = 0; i < n; i++) files[`elements/x/e${i}.json`] = [new TextEncoder().encode(JSON.stringify({ a: 'x'.repeat(el) })), { level: 6, mtime: new Date(2000, 0, 1) }];
  for (let i = 0; i < pics; i++) files[`assets/{{namespace}}/textures/p${i}.png`] = [randomBytes(pic), { level: 6, mtime: new Date(2000, 0, 1) }];
  const t = performance.now();
  const z = zipSync(files);
  const t2 = performance.now();
  unzipSync(z);
  return { zipMs: +(t2 - t).toFixed(2), unzipMs: +(performance.now() - t2).toFixed(2), bytes: z.byteLength };
}
console.log(JSON.stringify({ twenty: run(20, 1000, 20, 2048), largest: run(112, 850, 9, 600), fiveMb: run(20, 1000, 4, 1250000) }));
