/**
 * Packet ids from the server's own data generator report (B780 P7). The report is made at run
 * time from the Minecraft server jar Paper's launcher downloads into its `cache/` folder
 * (`java -DbundlerMainClass=net.minecraft.data.Main -jar <jar> --reports`), kept in the tool's
 * cache beside that jar and never committed.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

/** Phase (`login`, `configuration`, `play`, ...) to direction to packet name (no namespace) to id. */
export type PacketIds = Record<string, Record<string, Record<string, number>>>;

/** Reads `packets.json`: `{ phase: { clientbound|serverbound: { "minecraft:name": { protocol_id } } } }`. */
export function packetIds(report: unknown): PacketIds {
  if (typeof report !== 'object' || report === null)
    throw new Error('packets.json is not an object');
  const ids: PacketIds = {};
  for (const [phase, directions] of Object.entries(report as Record<string, unknown>)) {
    if (typeof directions !== 'object' || directions === null) continue;
    const byDirection: Record<string, Record<string, number>> = {};
    for (const [direction, packets] of Object.entries(directions as Record<string, unknown>)) {
      if (typeof packets !== 'object' || packets === null) continue;
      const byName: Record<string, number> = {};
      for (const [name, entry] of Object.entries(packets as Record<string, unknown>)) {
        const id = (entry as { protocol_id?: unknown } | null)?.protocol_id;
        if (typeof id !== 'number') throw new Error(`packets.json: ${name} has no protocol_id`);
        byName[name.slice(name.indexOf(':') + 1)] = id;
      }
      byDirection[direction] = byName;
    }
    ids[phase] = byDirection;
  }
  for (const phase of ['login', 'configuration', 'play']) {
    if (ids[phase]?.clientbound === undefined || ids[phase]?.serverbound === undefined) {
      throw new Error(`packets.json has no ${phase} packets in both directions`);
    }
  }
  return ids;
}

/** The arguments that run the data generator's reports from a Minecraft server jar. */
export function reportArguments(serverJar: string, output: string): string[] {
  return [
    '-DbundlerMainClass=net.minecraft.data.Main',
    '-jar',
    serverJar,
    '--reports',
    '--output',
    output,
  ];
}

/** The Minecraft server jar Paper's launcher left in `cache/` (`mojang_<version>.jar`). */
export async function mojangJar(paperDir: string): Promise<string> {
  const dir = join(paperDir, 'cache');
  const jars = existsSync(dir)
    ? (await readdir(dir)).filter((name) => /^mojang_.+\.jar$/.test(name))
    : [];
  if (jars.length !== 1) {
    throw new Error(`expected one mojang_*.jar in ${dir}, found ${jars.length}`);
  }
  return join(dir, jars[0] as string);
}

/**
 * `<paperDir>/reports/packets.json`, made once: the data generator runs in a scratch folder of
 * its own (it unpacks its libraries into its working folder), and only `packets.json` is kept.
 */
export async function ensurePacketReport(
  paperDir: string,
  java: string,
  say: (message: string) => void,
): Promise<string> {
  const kept = join(paperDir, 'reports', 'packets.json');
  if (existsSync(kept)) {
    say('cached packet report');
    return kept;
  }
  const jar = await mojangJar(paperDir);
  const scratch = join(paperDir, 'report-run');
  await rm(scratch, { recursive: true, force: true });
  await mkdir(scratch, { recursive: true });
  const output = join(scratch, 'generated');
  const started = Date.now();
  say('making the packet report from the server jar (once per Paper build)');
  const code = await new Promise<number | null>((resolveExit, reject) => {
    const child = spawn(java, reportArguments(jar, output), { cwd: scratch, stdio: 'ignore' });
    child.once('error', reject);
    child.once('close', resolveExit);
  });
  const made = join(output, 'reports', 'packets.json');
  if (code !== 0 || !existsSync(made)) {
    throw new Error(`the data generator exited with ${String(code)} and wrote no packets.json`);
  }
  await mkdir(join(paperDir, 'reports'), { recursive: true });
  await copyFile(made, kept);
  await rm(scratch, { recursive: true, force: true });
  say(`packet report made in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  return kept;
}

export async function readPacketIds(path: string): Promise<PacketIds> {
  return packetIds(JSON.parse(await readFile(path, 'utf8')));
}
