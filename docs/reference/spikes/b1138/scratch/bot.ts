// Throwaway (B1138): the smallest offline-mode client that gets a real player into a dedicated
// server, so the game itself writes the player's file and makes a map. Packet ids are read from the
// game's own report (`java -DbundlerMainClass=net.minecraft.data.Main -jar server.jar --reports`,
// reports/packets.json); the protocol number from version.json in the server jar. The server must
// run with network-compression-threshold=-1 and online-mode=false.
import { readFileSync } from 'node:fs';
import { connect, type Socket } from 'node:net';

type Ids = Record<string, Record<string, Record<string, { protocol_id: number }>>>;

function varint(n: number): Buffer {
  const out: number[] = [];
  let v = n >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
  return Buffer.from(out);
}
function str(s: string): Buffer {
  const b = Buffer.from(s, 'utf8');
  return Buffer.concat([varint(b.length), b]);
}
function readVarint(buf: Buffer, at: number): { value: number; next: number } | null {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    if (at + i >= buf.length) return null;
    const b = buf[at + i] as number;
    value |= (b & 0x7f) << (7 * i);
    if ((b & 0x80) === 0) return { value: value | 0, next: at + i + 1 };
  }
  throw new Error('bad varint');
}

export interface Bot {
  state: () => string;
  log: string[];
  seen: Map<string, number>;
  useItem(hand?: number): void;
  close(): Promise<void>;
  waitState(state: string, seconds: number): Promise<boolean>;
}

export function joinServer(port: number, name: string, reportsDir: string, protocol: number, verbose = false): Bot {
  const ids = JSON.parse(readFileSync(`${reportsDir}/packets.json`, 'utf8')) as Ids;
  const id = (phase: string, side: string, packet: string): number => ids[phase]?.[side]?.[`minecraft:${packet}`]?.protocol_id ?? -1;
  const nameOf = (phase: string, n: number): string => {
    for (const [k, v] of Object.entries(ids[phase]?.clientbound ?? {})) if (v.protocol_id === n) return k.replace('minecraft:', '');
    return `?${n}`;
  };
  const log: string[] = [];
  const seen = new Map<string, number>();
  let phase = 'login';
  let sequence = 1;
  let loaded = false;
  const socket: Socket = connect(port, '127.0.0.1');
  const send = (ph: string, packet: string, body: Buffer = Buffer.alloc(0)) => {
    const pid = id(ph, 'serverbound', packet);
    if (pid < 0) throw new Error(`no serverbound ${ph} ${packet}`);
    const payload = Buffer.concat([varint(pid), body]);
    socket.write(Buffer.concat([varint(payload.length), payload]));
    if (verbose) log.push(`> ${ph} ${packet} ${body.length}`);
  };
  socket.on('connect', () => {
    const hs = Buffer.concat([varint(0), varint(protocol), str('127.0.0.1'), Buffer.from([port >> 8, port & 0xff]), varint(2)]);
    socket.write(Buffer.concat([varint(hs.length), hs]));
    send('login', 'hello', Buffer.concat([str(name), Buffer.alloc(16)]));
  });
  let pending = Buffer.alloc(0);
  const handle = (pid: number, body: Buffer) => {
    const packet = nameOf(phase, pid);
    seen.set(`${phase}:${packet}`, (seen.get(`${phase}:${packet}`) ?? 0) + 1);
    if (verbose && phase !== 'play') log.push(`< ${phase} ${packet} ${body.length} ${body.subarray(0, 48).toString('hex')}`);
    if (phase === 'login') {
      if (packet === 'login_disconnect') log.push(`login disconnect: ${body.toString('utf8')}`);
      else if (packet === 'login_compression' || packet === 'setup_compression') throw new Error('compression must be off');
      else if (packet === 'apply_options') send('login', 'options_applied');
      else if (packet === 'login_finished') {
        send('login', 'login_acknowledged');
        phase = 'configuration';
      }
    } else if (phase === 'configuration') {
      if (packet === 'select_known_packs') send('configuration', 'select_known_packs', varint(0));
      else if (packet === 'keep_alive') send('configuration', 'keep_alive', body);
      else if (packet === 'ping') send('configuration', 'pong', body);
      else if (packet === 'code_of_conduct') send('configuration', 'accept_code_of_conduct');
      else if (packet === 'disconnect') log.push(`configuration disconnect: ${body.toString('utf8')}`);
      else if (packet === 'finish_configuration') {
        send('configuration', 'finish_configuration');
        phase = 'play';
      }
    } else {
      if (packet === 'keep_alive') send('play', 'keep_alive', body);
      else if (packet === 'ping') send('play', 'pong', body);
      else if (packet === 'disconnect') log.push(`play disconnect: ${body.toString('latin1')}`);
      else if (packet === 'chunk_batch_finished') {
        const f = Buffer.alloc(4);
        f.writeFloatBE(20);
        send('play', 'chunk_batch_received', f);
      } else if (packet === 'player_position') {
        // The teleport is left unconfirmed (26.3 refused the one-varint answer older versions take);
        // the server then ignores movement, which this bot never sends, and keeps ticking the player.
        if (!loaded) {
          loaded = true;
          send('play', 'player_loaded');
        }
      }
    }
  };
  socket.on('data', (chunk) => {
    pending = Buffer.concat([pending, chunk]);
    for (;;) {
      const len = readVarint(pending, 0);
      if (len === null || pending.length < len.next + len.value) break;
      const frame = pending.subarray(len.next, len.next + len.value);
      pending = pending.subarray(len.next + len.value);
      const pid = readVarint(frame, 0);
      if (pid === null) continue;
      try {
        handle(pid.value, frame.subarray(pid.next));
      } catch (error) {
        log.push(`error: ${String(error)}`);
      }
    }
  });
  socket.on('error', (e) => log.push(`socket error: ${e.message}`));
  socket.on('close', () => {
    log.push('closed');
    phase = 'closed';
  });
  return {
    state: () => phase,
    log,
    seen,
    useItem(hand = 0) {
      const f = Buffer.alloc(8);
      send('play', 'use_item', Buffer.concat([varint(hand), varint(sequence++), f]));
    },
    close() {
      return new Promise((res) => {
        if (phase === 'closed') return res();
        socket.once('close', () => res());
        socket.end();
        setTimeout(() => socket.destroy(), 2000);
      });
    },
    async waitState(state, seconds) {
      for (let i = 0; i < seconds * 10; i++) {
        if (phase === state) return true;
        await new Promise((r) => setTimeout(r, 100));
      }
      return phase === state;
    },
  };
}
