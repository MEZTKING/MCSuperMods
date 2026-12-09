/**
 * The wire format the stand-in players speak (B787, B780 P7): VarInts, strings, network NBT,
 * frames with and without compression, and the few packet bodies whose layout depends on the
 * Minecraft version (kept per target in {@link PACKET_FORMATS}).
 *
 * Packet ids are never written here: they come from the server's own data generator report at
 * run time (`report.ts`). The layouts are the public protocol's. Only erasable TypeScript and
 * `node:` imports.
 */
import { createHash } from 'node:crypto';
import { deflateSync, inflateSync } from 'node:zlib';

// ---------------------------------------------------------------- writing

export function varint(n: number): Buffer {
  const out: number[] = [];
  let v = n >>> 0;
  do {
    let byte = v & 0x7f;
    v >>>= 7;
    if (v !== 0) byte |= 0x80;
    out.push(byte);
  } while (v !== 0);
  return Buffer.from(out);
}

export function str(s: string): Buffer {
  const bytes = Buffer.from(s, 'utf8');
  return Buffer.concat([varint(bytes.length), bytes]);
}

export function u16(n: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n);
  return b;
}

export function i16(n: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeInt16BE(n);
  return b;
}

export function f32(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeFloatBE(n);
  return b;
}

export function f64(n: number): Buffer {
  const b = Buffer.alloc(8);
  b.writeDoubleBE(n);
  return b;
}

export function bool(v: boolean): Buffer {
  return Buffer.from([v ? 1 : 0]);
}

export function i64(n: bigint): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigInt64BE(BigInt.asIntN(64, n));
  return b;
}

/** A block position packed into a long (x 26 bits, z 26 bits, y 12 bits). */
export function position(x: number, y: number, z: number): Buffer {
  const b = Buffer.alloc(8);
  const packed =
    ((BigInt(x) & 0x3ffffffn) << 38n) | ((BigInt(z) & 0x3ffffffn) << 12n) | (BigInt(y) & 0xfffn);
  b.writeBigInt64BE(BigInt.asIntN(64, packed));
  return b;
}

/** The UUID an offline-mode server gives a name (`OfflinePlayer:<name>`, version 3). */
export function offlineUuid(name: string): Buffer {
  const h = createHash('md5').update(`OfflinePlayer:${name}`).digest();
  h[6] = ((h[6] as number) & 0x0f) | 0x30;
  h[8] = ((h[8] as number) & 0x3f) | 0x80;
  return h;
}

/**
 * One frame: the length, then (with compression on, `threshold >= 0`) the uncompressed length
 * or 0, then the id and body.
 */
export function frame(id: number, body: Buffer, threshold: number): Buffer {
  const data = Buffer.concat([varint(id), body]);
  if (threshold < 0) return Buffer.concat([varint(data.length), data]);
  const inner =
    data.length >= threshold
      ? Buffer.concat([varint(data.length), deflateSync(data)])
      : Buffer.concat([varint(0), data]);
  return Buffer.concat([varint(inner.length), inner]);
}

/** One packet read off the wire: its id, its body and the bytes after its frame. */
export interface TakenFrame {
  id: number;
  body: Reader;
  rest: Buffer;
}

/**
 * Takes the first whole frame off `buffer`, or `undefined` while it is incomplete. One frame at
 * a time, because a packet (`login_compression`) can change how the next frame is read.
 */
export function takeFrame(buffer: Buffer, threshold: number): TakenFrame | undefined {
  let length = 0;
  let shift = 0;
  let i = 0;
  let complete = false;
  while (i < buffer.length && i < 5) {
    const byte = buffer[i++] as number;
    length |= (byte & 0x7f) << shift;
    shift += 7;
    if ((byte & 0x80) === 0) {
      complete = true;
      break;
    }
  }
  if (!complete || buffer.length < i + length) return undefined;
  let data = buffer.subarray(i, i + length);
  if (threshold >= 0) {
    const r = new Reader(data);
    const size = r.varint();
    data = size === 0 ? r.rest() : inflateSync(r.rest());
  }
  const body = new Reader(data);
  return { id: body.varint(), body, rest: buffer.subarray(i + length) };
}

/** Every whole frame of `buffer` read with one threshold, and the bytes left over. */
export function splitFrames(
  buffer: Buffer,
  threshold: number,
): { packets: { id: number; body: Reader }[]; rest: Buffer } {
  const packets: { id: number; body: Reader }[] = [];
  let rest = buffer;
  for (;;) {
    const taken = takeFrame(rest, threshold);
    if (taken === undefined) return { packets, rest };
    packets.push({ id: taken.id, body: taken.body });
    rest = taken.rest;
  }
}

// ---------------------------------------------------------------- reading

/** A network NBT value as plain data. */
export type Nbt = null | number | bigint | string | Buffer | Nbt[] | { [key: string]: Nbt };

export class Reader {
  b: Buffer;
  o = 0;

  constructor(buffer: Buffer) {
    this.b = buffer;
  }

  private need(n: number): void {
    if (this.o + n > this.b.length) throw new Error(`read past the end (${this.o} + ${n})`);
  }

  byte(): number {
    this.need(1);
    return this.b[this.o++] as number;
  }

  varint(): number {
    let n = 0;
    let shift = 0;
    for (let i = 0; i < 5; i++) {
      const byte = this.byte();
      n |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) return n;
      shift += 7;
    }
    throw new Error('VarInt too long');
  }

  str(): string {
    const n = this.varint();
    this.need(n);
    const s = this.b.toString('utf8', this.o, this.o + n);
    this.o += n;
    return s;
  }

  i32(): number {
    this.need(4);
    const v = this.b.readInt32BE(this.o);
    this.o += 4;
    return v;
  }

  i64(): bigint {
    this.need(8);
    const v = this.b.readBigInt64BE(this.o);
    this.o += 8;
    return v;
  }

  f32(): number {
    this.need(4);
    const v = this.b.readFloatBE(this.o);
    this.o += 4;
    return v;
  }

  f64(): number {
    this.need(8);
    const v = this.b.readDoubleBE(this.o);
    this.o += 8;
    return v;
  }

  bool(): boolean {
    return this.byte() !== 0;
  }

  rest(): Buffer {
    return this.b.subarray(this.o);
  }

  /** Network NBT: a type byte, then the payload with no root name. */
  nbt(): Nbt {
    return this.tag(this.byte());
  }

  /** File NBT (a saved `.dat` once unzipped): a type byte, the root's name, then the payload. */
  fileNbt(): Nbt {
    const type = this.byte();
    this.nbtString();
    return this.tag(type);
  }

  /** A UUID as 32 hex digits. */
  uuid(): string {
    this.need(16);
    const hex = this.b.toString('hex', this.o, this.o + 16);
    this.o += 16;
    return hex;
  }

  private tag(type: number): Nbt {
    switch (type) {
      case 0:
        return null;
      case 1:
        this.need(1);
        return this.b.readInt8(this.o++);
      case 2: {
        this.need(2);
        const v = this.b.readInt16BE(this.o);
        this.o += 2;
        return v;
      }
      case 3:
        return this.i32();
      case 4:
        return this.i64();
      case 5:
        return this.f32();
      case 6:
        return this.f64();
      case 7: {
        const n = this.i32();
        this.need(n);
        const v = this.b.subarray(this.o, this.o + n);
        this.o += n;
        return v;
      }
      case 8:
        return this.nbtString();
      case 9: {
        const t = this.byte();
        const n = this.i32();
        const out: Nbt[] = [];
        for (let i = 0; i < n; i++) out.push(this.tag(t));
        return out;
      }
      case 10: {
        const out: { [key: string]: Nbt } = {};
        for (;;) {
          const t = this.byte();
          if (t === 0) return out;
          out[this.nbtString()] = this.tag(t);
        }
      }
      case 11: {
        const n = this.i32();
        const out: Nbt[] = [];
        for (let i = 0; i < n; i++) out.push(this.i32());
        return out;
      }
      case 12: {
        const n = this.i32();
        const out: Nbt[] = [];
        for (let i = 0; i < n; i++) out.push(this.i64());
        return out;
      }
      default:
        throw new Error(`unknown NBT tag ${type}`);
    }
  }

  private nbtString(): string {
    this.need(2);
    const n = this.b.readUInt16BE(this.o);
    this.o += 2;
    this.need(n);
    const s = this.b.toString('utf8', this.o, this.o + n);
    this.o += n;
    return s;
  }
}

/** The plain text of a text component (string, list, or compound with text, translate, extra). */
export function plain(c: Nbt | undefined): string {
  if (c === null || c === undefined) return '';
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map(plain).join('');
  if (typeof c !== 'object' || Buffer.isBuffer(c)) return String(c);
  let s = '';
  const text = c.text;
  if (typeof text === 'string') s += text;
  else if (c[''] !== undefined) s += plain(c['']);
  const translate = c.translate;
  if (typeof translate === 'string') {
    const args = c.with;
    s += Array.isArray(args) ? `${translate}(${args.map(plain).join(', ')})` : translate;
  }
  if (c.extra !== undefined) s += plain(c.extra);
  return s;
}

/** The colour names of the protocol's colour ids (ChatFormatting's order). */
export const COLOURS = [
  'black',
  'dark_blue',
  'dark_green',
  'dark_aqua',
  'dark_red',
  'dark_purple',
  'gold',
  'gray',
  'dark_gray',
  'blue',
  'green',
  'aqua',
  'red',
  'light_purple',
  'yellow',
  'white',
] as const;

/** A team as a player's client learns it from `set_player_team`. */
export interface TeamInfo {
  name: string;
  displayName: string;
  friendlyFire: boolean;
  colour: string;
  prefix: string;
  suffix: string;
  players: string[];
}

// ---------------------------------------------------------------- per-target formats

/** The bodies whose layout changes between Minecraft versions. */
export interface PacketFormat {
  /** `client_information` in the configuration phase. */
  clientInformation(): Buffer;
  /** The answer to `player_position`. */
  acceptTeleportation(id: number, pos: readonly number[], rot: readonly number[]): Buffer;
  /** Reads `player_position` after its id: the teleport id, the position and the rotation. */
  readPlayerPosition(r: Reader): { id: number; pos: number[]; rot: number[] };
  /** Reads `set_player_team`: the team's parameters when the packet carries them. */
  readTeam(r: Reader): {
    name: string;
    method: number;
    team?: Omit<TeamInfo, 'name' | 'players'>;
    players: string[];
  };
  /** `container_click` for a left click with nothing carried. */
  containerClick(container: number, stateId: number, slot: number): Buffer;
  /** `player_action` starting (a click) or stopping (letting go) the breaking of a block, from above. */
  playerAction(action: 'start' | 'stop', pos: readonly number[], sequence: number): Buffer;
  /** `attack`: a left click on an entity. */
  attack(entity: number): Buffer;
  /** `interact`: a right click on an entity with the main hand. */
  interact(entity: number): Buffer;
  /** `use_item_on`: a right click on the top of a block with the main hand. */
  useItemOn(pos: readonly number[], sequence: number): Buffer;
  /** `use_item`: a right click in the air with the main hand. */
  useItem(sequence: number, rot: readonly number[]): Buffer;
  /** `set_carried_item`: a hotbar slot, 0 to 8. */
  setCarriedItem(slot: number): Buffer;
  /** `move_player_status_only`: standing on the ground or not. */
  statusOnly(onGround: boolean): Buffer;
  /** Reads `add_entity` after its id: the entity's network id and its UUID (32 hex digits). */
  readAddEntity(r: Reader): { id: number; uuid: string };
  /**
   * `chat`: an unsigned chat line (B1106), as a client without a chat session sends it to an
   * offline-mode server, with nothing acknowledged.
   */
  chat(text: string, timestamp: bigint, salt: bigint): Buffer;
}

/** The layouts of the protocol MSM's first target speaks. */
const FIRST: PacketFormat = {
  clientInformation: () =>
    Buffer.concat([
      str('en_us'),
      Buffer.from([4]), // view distance
      varint(0), // chat mode: enabled
      Buffer.from([1, 0x7f]), // chat colours, skin parts
      varint(1), // main hand: right
      Buffer.from([0, 1]), // text filtering, allow listing
      varint(0), // particles: all
    ]),
  // The confirmation carries the id, the position and both rotations (B780 P7: found from the
  // server's own decode errors).
  acceptTeleportation: (id, pos, rot) =>
    Buffer.concat([
      varint(id),
      f64(pos[0] ?? 0),
      f64(pos[1] ?? 0),
      f64(pos[2] ?? 0),
      f32(rot[0] ?? 0),
      f32(rot[1] ?? 0),
    ]),
  readPlayerPosition: (r) => {
    const id = r.varint();
    const pos = [r.f64(), r.f64(), r.f64()];
    r.f64(); // velocity
    r.f64();
    r.f64();
    const rot = [r.f32(), r.f32()];
    return { id, pos, rot };
  },
  readTeam: (r) => {
    const name = r.str();
    const method = r.byte();
    let team: Omit<TeamInfo, 'name' | 'players'> | undefined;
    if (method === 0 || method === 2) {
      // Read from a real server of MSM's first target (B787): the three texts first, then the
      // name tag visibility, the collision rule, the colour as an optional (a flag, then the
      // id) and the option flags last.
      const displayName = plain(r.nbt());
      const prefix = plain(r.nbt());
      const suffix = plain(r.nbt());
      r.varint(); // name tag visibility
      r.varint(); // collision rule
      const colourId = r.bool() ? r.varint() : -1;
      const flags = r.byte();
      team = {
        displayName,
        friendlyFire: (flags & 1) !== 0,
        colour: colourId < 0 ? 'none' : (COLOURS[colourId] ?? `colour ${colourId}`),
        prefix,
        suffix,
      };
    }
    const players: string[] = [];
    if (method === 0 || method === 3 || method === 4) {
      const n = r.varint();
      for (let i = 0; i < n; i++) players.push(r.str());
    }
    return team === undefined ? { name, method, players } : { name, method, team, players };
  },
  containerClick: (container, stateId, slot) =>
    Buffer.concat([
      varint(container),
      varint(stateId),
      i16(slot),
      Buffer.from([0]), // button
      varint(0), // mode: pick up
      varint(0), // no changed slots
      Buffer.from([0]), // nothing carried
    ]),
  // The action's enum has CHANGE_DESTROY_DIRECTION second (B790: read from the server's own
  // classes), so STOP_DESTROY_BLOCK is 3, not the older protocols' 2. The face is up (1).
  playerAction: (action, pos, sequence) =>
    Buffer.concat([
      varint(action === 'start' ? 0 : 3),
      position(pos[0] ?? 0, pos[1] ?? 0, pos[2] ?? 0),
      Buffer.from([1]),
      varint(sequence),
    ]),
  attack: (entity) => varint(entity),
  // The entity, the hand, the place on it (a packed vector: one 0 byte for none) and sneaking
  // (B790: found from the server's own decode errors).
  interact: (entity) => Buffer.concat([varint(entity), varint(0), Buffer.from([0]), bool(false)]),
  useItemOn: (pos, sequence) =>
    Buffer.concat([
      varint(0), // main hand
      position(pos[0] ?? 0, pos[1] ?? 0, pos[2] ?? 0),
      varint(1), // the top face
      f32(0.5),
      f32(1),
      f32(0.5),
      bool(false), // inside the block
      bool(false), // the world border hit
      varint(sequence),
    ]),
  useItem: (sequence, rot) =>
    Buffer.concat([varint(0), varint(sequence), f32(rot[0] ?? 0), f32(rot[1] ?? 0)]),
  setCarriedItem: (slot) => i16(slot),
  statusOnly: (onGround) => Buffer.from([onGround ? 1 : 0]),
  readAddEntity: (r) => ({ id: r.varint(), uuid: r.uuid() }),
  // The text, the time in milliseconds, the salt, no signature, then the last seen messages:
  // the offset, 20 acknowledgement bits in three bytes and the checksum (0: not checked).
  chat: (text, timestamp, salt) =>
    Buffer.concat([
      str(text),
      i64(timestamp),
      i64(salt),
      bool(false),
      varint(0),
      Buffer.from([0, 0, 0]),
      Buffer.from([0]),
    ]),
};

/**
 * The packet layouts per target, by the Minecraft version of the facts file. A target missing
 * here is refused with a message: add its layouts (and a test) when MSM gains a target Paper
 * builds for.
 */
export const PACKET_FORMATS: Readonly<Record<string, PacketFormat>> = {
  '26.3': FIRST, // msm-allow-version: the per-target table ADR 0134's rules ask for
};

export function packetFormat(minecraft: string): PacketFormat {
  const format = PACKET_FORMATS[minecraft];
  if (format === undefined) {
    throw new Error(
      `no stand-in player packet layouts for Minecraft ${minecraft}; known: ${Object.keys(PACKET_FORMATS).join(', ')}`,
    );
  }
  return format;
}
