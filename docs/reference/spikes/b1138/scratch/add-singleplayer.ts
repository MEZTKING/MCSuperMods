// Throwaway (B1138): make a copy of a server-made world look like a single-player one to Chunker.
// A dedicated server's level.dat names no player; Chunker 1.21.0 only converts the one player
// level.dat's `singleplayer_uuid` (26.x) points to in players/data/. This sets that key to the
// one player file in the copy. (What a real single-player 26.x level.dat holds beyond this key
// could not be seen here: there is no client on this machine.)
//   node --import ./register.mjs add-singleplayer.ts <world copy>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { NbtFile, NbtIntArray } from 'deepslate/nbt';

const world = process.argv[2] as string;
const file = readdirSync(`${world}/players/data`).find((f) => f.endsWith('.dat')) as string;
const hex = file.replace('.dat', '').replaceAll('-', '');
const ints = [0, 8, 16, 24].map((i) => Number.parseInt(hex.slice(i, i + 8), 16) | 0);
const level = NbtFile.read(new Uint8Array(readFileSync(`${world}/level.dat`)), { compression: 'gzip' });
level.root.getCompound('Data').set('singleplayer_uuid', new NbtIntArray(ints));
writeFileSync(`${world}/level.dat`, level.write());
console.log(`singleplayer_uuid = ${file.replace('.dat', '')} [${ints.join(', ')}]`);
