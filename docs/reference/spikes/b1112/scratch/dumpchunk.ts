// Throwaway (B1112): print the outline of one chunk (and its entity chunk).
import { outline, readChunkNbt } from './nbtutil.ts';
const [world, dim, cx, cz, maxDepth] = process.argv.slice(2);
const base = dim === 'legacy' ? world : `${world}/dimensions/minecraft/${dim}`;
for (const sub of ['region', 'entities', 'poi']) {
  const root = await readChunkNbt(`${base}/${sub}`, Number(cx), Number(cz));
  console.log(`== ${sub}`, root === null ? 'none' : outline(root, 0, Number(maxDepth ?? 3)));
}
