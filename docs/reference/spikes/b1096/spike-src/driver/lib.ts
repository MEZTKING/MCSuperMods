/**
 * B1096 throwaway: a server and stand-in players for the spike, on tools/run-paper-server's own
 * pieces (`server.ts`, `bot/`). The bot is extended here only: it keeps every chat, title and
 * action bar component as its raw JSON (PR10), counts boss bar packets (PR15) and can send a
 * chat message and a click in the player's own inventory (PR1, PR2).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Bot, statusProtocol } from '../../../../../../tools/run-paper-server/bot/client.ts';
import { packetFormat, str, varint, i16 } from '../../../../../../tools/run-paper-server/bot/packets.ts';
import { readPacketIds } from '../../../../../../tools/run-paper-server/bot/report.ts';
import { freePort } from '../../../../../../tools/run-fabric-server/index.ts';
import {
  Commands,
  prepareRunDir,
  type ServerConsole,
  serverProperties,
  startServer,
} from '../../../../../../tools/run-paper-server/server.ts';

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface RawBot extends Bot {
  raw: string[];
  bossPackets: number;
  say(text: string): void;
  clickInventory(slot: number, mode?: number, button?: number): void;
}

type Handle = (this: Bot, name: string, r: { nbt(): unknown }) => void;

export function extendBot(bot: Bot): RawBot {
  const b = bot as RawBot;
  b.raw = [];
  b.bossPackets = 0;
  const proto = Object.getPrototypeOf(bot) as { handle: Handle };
  const original = proto.handle;
  (bot as unknown as { handle: Handle }).handle = function (name, r) {
    if (this.phase === 'play' && (name === 'system_chat' || name === 'set_title_text' || name === 'set_action_bar_text')) {
      const nbt = r.nbt();
      b.raw.push(`${name} ${JSON.stringify(nbt)}`);
      return;
    }
    if (this.phase === 'play' && name === 'boss_event') b.bossPackets++;
    if (this.phase === 'play' && name === 'player_chat') b.raw.push('player_chat');
    original.call(this, name, r);
  };
  b.say = (text: string) => {
    const time = Buffer.alloc(8);
    time.writeBigInt64BE(BigInt(Date.now()));
    b.send(
      'play',
      'chat',
      Buffer.concat([str(text), time, Buffer.alloc(8), Buffer.from([0]), varint(0), Buffer.alloc(3), Buffer.from([0])]),
    );
  };
  b.clickInventory = (slot: number, mode = 0, button = 0) => {
    b.send(
      'play',
      'container_click',
      Buffer.concat([varint(0), varint(b.stateId), i16(slot), Buffer.from([button]), varint(mode), varint(0), Buffer.from([0])]),
    );
  };
  return b;
}

export interface Run {
  server: ServerConsole;
  commands: Commands;
  port: number;
  bots: Map<string, RawBot>;
  join(name: string): Promise<RawBot>;
  send(...lines: string[]): void;
  /** Waits for a log line containing `text` after index `from`. */
  waitLine(text: string | RegExp, from: number, seconds?: number): Promise<string | undefined>;
  /** Waits `ticks` game ticks by asking the game time. */
  ticks(n: number): Promise<void>;
  mark(name: string): number;
  stop(): Promise<number | null>;
}

export async function start(options: {
  java: string;
  paperDir: string;
  workDir: string;
  plugins: string[];
  datapacks?: string[];
  extraProperties?: string[];
  levelType?: string;
  fresh?: boolean;
  log: (line: string) => void;
}): Promise<Run> {
  const port = await freePort();
  if (options.fresh !== false) {
    await prepareRunDir({
      workDir: options.workDir,
      paperDir: options.paperDir,
      properties: serverProperties({ port, levelType: options.levelType, extra: options.extraProperties }),
      datapack: options.datapacks?.[0],
      plugin: options.plugins[0],
    });
    const { copyFileSync, mkdirSync } = await import('node:fs');
    const { basename } = await import('node:path');
    mkdirSync(join(options.workDir, 'plugins'), { recursive: true });
    for (const p of options.plugins.slice(1)) copyFileSync(p, join(options.workDir, 'plugins', basename(p)));
    for (const d of options.datapacks?.slice(1) ?? []) copyFileSync(d, join(options.workDir, 'world', 'datapacks', basename(d)));
  } else {
    writeFileSync(
      join(options.workDir, 'server.properties'),
      serverProperties({ port, levelType: options.levelType, extra: options.extraProperties }),
    );
  }
  const server = startServer({ java: options.java, memory: '2G', runDir: options.workDir, echo: options.log });
  const done = await server.waitFor(/\bDone \(/, 0, 240);
  if (done === undefined) throw new Error('server did not start');
  const ids = await readPacketIds(join(options.paperDir, 'reports', 'packets.json'));
  const protocol = await statusProtocol(port);
  const format = packetFormat('26.3');
  const bots = new Map<string, RawBot>();
  const run: Run = {
    server,
    commands: new Commands(server, 10),
    port,
    bots,
    async join(name) {
      const bot = extendBot(new Bot({ name, port, ids, protocol, format, log: options.log }));
      await bot.connect(60_000);
      bots.set(name, bot);
      return bot;
    },
    send(...lines) {
      for (const l of lines) server.send(l);
    },
    waitLine(text, from, seconds = 20) {
      return server.waitFor((l) => (typeof text === 'string' ? l.includes(text) : text.test(l)), from, seconds);
    },
    async ticks(n) {
      const first = await run.commands.ask('time query gametime', /The game time is \d+/);
      const t0 = Number(/(\d+)/.exec(first ?? '0')?.[1]);
      for (;;) {
        await sleep(100);
        const now = await run.commands.ask('time query gametime', /The game time is \d+/);
        if (Number(/(\d+)/.exec(now ?? '0')?.[1]) >= t0 + n) return;
      }
    },
    mark(name) {
      server.send(`say STEP ${name}`);
      return server.lines.length;
    },
    async stop() {
      for (const b of bots.values()) b.close();
      server.send('stop');
      const timer = setTimeout(() => server.kill(), 90_000);
      const code = await server.exited;
      clearTimeout(timer);
      return code;
    },
  };
  return run;
}

/** The lines worth keeping from a log: the spike's own, chat, warnings and errors. */
export function keep(lines: readonly string[]): string[] {
  return lines.filter((l) =>
    /\[b1096\]|\[driver\]|STEP |System chat|WARN|ERROR|Exception|\bat [a-z]|<Pat>|<|joined the game|left the game|Done \(|Stopping|reload|Reload|bossbar|loaded|Loaded|Not Secure|has -?\d+ \[|Can't get value/.test(
      l,
    ),
  );
}
