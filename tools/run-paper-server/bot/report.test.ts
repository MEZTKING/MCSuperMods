import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ensurePacketReport, mojangJar, packetIds, reportArguments } from './report.ts';

/** A report shaped as the data generator writes it, with invented ids. */
export const FAKE_REPORT = {
  handshake: { serverbound: { 'minecraft:intention': { protocol_id: 0 } } },
  login: {
    clientbound: { 'minecraft:login_finished': { protocol_id: 2 } },
    serverbound: { 'minecraft:hello': { protocol_id: 0 } },
  },
  configuration: {
    clientbound: { 'minecraft:finish_configuration': { protocol_id: 3 } },
    serverbound: { 'minecraft:finish_configuration': { protocol_id: 3 } },
  },
  play: {
    clientbound: { 'minecraft:keep_alive': { protocol_id: 40 } },
    serverbound: { 'minecraft:keep_alive': { protocol_id: 27 } },
  },
};

describe('packetIds', () => {
  it('maps phase, direction and name (without the namespace) to the id', () => {
    const ids = packetIds(FAKE_REPORT);
    expect(ids.login?.serverbound?.hello).toBe(0);
    expect(ids.play?.clientbound?.keep_alive).toBe(40);
    expect(ids.play?.serverbound?.keep_alive).toBe(27);
    expect(ids.handshake?.serverbound?.intention).toBe(0);
  });

  it('refuses a report without a phase the players need, or without ids', () => {
    expect(() => packetIds({ login: FAKE_REPORT.login })).toThrow(/configuration/);
    expect(() =>
      packetIds({ ...FAKE_REPORT, play: { clientbound: { 'minecraft:x': {} }, serverbound: {} } }),
    ).toThrow(/protocol_id/);
    expect(() => packetIds(null)).toThrow(/not an object/);
  });
});

describe('the report run', () => {
  it('runs the data generator through the bundler with --reports', () => {
    expect(reportArguments('/c/mojang.jar', '/o')).toEqual([
      '-DbundlerMainClass=net.minecraft.data.Main',
      '-jar',
      '/c/mojang.jar',
      '--reports',
      '--output',
      '/o',
    ]);
  });

  it("finds the one server jar Paper's launcher left in cache/", async () => {
    const dir = await mkdtemp(join(tmpdir(), 'msm-paper-report-'));
    await expect(mojangJar(dir)).rejects.toThrow(/found 0/);
    await mkdir(join(dir, 'cache'));
    await writeFile(join(dir, 'cache', 'mojang_x.jar'), '');
    await writeFile(join(dir, 'cache', 'other.txt'), '');
    expect(await mojangJar(dir)).toBe(join(dir, 'cache', 'mojang_x.jar'));
  });

  it('uses a kept report without running anything', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'msm-paper-report-'));
    await mkdir(join(dir, 'reports'));
    await writeFile(join(dir, 'reports', 'packets.json'), JSON.stringify(FAKE_REPORT));
    const said: string[] = [];
    const path = await ensurePacketReport(dir, '/no/java', (m) => said.push(m));
    expect(path).toBe(join(dir, 'reports', 'packets.json'));
    expect(said).toEqual(['cached packet report']);
  });
});
