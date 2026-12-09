import { describe, expect, it } from 'vitest';
import {
  f32,
  f64,
  frame,
  offlineUuid,
  PACKET_FORMATS,
  packetFormat,
  plain,
  position,
  Reader,
  splitFrames,
  str,
  takeFrame,
  varint,
} from './packets.ts';

/** The one target the table knows today, picked without writing its version here. */
const firstVersion = Object.keys(PACKET_FORMATS)[0] as string;
const format = packetFormat(firstVersion);

/** Network NBT for a plain string component. */
const nbtString = (s: string) => {
  const bytes = Buffer.from(s, 'utf8');
  const length = Buffer.alloc(2);
  length.writeUInt16BE(bytes.length);
  return Buffer.concat([Buffer.from([8]), length, bytes]);
};

describe('varint', () => {
  it('writes and reads back small, large and negative values', () => {
    for (const n of [0, 1, 127, 128, 255, 25565, 2097151, 2147483647, -1]) {
      expect(new Reader(varint(n)).varint() | 0).toBe(n);
    }
    expect([...varint(300)]).toEqual([0xac, 0x02]);
    expect([...varint(-1)]).toEqual([0xff, 0xff, 0xff, 0xff, 0x0f]);
  });

  it('refuses a VarInt longer than five bytes and a read past the end', () => {
    expect(() => new Reader(Buffer.from([0x80, 0x80, 0x80, 0x80, 0x80, 0x01])).varint()).toThrow(
      /too long/,
    );
    expect(() => new Reader(Buffer.from([0x05, 0x61])).str()).toThrow(/past the end/);
  });
});

describe('frames', () => {
  it('round-trips a frame without compression', () => {
    const bytes = frame(0x2a, str('hello'), -1);
    const taken = takeFrame(bytes, -1);
    expect(taken?.id).toBe(0x2a);
    expect(taken?.body.str()).toBe('hello');
    expect(taken?.rest.length).toBe(0);
  });

  it('round-trips small and compressed frames with a threshold', () => {
    const small = frame(1, str('x'), 256);
    const big = frame(2, str('y'.repeat(1000)), 256);
    expect(big.length).toBeLessThan(200);
    const { packets, rest } = splitFrames(Buffer.concat([small, big]), 256);
    expect(packets.map((p) => p.id)).toEqual([1, 2]);
    expect(packets[0]?.body.str()).toBe('x');
    expect(packets[1]?.body.str()).toBe('y'.repeat(1000));
    expect(rest.length).toBe(0);
  });

  it('keeps an incomplete frame for later', () => {
    const bytes = frame(3, str('later'), -1);
    expect(takeFrame(bytes.subarray(0, bytes.length - 1), -1)).toBeUndefined();
    expect(takeFrame(Buffer.alloc(0), -1)).toBeUndefined();
  });
});

describe('network NBT and text', () => {
  it('reads a compound with every common tag', () => {
    const name = (s: string) => {
      const b = Buffer.from(s);
      const l = Buffer.alloc(2);
      l.writeUInt16BE(b.length);
      return Buffer.concat([l, b]);
    };
    const int = Buffer.alloc(4);
    int.writeInt32BE(-7);
    const body = Buffer.concat([
      Buffer.from([10]),
      Buffer.from([8]),
      name('text'),
      name('Hi '),
      Buffer.from([3]),
      name('n'),
      int,
      Buffer.from([9]),
      name('extra'),
      Buffer.from([8, 0, 0, 0, 1]),
      name('there'),
      Buffer.from([0]),
    ]);
    const value = new Reader(body).nbt();
    expect(value).toEqual({ text: 'Hi ', n: -7, extra: ['there'] });
    expect(plain(value)).toBe('Hi there');
  });

  it('gives the plain text of strings, lists and translations', () => {
    expect(plain('a')).toBe('a');
    expect(plain(['a', { text: 'b' }])).toBe('ab');
    expect(plain({ translate: 'multiplayer.player.joined', with: ['Ann'] })).toBe(
      'multiplayer.player.joined(Ann)',
    );
    expect(plain({ '': 'root' })).toBe('root');
    expect(plain(null)).toBe('');
  });
});

describe('positions and names', () => {
  it('packs a block position into x 26, z 26 and y 12 bits', () => {
    const r = new Reader(position(12, 66, 4));
    const packed = r.i64();
    expect(packed >> 38n).toBe(12n);
    expect((packed >> 12n) & 0x3ffffffn).toBe(4n);
    expect(packed & 0xfffn).toBe(66n);
    const negative = new Reader(position(-12, -64, -3)).i64();
    expect(negative >> 38n).toBe(-12n);
    expect(BigInt.asIntN(12, negative & 0xfffn)).toBe(-64n);
  });

  it('gives an offline name a version 3 UUID', () => {
    const uuid = offlineUuid('msmskyfirst');
    expect(uuid.length).toBe(16);
    expect((uuid[6] as number) >> 4).toBe(3);
    expect((uuid[8] as number) >> 6).toBe(2);
    expect(offlineUuid('msmskyfirst').equals(uuid)).toBe(true);
    expect(offlineUuid('msmskysecond').equals(uuid)).toBe(false);
  });
});

describe('per-target formats', () => {
  it('refuses a version without layouts', () => {
    expect(() => packetFormat('99.1')).toThrow(
      /no stand-in player packet layouts for Minecraft 99.1/,
    );
  });

  it('answers a teleport with the id, the position and both rotations (B780 P7)', () => {
    const body = format.acceptTeleportation(5, [8.5, -64, 8.5], [90, 0]);
    const r = new Reader(body);
    expect(r.varint()).toBe(5);
    expect([r.f64(), r.f64(), r.f64(), r.f32(), r.f32()]).toEqual([8.5, -64, 8.5, 90, 0]);
    expect(r.rest().length).toBe(0);
  });

  it('reads player_position: id, position, velocity, rotation', () => {
    const body = Buffer.concat([
      varint(9),
      f64(1),
      f64(2),
      f64(3),
      f64(0),
      f64(0),
      f64(0),
      f32(45),
      f32(-10),
      Buffer.from([0, 0, 0, 0]),
    ]);
    expect(format.readPlayerPosition(new Reader(body))).toEqual({
      id: 9,
      pos: [1, 2, 3],
      rot: [45, -10],
    });
  });

  it('reads a created team as a real server of the first target sent it', () => {
    // The layout of a `set_player_team` body seen on Paper (B787), the packet id left out:
    // name, method 0, display name, prefix, suffix, name tag visibility, collision rule,
    // colour present and red, options (see friendly invisibles), no players.
    const body = Buffer.concat([
      str('msm_sample_game_modes.arena.red'),
      Buffer.from([0]),
      nbtString('Red'),
      nbtString('[Red] '),
      nbtString(''),
      varint(0),
      varint(2),
      Buffer.from([1]),
      varint(12),
      Buffer.from([2]),
      varint(0),
    ]);
    expect(format.readTeam(new Reader(body))).toEqual({
      name: 'msm_sample_game_modes.arena.red',
      method: 0,
      team: {
        displayName: 'Red',
        friendlyFire: false,
        colour: 'red',
        prefix: '[Red] ',
        suffix: '',
      },
      players: [],
    });
  });

  it('reads players joining a team, with no parameters', () => {
    const body = Buffer.concat([str('t'), Buffer.from([3]), varint(2), str('Ann'), str('Bo')]);
    expect(format.readTeam(new Reader(body))).toEqual({
      name: 't',
      method: 3,
      players: ['Ann', 'Bo'],
    });
  });

  it('writes a left click with nothing carried', () => {
    const r = new Reader(format.containerClick(3, 7, 13));
    expect([r.varint(), r.varint(), r.i32() >> 16]).toEqual([3, 7, 13]);
  });

  it('writes the B790 actions: mining, a use on a block, a use of an entity, a hotbar slot', () => {
    const start = new Reader(format.playerAction('start', [1, 2, 3], 9));
    expect(start.varint()).toBe(0);
    expect(start.rest()).toEqual(Buffer.concat([position(1, 2, 3), Buffer.from([1]), varint(9)]));
    expect(new Reader(format.playerAction('stop', [1, 2, 3], 10)).varint()).toBe(3);
    const use = new Reader(format.useItemOn([3, 101, 0], 4));
    expect(use.varint()).toBe(0);
    expect(use.rest()).toEqual(
      Buffer.concat([
        position(3, 101, 0),
        varint(1),
        f32(0.5),
        f32(1),
        f32(0.5),
        Buffer.from([0, 0]),
        varint(4),
      ]),
    );
    expect(format.interact(300)).toEqual(
      Buffer.concat([varint(300), varint(0), Buffer.from([0, 0])]),
    );
    expect(format.attack(300)).toEqual(varint(300));
    expect(format.setCarriedItem(8)).toEqual(Buffer.from([0, 8]));
    expect(format.statusOnly(true)).toEqual(Buffer.from([1]));
    const added = new Reader(
      Buffer.concat([
        varint(42),
        Buffer.from('0123456789abcdef0123456789ABCDEF', 'hex'),
        varint(1),
      ]),
    );
    expect(format.readAddEntity(added)).toEqual({
      id: 42,
      uuid: '0123456789abcdef0123456789abcdef',
    });
  });

  it('writes an unsigned chat line with nothing acknowledged (B1106)', () => {
    const r = new Reader(format.chat('hush now', 1_700_000_000_123n, 5n));
    expect(r.str()).toBe('hush now');
    expect(r.i64()).toBe(1_700_000_000_123n);
    expect(r.i64()).toBe(5n);
    // No signature, offset 0, 20 acknowledgement bits in three bytes, checksum 0.
    expect(r.rest()).toEqual(Buffer.from([0, 0, 0, 0, 0, 0]));
  });

  it('describes the client in the configuration phase', () => {
    const r = new Reader(format.clientInformation());
    expect(r.str()).toBe('en_us');
  });
});
