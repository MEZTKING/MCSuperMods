/**
 * A stand-in player driven by a recorded packet stream: the server's side of a join, written
 * frame by frame in the protocol's layouts with invented packet ids (real ids come only from a
 * server's report at run time and are never committed), fed to the bot with no network.
 */
import { describe, expect, it } from 'vitest';
import { Bot, protocolOfStatus } from './client.ts';
import {
  f32,
  f64,
  frame,
  PACKET_FORMATS,
  packetFormat,
  type Reader,
  str,
  takeFrame,
  varint,
} from './packets.ts';
import { packetIds } from './report.ts';

const format = packetFormat(Object.keys(PACKET_FORMATS)[0] as string);

const names = {
  login: {
    clientbound: ['login_disconnect', 'hello', 'login_finished', 'login_compression'],
    serverbound: ['hello', 'key', 'login_acknowledged'],
  },
  configuration: {
    clientbound: ['disconnect', 'finish_configuration', 'keep_alive', 'ping', 'select_known_packs'],
    serverbound: [
      'client_information',
      'finish_configuration',
      'keep_alive',
      'pong',
      'select_known_packs',
    ],
  },
  play: {
    clientbound: [
      'block_changed_ack',
      'keep_alive',
      'player_position',
      'system_chat',
      'set_title_text',
      'set_player_team',
      'player_combat_kill',
      'set_health',
      'add_entity',
      'remove_entities',
      'show_dialog',
      'clear_dialog',
      'respawn',
      'container_set_content',
    ],
    serverbound: [
      'accept_teleportation',
      'player_loaded',
      'keep_alive',
      'player_action',
      'chat_command',
      'client_command',
      'move_player_status_only',
      'use_item_on',
      'use_item',
      'set_carried_item',
      'attack',
      'interact',
      'chat',
      'container_click',
    ],
  },
} as const;

/** A report with invented ids: 3, 4, 5 ... in each list (0 is the handshake's). */
function fakeReport(): unknown {
  const report: Record<string, Record<string, Record<string, { protocol_id: number }>>> = {};
  for (const [phase, directions] of Object.entries(names)) {
    report[phase] = {};
    for (const [direction, list] of Object.entries(directions) as [string, readonly string[]][]) {
      const packets: Record<string, { protocol_id: number }> = {};
      list.forEach((name: string, i: number) => {
        packets[`minecraft:${name}`] = { protocol_id: i + 3 };
      });
      (report[phase] as Record<string, unknown>)[direction] = packets;
    }
  }
  return report;
}

const ids = packetIds(fakeReport());
const id = (phase: keyof typeof names, direction: 'clientbound' | 'serverbound', name: string) =>
  ids[phase]?.[direction]?.[name] as number;

/** Reads every frame the bot sent, as `phase name` with its body. */
function sentNames(sent: Buffer[], thresholds: number[]): { name: string; body: Reader }[] {
  const out: { name: string; body: Reader }[] = [];
  sent.forEach((bytes, i) => {
    const taken = takeFrame(bytes, thresholds[i] as number);
    if (taken === undefined) throw new Error('incomplete frame sent');
    out.push({ name: String(taken.id), body: taken.body });
  });
  return out;
}

describe('a stand-in player on a recorded stream', () => {
  it('logs in, configures, confirms its teleport and keeps what it is sent', async () => {
    const bot = new Bot({ name: 'msmtest', port: 25565, ids, protocol: 4242, format });
    const sent: Buffer[] = [];
    const thresholds: number[] = [];
    bot.start((bytes) => {
      sent.push(bytes);
      thresholds.push(bot.threshold);
    });
    // Handshake (id 0, intent 2) and hello.
    const handshake = takeFrame(sent[0] as Buffer, -1);
    expect(handshake?.id).toBe(0);
    expect(handshake?.body.varint()).toBe(4242);
    expect(takeFrame(sent[1] as Buffer, -1)?.id).toBe(id('login', 'serverbound', 'hello'));

    // Compression on, then the rest compressed; the stream is split at an odd place.
    const stream = Buffer.concat([
      frame(id('login', 'clientbound', 'login_compression'), varint(64), -1),
      frame(id('login', 'clientbound', 'login_finished'), Buffer.alloc(20), 64),
    ]);
    bot.receive(stream.subarray(0, 7));
    bot.receive(stream.subarray(7));
    expect(bot.threshold).toBe(64);
    expect(bot.phase).toBe('configuration');

    const known = Buffer.concat([varint(1), str('minecraft'), str('core'), str('1')]);
    bot.receive(
      Buffer.concat([
        frame(id('configuration', 'clientbound', 'select_known_packs'), known, 64),
        frame(id('configuration', 'clientbound', 'keep_alive'), Buffer.alloc(8, 7), 64),
        frame(id('configuration', 'clientbound', 'finish_configuration'), Buffer.alloc(0), 64),
      ]),
    );
    expect(bot.phase).toBe('play');

    const teleport = Buffer.concat([
      varint(1),
      f64(8.5),
      f64(-64),
      f64(8.5),
      f64(0),
      f64(0),
      f64(0),
      f32(0),
      f32(0),
      Buffer.alloc(4),
    ]);
    const team = Buffer.concat([
      str('msm.red'),
      Buffer.from([0, 8, 0, 3]),
      Buffer.from('Red'),
      Buffer.from([8, 0, 6]),
      Buffer.from('[Red] '),
      Buffer.from([8, 0, 0]),
      varint(0),
      varint(2),
      Buffer.from([1]),
      varint(12),
      Buffer.from([2]),
      varint(1),
      str('msmtest'),
    ]);
    const chat = Buffer.concat([Buffer.from([8, 0, 7]), Buffer.from('Welcome'), Buffer.from([0])]);
    const overlay = Buffer.concat([Buffer.from([8, 0, 2]), Buffer.from('hi'), Buffer.from([1])]);
    const title = Buffer.concat([Buffer.from([8, 0, 10]), Buffer.from('Round over')]);
    const health = Buffer.concat([f32(14), varint(20), f32(5)]);
    bot.receive(
      Buffer.concat([
        frame(id('play', 'clientbound', 'player_position'), teleport, 64),
        frame(id('play', 'clientbound', 'set_player_team'), team, 64),
        frame(id('play', 'clientbound', 'system_chat'), chat, 64),
        frame(id('play', 'clientbound', 'system_chat'), overlay, 64),
        frame(id('play', 'clientbound', 'set_title_text'), title, 64),
        frame(id('play', 'clientbound', 'set_health'), health, 64),
        frame(id('play', 'clientbound', 'player_combat_kill'), Buffer.alloc(4), 64),
        frame(id('play', 'clientbound', 'block_changed_ack'), varint(3), 64),
        frame(id('play', 'clientbound', 'keep_alive'), Buffer.alloc(8, 1), 64),
      ]),
    );
    expect(bot.errors).toEqual([]);
    expect(bot.loaded).toBe(true);
    expect(bot.pos).toEqual([8.5, -64, 8.5]);
    expect(bot.teams.get('msm.red')).toEqual({
      name: 'msm.red',
      displayName: 'Red',
      friendlyFire: false,
      colour: 'red',
      prefix: '[Red] ',
      suffix: '',
      players: ['msmtest'],
    });
    expect(bot.takeChat()).toEqual(['Welcome']);
    expect(bot.titles).toEqual(['Round over']);
    expect(bot.health).toBe(14);
    expect(bot.deathScreens).toBe(1);
    expect(bot.acked).toBe(3);
    expect(await bot.waitForAck(3, 10)).toBe(true);
    expect(await bot.waitForAck(4, 10)).toBe(false);

    bot.breakBlock(12, 66, 4, 4);
    bot.command('help');
    bot.respawn();

    const sentIds = sentNames(sent, thresholds).map((p) => Number(p.name));
    expect(sentIds.slice(2)).toEqual([
      id('login', 'serverbound', 'login_acknowledged'),
      id('configuration', 'serverbound', 'client_information'),
      id('configuration', 'serverbound', 'select_known_packs'),
      id('configuration', 'serverbound', 'keep_alive'),
      id('configuration', 'serverbound', 'finish_configuration'),
      id('play', 'serverbound', 'accept_teleportation'),
      id('play', 'serverbound', 'player_loaded'),
      id('play', 'serverbound', 'keep_alive'),
      id('play', 'serverbound', 'player_action'),
      id('play', 'serverbound', 'chat_command'),
      id('play', 'serverbound', 'client_command'),
    ]);
    // The known packs are echoed and the teleport confirmation carries 32 bytes after the id.
    const frames = sentNames(sent, thresholds);
    expect(frames[4]?.body.rest().equals(known)).toBe(true);
    const confirm = frames[7]?.body as Reader;
    expect(confirm.varint()).toBe(1);
    expect(confirm.rest().length).toBe(32);
    const action = frames[10]?.body as Reader;
    expect(action.varint()).toBe(0);
  });

  it('tracks entities and dialogs, mines, uses, hits and loads again after a respawn (B790)', () => {
    const bot = new Bot({ name: 'msmtest', port: 25565, ids, protocol: 4242, format });
    const sent: Buffer[] = [];
    const thresholds: number[] = [];
    bot.start((bytes) => {
      sent.push(bytes);
      thresholds.push(bot.threshold);
    });
    const teleport = (n: number) =>
      Buffer.concat([
        varint(n),
        f64(0.5),
        f64(101),
        f64(0.5),
        f64(0),
        f64(0),
        f64(0),
        f32(0),
        f32(0),
        Buffer.alloc(4),
      ]);
    bot.receive(
      Buffer.concat([
        frame(id('login', 'clientbound', 'login_finished'), Buffer.alloc(20), -1),
        frame(id('configuration', 'clientbound', 'finish_configuration'), Buffer.alloc(0), -1),
        frame(id('play', 'clientbound', 'player_position'), teleport(1), -1),
      ]),
    );
    expect(bot.phase).toBe('play');
    const uuid = Buffer.from('00112233445566778899aabbccddeeff', 'hex');
    bot.receive(
      Buffer.concat([
        frame(
          id('play', 'clientbound', 'add_entity'),
          Buffer.concat([varint(77), uuid, varint(5)]),
          -1,
        ),
        frame(id('play', 'clientbound', 'show_dialog'), varint(1), -1),
        frame(id('play', 'clientbound', 'clear_dialog'), Buffer.alloc(0), -1),
      ]),
    );
    expect(bot.errors).toEqual([]);
    expect(bot.entityId('00112233445566778899AABBCCDDEEFF')).toBe(77);
    expect(bot.dialogs).toBe(1);
    expect(bot.clearedDialogs).toBe(1);
    bot.receive(
      frame(
        id('play', 'clientbound', 'remove_entities'),
        Buffer.concat([varint(1), varint(77)]),
        -1,
      ),
    );
    expect(bot.entityId('00112233445566778899aabbccddeeff')).toBeUndefined();

    const from = sent.length;
    bot.standOnGround();
    const start = bot.startBreaking([1, 64, 2]);
    const stop = bot.stopBreaking([1, 64, 2]);
    expect(stop).toBe(start + 1);
    bot.useOn([3, 101, 0]);
    bot.select(8);
    bot.useItem();
    bot.attack(77);
    bot.interact(78);
    // After the respawn button, the next teleport is answered and loads the player again.
    bot.respawn();
    bot.receive(frame(id('play', 'clientbound', 'respawn'), Buffer.alloc(0), -1));
    bot.receive(frame(id('play', 'clientbound', 'player_position'), teleport(2), -1));
    bot.receive(frame(id('play', 'clientbound', 'player_position'), teleport(3), -1));
    const frames = sentNames(sent.slice(from), thresholds.slice(from));
    expect(frames.map((f) => Number(f.name))).toEqual([
      id('play', 'serverbound', 'move_player_status_only'),
      id('play', 'serverbound', 'player_action'),
      id('play', 'serverbound', 'player_action'),
      id('play', 'serverbound', 'use_item_on'),
      id('play', 'serverbound', 'set_carried_item'),
      id('play', 'serverbound', 'use_item'),
      id('play', 'serverbound', 'attack'),
      id('play', 'serverbound', 'interact'),
      id('play', 'serverbound', 'client_command'),
      id('play', 'serverbound', 'accept_teleportation'),
      id('play', 'serverbound', 'player_loaded'),
      id('play', 'serverbound', 'accept_teleportation'),
    ]);
    // Start destroying is action 0 and stop destroying 3 (2 is abort: the block never breaks).
    expect(frames[1]?.body.varint()).toBe(0);
    expect(frames[2]?.body.varint()).toBe(3);
    expect(frames[4]?.body.rest()).toEqual(Buffer.from([0, 8]));
    expect(frames[6]?.body.varint()).toBe(77);
  });

  it('says chat lines in time order and clicks its own inventory (B1106)', () => {
    const bot = new Bot({ name: 'msmtest', port: 25565, ids, protocol: 4242, format });
    const sent: Buffer[] = [];
    bot.start((bytes) => sent.push(bytes));
    bot.phase = 'play';
    // The inventory's state id comes from its contents (container 0).
    bot.receive(
      frame(
        id('play', 'clientbound', 'container_set_content'),
        Buffer.concat([varint(0), varint(9), varint(0), Buffer.from([0])]),
        -1,
      ),
    );
    expect(bot.inventoryStateId).toBe(9);
    const from = sent.length;
    bot.say('a sample line');
    bot.say('another sample line');
    bot.clickInventory(0);
    const frames = sentNames(
      sent.slice(from),
      sent.slice(from).map(() => -1),
    );
    expect(frames.map((f) => Number(f.name))).toEqual([
      id('play', 'serverbound', 'chat'),
      id('play', 'serverbound', 'chat'),
      id('play', 'serverbound', 'container_click'),
    ]);
    const first = frames[0]?.body as Reader;
    const second = frames[1]?.body as Reader;
    expect(first.str()).toBe('a sample line');
    expect(second.str()).toBe('another sample line');
    expect(second.i64()).toBeGreaterThan(first.i64());
    const click = frames[2]?.body as Reader;
    expect([click.varint(), click.varint()]).toEqual([0, 9]);
  });

  it('keeps a reason for a packet it cannot read, and goes on', () => {
    const bot = new Bot({ name: 'msmtest', port: 25565, ids, protocol: 1, format });
    bot.start(() => {});
    bot.phase = 'play';
    bot.receive(frame(id('play', 'clientbound', 'set_health'), Buffer.from([1]), -1));
    expect(bot.errors[0]).toMatch(/^play set_health: read past the end/);
    bot.receive(frame(id('play', 'clientbound', 'player_combat_kill'), Buffer.alloc(0), -1));
    expect(bot.deathScreens).toBe(1);
  });

  it('refuses to send a packet the report does not name', () => {
    const bot = new Bot({ name: 'msmtest', port: 25565, ids, protocol: 1, format });
    expect(() => bot.send('play', 'no_such_packet')).toThrow(
      /no serverbound play packet no_such_packet/,
    );
  });
});

describe('protocolOfStatus', () => {
  it("reads the protocol from a status answer's JSON", () => {
    expect(
      protocolOfStatus('{"version":{"name":"Paper","protocol":4242},"players":{"max":8}}'),
    ).toBe(4242);
    expect(() => protocolOfStatus('{"version":{}}')).toThrow(/version.protocol/);
  });
});
