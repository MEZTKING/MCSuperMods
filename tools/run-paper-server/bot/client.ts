/**
 * A headless stand-in player for a local offline-mode server (B780 P7): it logs in, finishes the
 * configuration phase, answers keep-alives, pings and teleports, and can break a block (in
 * creative), respawn, run a command and click a menu slot; it keeps the chat, titles, teams,
 * menus, dialogs and death screens it is sent. Ported from the B780 spike's `bot.mjs`. B790 adds
 * what the games' checks do as a player: survival mining (start, stop and the footing), the
 * hotbar slot, a right click in the air or on a block, a hit or a right click on an entity (the
 * entities it is sent are kept by UUID), closing a menu, the end of loading after a respawn, and
 * the dialogs cleared.
 *
 * The socket is wired in {@link Bot.connect}; {@link Bot.start} and {@link Bot.receive} take
 * any writer and any bytes, so tests drive a bot with a recorded packet stream and no network.
 */
import { connect as netConnect, type Socket } from 'node:net';
import {
  f32,
  frame,
  offlineUuid,
  type PacketFormat,
  plain,
  type Reader,
  splitFrames,
  str,
  type TeamInfo,
  takeFrame,
  u16,
  varint,
} from './packets.ts';
import type { PacketIds } from './report.ts';

type Phase = 'login' | 'configuration' | 'play';

export interface BotOptions {
  name: string;
  port: number;
  host?: string;
  ids: PacketIds;
  /** The protocol number the server speaks (from {@link statusProtocol}). */
  protocol: number;
  format: PacketFormat;
  log?: (line: string) => void;
}

export class Bot {
  readonly name: string;
  readonly port: number;
  readonly host: string;
  readonly ids: PacketIds;
  readonly protocol: number;
  readonly format: PacketFormat;
  readonly log: (line: string) => void;

  phase: Phase = 'login';
  threshold = -1;
  private buffer: Buffer = Buffer.alloc(0);
  private write: (bytes: Buffer) => void = () => {};
  private socket: Socket | undefined;
  private onReady: (() => void) | undefined;
  private onRefused: ((error: Error) => void) | undefined;

  chat: string[] = [];
  titles: string[] = [];
  events: string[] = [];
  teams = new Map<string, TeamInfo>();
  loaded = false;
  closed = false;
  deathScreens = 0;
  health = 20;
  dialogs = 0;
  /** How many times a dialog was cleared (`clear_dialog`). */
  clearedDialogs = 0;
  teleports = 0;
  /** The entities the bot was sent: network id by UUID (32 hex digits). */
  entities = new Map<string, number>();
  /** After a respawn: the next teleport ends the loading (`player_loaded`), as a client does. */
  private respawning = false;
  private sequence = 1;
  /** The highest block action sequence the server has acknowledged (`block_changed_ack`). */
  acked = 0;
  pos: number[] = [0, 0, 0];
  rot: number[] = [0, 0];
  screen: { container: number; type: number; title: string } | undefined;
  stateId = 0;
  /** The time of the last chat line sent, in milliseconds. */
  private chatTime = 0;
  /** The state id of the player's own inventory (container 0), for {@link Bot.clickInventory}. */
  inventoryStateId = 0;
  disconnect: string | undefined;
  /** How long the join took, in milliseconds (set by {@link Bot.connect}). */
  joinMs = 0;
  /** Packets the bot could not read: `<phase> <name>: <message>`. */
  errors: string[] = [];

  constructor(options: BotOptions) {
    this.name = options.name;
    this.port = options.port;
    this.host = options.host ?? '127.0.0.1';
    this.ids = options.ids;
    this.protocol = options.protocol;
    this.format = options.format;
    this.log = options.log ?? (() => {});
  }

  /** Resolves once in play with the first teleport confirmed; rejects if refused or closed. */
  connect(timeoutMs = 30_000): Promise<void> {
    const started = Date.now();
    return new Promise<void>((resolveReady, reject) => {
      const timer = setTimeout(() => {
        this.close();
        reject(new Error(`${this.name} did not get into play within ${timeoutMs} ms`));
      }, timeoutMs);
      this.onReady = () => {
        clearTimeout(timer);
        this.joinMs = Date.now() - started;
        resolveReady();
      };
      this.onRefused = (error) => {
        clearTimeout(timer);
        reject(error);
      };
      const socket = netConnect(this.port, this.host, () => this.start((b) => socket.write(b)));
      this.socket = socket;
      socket.on('data', (d) => this.receive(d));
      socket.on('close', () => {
        this.closed = true;
        this.onRefused?.(new Error(`${this.name} closed: ${this.disconnect ?? 'no reason'}`));
      });
      socket.on('error', (e) => this.onRefused?.(e));
    });
  }

  /** Sends the handshake (intent login) and the login hello through `write`. */
  start(write: (bytes: Buffer) => void): void {
    this.write = write;
    this.sendRaw(
      0,
      Buffer.concat([varint(this.protocol), str(this.host), u16(this.port), varint(2)]),
    );
    this.send('login', 'hello', Buffer.concat([str(this.name), offlineUuid(this.name)]));
  }

  close(): void {
    this.socket?.destroy();
    this.closed = true;
  }

  private sendRaw(id: number, body: Buffer): void {
    this.write(frame(id, body, this.threshold));
  }

  send(phase: Phase, name: string, body: Buffer = Buffer.alloc(0)): void {
    const id = this.ids[phase]?.serverbound?.[name];
    if (id === undefined) throw new Error(`no serverbound ${phase} packet ${name} in the report`);
    this.sendRaw(id, body);
  }

  /** Feeds bytes from the server. */
  receive(data: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, data]);
    for (;;) {
      const taken = takeFrame(this.buffer, this.threshold);
      if (taken === undefined) return;
      this.buffer = taken.rest;
      const name = this.packetName(taken.id);
      try {
        this.handle(name, taken.body);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const message = `${reason} (body ${taken.body.b.subarray(0, 96).toString('hex')})`;
        this.errors.push(`${this.phase} ${name}: ${message}`);
        this.log(`${this.name}: reading ${this.phase} ${name} failed: ${message}`);
      }
    }
  }

  private packetName(id: number): string {
    const table = this.ids[this.phase]?.clientbound ?? {};
    for (const [name, value] of Object.entries(table)) if (value === id) return name;
    return `?${id}`;
  }

  private ready(): void {
    const ready = this.onReady;
    this.onReady = undefined;
    this.onRefused = undefined;
    ready?.();
  }

  private handle(name: string, r: Reader): void {
    if (this.phase === 'login') {
      if (name === 'login_compression') this.threshold = r.varint();
      else if (name === 'login_disconnect') {
        this.disconnect = r.str();
        this.log(`${this.name}: login refused: ${this.disconnect}`);
      } else if (name === 'login_finished') {
        this.send('login', 'login_acknowledged');
        this.phase = 'configuration';
        this.send('configuration', 'client_information', this.format.clientInformation());
      }
      return;
    }
    if (this.phase === 'configuration') {
      switch (name) {
        case 'select_known_packs':
          this.send('configuration', 'select_known_packs', r.rest());
          break;
        case 'keep_alive':
          this.send('configuration', 'keep_alive', r.rest());
          break;
        case 'ping':
          this.send('configuration', 'pong', r.rest());
          break;
        case 'code_of_conduct':
          this.send('configuration', 'accept_code_of_conduct');
          break;
        case 'show_dialog':
          this.dialogs++;
          break;
        case 'disconnect':
          this.disconnect = plain(r.nbt());
          this.log(`${this.name}: disconnected in configuration: ${this.disconnect}`);
          break;
        case 'finish_configuration':
          this.send('configuration', 'finish_configuration');
          this.phase = 'play';
          break;
        default:
      }
      return;
    }
    switch (name) {
      case 'keep_alive':
        this.send('play', 'keep_alive', r.rest());
        break;
      case 'ping':
        this.send('play', 'pong', r.rest());
        break;
      case 'player_position': {
        const { id, pos, rot } = this.format.readPlayerPosition(r);
        this.pos = pos;
        this.rot = rot;
        this.teleports++;
        this.send('play', 'accept_teleportation', this.format.acceptTeleportation(id, pos, rot));
        if (!this.loaded) {
          this.loaded = true;
          this.send('play', 'player_loaded');
          this.ready();
        } else if (this.respawning) {
          this.respawning = false;
          this.send('play', 'player_loaded');
        }
        break;
      }
      case 'chunk_batch_finished':
        this.send('play', 'chunk_batch_received', f32(20));
        break;
      case 'system_chat': {
        const text = plain(r.nbt());
        if (!r.bool()) this.chat.push(text);
        break;
      }
      case 'set_title_text':
        this.titles.push(plain(r.nbt()));
        break;
      case 'set_player_team': {
        const packet = this.format.readTeam(r);
        const known = this.teams.get(packet.name);
        if (packet.method === 1) this.teams.delete(packet.name);
        else if (packet.team !== undefined) {
          this.teams.set(packet.name, {
            name: packet.name,
            ...packet.team,
            players: packet.method === 0 ? packet.players : (known?.players ?? []),
          });
        } else if (known !== undefined) {
          if (packet.method === 3) known.players.push(...packet.players);
          if (packet.method === 4) {
            known.players = known.players.filter((p) => !packet.players.includes(p));
          }
        }
        break;
      }
      case 'player_combat_kill':
        this.deathScreens++;
        this.events.push('death_screen');
        break;
      case 'block_changed_ack':
        this.acked = Math.max(this.acked, r.varint());
        break;
      case 'set_health':
        this.health = r.f32();
        break;
      case 'open_screen': {
        const container = r.varint();
        const type = r.varint();
        this.screen = { container, type, title: plain(r.nbt()) };
        this.events.push(`open_screen ${this.screen.title}`);
        break;
      }
      case 'container_set_content': {
        const container = r.varint();
        const stateId = r.varint();
        if (this.screen !== undefined && container === this.screen.container) {
          this.stateId = stateId;
        }
        if (container === 0) this.inventoryStateId = stateId;
        break;
      }
      case 'container_close':
        this.events.push('container_close');
        this.screen = undefined;
        break;
      case 'show_dialog':
        this.dialogs++;
        this.events.push('show_dialog');
        break;
      case 'clear_dialog':
        this.clearedDialogs++;
        this.events.push('clear_dialog');
        break;
      case 'add_entity': {
        const { id, uuid } = this.format.readAddEntity(r);
        this.entities.set(uuid, id);
        break;
      }
      case 'remove_entities': {
        const n = r.varint();
        const gone = new Set<number>();
        for (let i = 0; i < n; i++) gone.add(r.varint());
        for (const [uuid, id] of this.entities) if (gone.has(id)) this.entities.delete(uuid);
        break;
      }
      case 'respawn':
        this.events.push('respawn');
        this.respawning = true;
        break;
      case 'start_configuration':
        this.send('play', 'configuration_acknowledged');
        this.phase = 'configuration';
        break;
      case 'disconnect':
        this.disconnect = plain(r.nbt());
        this.log(`${this.name}: kicked: ${this.disconnect}`);
        break;
      default:
    }
  }

  /** A creative break: one START_DESTROY_BLOCK action. */
  breakBlock(x: number, y: number, z: number, sequence: number): void {
    this.send('play', 'player_action', this.format.playerAction('start', [x, y, z], sequence));
  }

  /** The next block action sequence number (one per break, use and click on a block). */
  nextSequence(): number {
    return this.sequence++;
  }

  /** Starts breaking the block at `pos` from above, as a click does; returns the sequence. */
  startBreaking(pos: readonly number[]): number {
    const sequence = this.nextSequence();
    this.send('play', 'player_action', this.format.playerAction('start', pos, sequence));
    return sequence;
  }

  /**
   * Stops breaking the block at `pos`, as letting go of the button does: the server breaks it
   * when the ticks since {@link Bot.startBreaking} are enough (survival mining).
   */
  stopBreaking(pos: readonly number[]): number {
    const sequence = this.nextSequence();
    this.send('play', 'player_action', this.format.playerAction('stop', pos, sequence));
    return sequence;
  }

  /** Says it stands on the ground (off the ground a player breaks blocks at a fifth of the speed). */
  standOnGround(): void {
    this.send('play', 'move_player_status_only', this.format.statusOnly(true));
  }

  /** Chooses the hotbar slot `slot` (0 to 8). */
  select(slot: number): void {
    this.send('play', 'set_carried_item', this.format.setCarriedItem(slot));
  }

  /** Uses the held item in the air (a right click); returns the sequence. */
  useItem(): number {
    const sequence = this.nextSequence();
    this.send('play', 'use_item', this.format.useItem(sequence, this.rot));
    return sequence;
  }

  /** Uses the block at `pos` from above (a right click on it: opens a chest); returns the sequence. */
  useOn(pos: readonly number[]): number {
    const sequence = this.nextSequence();
    this.send('play', 'use_item_on', this.format.useItemOn(pos, sequence));
    return sequence;
  }

  /** The network id of the entity with `uuid` (32 hex digits) the bot was sent, if any. */
  entityId(uuid: string): number | undefined {
    return this.entities.get(uuid.toLowerCase());
  }

  /** Hits the entity with network id `entity` (a left click). */
  attack(entity: number): void {
    this.send('play', 'attack', this.format.attack(entity));
  }

  /** Uses the entity with network id `entity` with the main hand (a right click). */
  interact(entity: number): void {
    this.send('play', 'interact', this.format.interact(entity));
  }

  /** Closes the open menu, as Esc does. */
  closeScreen(): void {
    if (this.screen === undefined) return;
    this.send('play', 'container_close', varint(this.screen.container));
    this.screen = undefined;
  }

  /** Waits until the server has handled block action `sequence`; false after `ms`. */
  async waitForAck(sequence: number, ms = 5000): Promise<boolean> {
    const end = Date.now() + ms;
    while (this.acked < sequence) {
      if (this.closed || Date.now() >= end) return false;
      await new Promise<void>((wake) => setTimeout(wake, 10));
    }
    return true;
  }

  /** The respawn button; the teleport that follows ends the loading (`player_loaded`). */
  respawn(): void {
    this.respawning = true;
    this.send('play', 'client_command', varint(0));
  }

  command(text: string): void {
    this.send('play', 'chat_command', str(text));
  }

  /** A left click on a menu slot with nothing carried. */
  click(slot: number): void {
    if (this.screen === undefined) throw new Error(`${this.name} has no menu open`);
    this.send(
      'play',
      'container_click',
      this.format.containerClick(this.screen.container, this.stateId, slot),
    );
  }

  /**
   * A left click on a slot of the player's own inventory (container 0, with nothing carried):
   * slot 0 is the crafting result, 1 to 4 the crafting grid (B1106).
   */
  clickInventory(slot: number): void {
    this.send(
      'play',
      'container_click',
      this.format.containerClick(0, this.inventoryStateId, slot),
    );
  }

  /** Says a chat line, unsigned (an offline-mode server takes it without a chat session). */
  say(text: string): void {
    // A later line must not carry an earlier time than the last one (out-of-order chat).
    this.chatTime = Math.max(Date.now(), this.chatTime + 1);
    this.send('play', 'chat', this.format.chat(text, BigInt(this.chatTime), 0n));
  }

  takeChat(): string[] {
    const lines = this.chat;
    this.chat = [];
    return lines;
  }
}

/** Reads the protocol number out of a status answer's JSON. */
export function protocolOfStatus(json: string): number {
  const status = JSON.parse(json) as { version?: { protocol?: unknown; name?: unknown } };
  const protocol = status.version?.protocol;
  if (typeof protocol !== 'number') throw new Error('the status answer has no version.protocol');
  return protocol;
}

/**
 * Asks the server for its status (handshake with intent 1, then the status request, id 0 in
 * both directions before any report is read) and returns the protocol number it speaks, so no
 * protocol number is written in the tool.
 */
export function statusProtocol(
  port: number,
  host = '127.0.0.1',
  timeoutMs = 10_000,
): Promise<number> {
  return new Promise<number>((resolveProtocol, reject) => {
    let buffer: Buffer = Buffer.alloc(0);
    const socket = netConnect(port, host, () => {
      socket.write(frame(0, Buffer.concat([varint(0), str(host), u16(port), varint(1)]), -1));
      socket.write(frame(0, Buffer.alloc(0), -1));
    });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error('no status answer'));
    }, timeoutMs);
    socket.on('data', (d) => {
      buffer = Buffer.concat([buffer, d]);
      const { packets } = splitFrames(buffer, -1);
      const first = packets[0];
      if (first === undefined) return;
      clearTimeout(timer);
      socket.destroy();
      try {
        resolveProtocol(protocolOfStatus(first.body.str()));
      } catch (error) {
        reject(error);
      }
    });
    socket.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}
