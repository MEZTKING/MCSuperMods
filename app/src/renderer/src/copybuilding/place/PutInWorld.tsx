/**
 * **Put it in my world…** (ADR 0145 D11, as amended by A1, A3, A6 and A8; B1129): the world,
 * dimension, spot and turn; a preview of the land around the spot with the building see-through
 * in it and the map with the chunks that would refuse a straight write; **Show what it replaces**;
 * and the way the world's state allows, each said in one sentence: **In the game** (Play's
 * `run_function`, or the line to type) or **Straight into the save** with its backup and **Take
 * it back out**. Every refusal is main's sentence, naming the place.
 *
 * Live view (D13): the building's mesh is read once and turned in the window, so **Turn** redraws
 * it at once; the land, the map and the check are read again when the spot, the turn, the world
 * or the dimension has rested for {@link SPOT_REST_MS}. The view frames the building and puts the
 * spot at its centre, so moving the spot moves the land under the building.
 *
 * @packageDocumentation
 */

import { Dialog } from 'radix-ui';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  COPY_BUILDING_HEIGHTS_MAX_RADIUS,
  type CopyBuildingMeshPiece,
  type CopyBuildingPlaceAnswer,
  type CopyBuildingPlatform,
  type CopyBuildingReadHeightsAnswer,
  type CopyBuildingSubject,
  type CopyBuildingVec3,
  type CopyBuildingWorld,
  type CopyBuildingWorldDetail,
} from '../../../../shared/copy-building';
import { Button, primaryButtonClass } from '../../components/ui/Button';
import { DialogContent, DialogRoot } from '../../components/ui/DialogContent';
import { CopyClient, newSessionId, sentencesOf } from '../client';
import type { ViewLayer } from '../view/BuildingView';
import { MeshSet } from '../view/mesh-set';
import { field, Sentences, useWork } from '../work';
import { PlaceMap } from './PlaceMap';
import {
  buildFunctionId,
  buildingLine,
  chooseWays,
  chunkMarks,
  gameLine,
  groundBox,
  heightRange,
  heightsArea,
  isPlayWorld,
  NO_CLEARING,
  type PlaySeen,
  partsOf,
  placedBox,
  replacesWords,
  SPOT_REST_MS,
  TURN_WORDS,
  type Turns,
  turnedSize,
  turnPiece,
} from './place-model';
import { type PlayBridge, runInGame } from './play-bridge';

const BuildingView = lazy(() => import('../view/BuildingView'));

/** The building to put in a world. */
export interface PlaceBuilding {
  /** The building element's id; `null` for a copy not in the project yet (no function). */
  id: string | null;
  name: string;
  size: CopyBuildingVec3;
  /** The block that lands on the spot. */
  origin: CopyBuildingVec3;
  /** A project building's pieces (by key) or a session copy. */
  what: CopyBuildingSubject;
  /** Each piece's template entries, for how long the game takes (A3). */
  entries: readonly number[];
  /** A piece's contents by key, for main when it lacks them. */
  pieceData?(key: string): Uint8Array | undefined;
}

export interface PutInWorldProps {
  platform: CopyBuildingPlatform;
  /** Play's service; `null` when this window has none. */
  play: PlayBridge | null;
  targetId: string;
  /** `TargetFacts.placeTemplate.entriesPerPart`; 0 counts a part a piece. */
  entriesPerPart: number;
  building: PlaceBuilding;
  /** The project's data pack for **In the game**, or why it cannot be made. */
  pack(): Promise<{ fileName: string; data: Uint8Array } | { refused: string }>;
  onClose(): void;
}

type Heights = Extract<CopyBuildingReadHeightsAnswer, { ok: true }>;

/** Main's refusal when it no longer holds a piece's contents (B1123's place job). */
const SEND_AGAIN = 'The building has to be sent again.';

const TOO_OLD =
  'This world is older than 1.18, so MCSuperMods cannot read or write it: use In the game.';
const MUTED = 'm-0 text-muted text-xs';
const COLUMN = 'flex flex-col gap-1';
const backedUp = (file: string) => ` The world was backed up first as ${file}.`;

const DIMENSION_WORDS: Readonly<Record<string, string>> = {
  'minecraft:overworld': 'The Overworld',
  'minecraft:the_nether': 'The Nether',
  'minecraft:the_end': 'The End',
};

const n = (value: number) => value.toLocaleString('en-GB');
const floor3 = (v: readonly number[]): CopyBuildingVec3 => [
  Math.floor(v[0] as number),
  Math.floor(v[1] as number),
  Math.floor(v[2] as number),
];
const minus = (a: CopyBuildingVec3, b: CopyBuildingVec3): CopyBuildingVec3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];

/** The subject with every piece's contents (main lost them). */
function withData(
  what: CopyBuildingSubject,
  data: PlaceBuilding['pieceData'],
): CopyBuildingSubject {
  if (what.type !== 'pieces' || data === undefined) return what;
  return {
    ...what,
    pieces: what.pieces.map((piece) => {
      const bytes = data(piece.key);
      return bytes === undefined ? piece : { ...piece, data: bytes };
    }),
  };
}

/** What the last action left to show. */
interface Outcome {
  text: string;
  line?: string;
  placed?: string;
}

export default function PutInWorld(props: PutInWorldProps) {
  const { platform, building, targetId } = props;
  const client = useMemo(
    () => new CopyClient(platform, targetId, undefined, newSessionId('place')),
    [platform, targetId],
  );
  useEffect(() => () => void client.cancel(true).catch(() => {}), [client]);

  const [worlds, setWorlds] = useState<CopyBuildingWorld[]>([]);
  const [worldId, setWorldId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CopyBuildingWorldDetail | null>(null);
  const [dimension, setDimension] = useState('minecraft:overworld');
  const [spot, setSpot] = useState<CopyBuildingVec3 | null>(null);
  const [turns, setTurns] = useState<Turns>(0);
  const [play, setPlay] = useState<PlaySeen | null>(null);
  const [heights, setHeights] = useState<Heights | null>(null);
  const [check, setCheck] = useState<CopyBuildingPlaceAnswer | null>(null);
  const [raw, setRaw] = useState<CopyBuildingMeshPiece[]>([]);
  const [coloured, setColoured] = useState(true);
  const [groundAt, setGroundAt] = useState<CopyBuildingVec3 | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [showReplaces, setShowReplaces] = useState(false);
  const [chosen, choose] = useState<'game' | 'save' | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const work = useWork();
  const ground = useRef(new MeshSet()).current;
  const turned = useRef(new MeshSet()).current;
  const round = useRef(0);
  const [, redraw] = useState(0);

  const world = worlds.find((entry) => entry.id === worldId) ?? null;
  const here = spot ?? [0, 64, 0];
  const box = placedBox(here, building.origin, building.size, turns);
  const parts = partsOf(building.entries, props.entriesPerPart);
  const playHere = isPlayWorld(world, play);
  const fn = building.id === null ? null : buildFunctionId(building.id, turns);

  // The worlds, and Play's state.
  useEffect(() => {
    platform
      .listWorldBox({ targetId })
      .then((answer) => {
        setWorlds(answer.worlds);
        setWorldId((current) => current ?? answer.worlds[0]?.id ?? null);
      })
      .catch((error: unknown) => setNotes(sentencesOf(error)));
    if (props.play === null) return;
    props.play.status(targetId).then(setPlay, () => {});
    return props.play.onStatus((status) => {
      if (status.targetId === targetId) setPlay(status);
    });
  }, [platform, targetId, props.play]);

  // A world in detail: its dimensions, whether it is open, where the player last stood.
  const loadDetail = (id: string, keepSpot: boolean) =>
    platform
      .listWorldBox({ targetId, world: id })
      .then((answer) => {
        const found = answer.detail ?? null;
        setDetail(found);
        if (found === null || keepSpot) return;
        const start = found.player ?? found.spawn;
        if (start !== null) {
          setDimension(start.dimension);
          setSpot(floor3(start.pos));
        } else setDimension(found.dimensions[0] ?? 'minecraft:overworld');
      })
      .catch((error: unknown) => setNotes(sentencesOf(error)));
  useEffect(() => {
    setDetail(null);
    setOutcome(null);
    if (worldId !== null) void loadDetail(worldId, false);
  }, [worldId]);

  // The building's mesh, once: turning it is the window's work.
  useEffect(() => {
    const pieces: CopyBuildingMeshPiece[] = [];
    client
      .meshAll(
        building.what,
        (part) => {
          pieces.push(...part.pieces);
          setColoured(part.coloured);
          setRaw([...pieces]);
        },
        building.pieceData === undefined ? {} : { pieceData: building.pieceData },
      )
      .catch((error: unknown) => setNotes(sentencesOf(error)));
  }, [client, building.what]);

  useEffect(() => {
    turned.round();
    for (const piece of raw) turned.put(turnPiece(piece, building.size, turns));
    turned.size = turnedSize(building.size, turns);
    if (raw.length === 0) turned.clear();
    redraw((v) => v + 1);
  }, [raw, turns]);

  // The land, the map and the check, when the spot has rested.
  const restKey = `${worldId}|${dimension}|${here.join()}|${turns}|${detail?.open}`;
  useEffect(() => {
    // A check of another spot or world never offers the save here.
    setCheck(null);
    if (world === null || detail === null || spot === null) return;
    const mine = ++round.current;
    const current = () => mine === round.current;
    const timer = setTimeout(() => {
      void preview(current).catch((error: unknown) => {
        if (current()) setNotes(sentencesOf(error));
      });
    }, SPOT_REST_MS);
    return () => clearTimeout(timer);
  }, [restKey]);

  const placeRequest = (checkOnly: boolean, what = building.what) =>
    platform.placeInSave({
      session: client.session,
      targetId,
      world: worldId as string,
      dimension,
      spot: here,
      what,
      origin: building.origin,
      turns,
      ...(building.id === null ? {} : { building: building.id }),
      ...(checkOnly ? { check: true } : {}),
    });
  /** `placeInSave`, once more with every piece's contents when main lost them. */
  const place = async (checkOnly: boolean): Promise<CopyBuildingPlaceAnswer> => {
    const answer = await placeRequest(checkOnly);
    if (answer.ok || answer.reason !== 'failed' || answer.message !== SEND_AGAIN) return answer;
    return placeRequest(checkOnly, withData(building.what, building.pieceData));
  };

  const preview = async (current: () => boolean) => {
    setNotes([]);
    if (world === null || !world.readable) {
      setHeights(null);
      setCheck({ ok: false, reason: 'other_data_version', message: TOO_OLD });
      ground.clear();
      setGroundAt(null);
      return;
    }
    setReading('Reading the land…');
    const { centre, radius } = heightsArea(box, COPY_BUILDING_HEIGHTS_MAX_RADIUS);
    const map = await platform.readHeights({
      session: client.session,
      targetId,
      world: world.id,
      dimension,
      centre,
      radius,
    });
    if (!current()) return;
    setHeights(map.ok ? map : null);
    if (!map.ok) setNotes(map.problems.map((problem) => problem.message));
    const checked = await place(true);
    if (!current()) return;
    setCheck(checked);
    const range = map.ok ? heightRange(map.heights) : null;
    for (const [margin, depth] of [
      [undefined, undefined],
      [4, 4],
    ] as const) {
      const area = groundBox(box, range, margin, depth);
      const land = await platform.readWorldBox({
        session: client.session,
        targetId,
        world: world.id,
        dimension,
        from: area.from,
        to: area.to,
        as: 'ground',
      });
      if (!current()) return;
      if (!land.ok || !('ground' in land)) continue;
      ground.round();
      await client.meshAll(
        { type: 'ground', ground: land.ground.id },
        (part) => {
          for (const piece of part.pieces) ground.put(piece);
          ground.size = part.size;
        },
        { current },
      );
      if (!current()) return;
      if (ground.pieces.size === 0) ground.clear();
      setGroundAt(land.report.origin);
      setReading(null);
      redraw((v) => v + 1);
      return;
    }
    ground.clear();
    setGroundAt(null);
    setReading('Only the building is drawn: the land here is too large.');
  };

  const ways = chooseWays({
    open: detail?.open ?? null,
    check,
    inProject: building.id !== null,
    playHere,
    canRun: props.play?.runFunction !== undefined,
  });
  const way = chosen !== null && ways[chosen] !== null ? chosen : ways.chosen;
  const marks = chunkMarks(box, heights, check);

  const layers: ViewLayer[] = [{ set: turned, at: minus(box.at, here), alpha: 0.55 }];
  if (groundAt !== null && ground.pieces.size > 0)
    layers.push({ set: ground, at: minus(groundAt, here) });

  const putIn = () =>
    work.run('Putting it in…', async (line) => {
      setOutcome(null);
      if (world === null) return;
      if (way === 'save') {
        line('Backing up, then writing…');
        const answer = await place(false);
        if (!answer.ok) throw new Error(answer.message);
        if (answer.checked) return;
        setOutcome({
          text: `Put in: ${n(answer.blocks)} blocks written.${backedUp(answer.backup.fileName)}`,
          placed: answer.placed,
        });
        void loadDetail(world.id, true);
        round.current += 1;
        void preview(() => true).catch(() => {});
        return;
      }
      if (fn === null || ways.game === null) return;
      const typed = gameLine(fn, dimension, here);
      if (ways.game.via === 'play' && props.play !== null) {
        line('Asking the game…');
        const run = await runInGame(props.play, {
          targetId,
          function: fn,
          dimension,
          position: here,
        });
        if (run.type === 'started') setOutcome({ text: buildingLine(parts, here) });
        else if (run.type === 'refused') throw new Error(run.message);
        else
          setOutcome({
            text: 'The game did not answer (its MCSuperMods may be older). Type this line instead:',
            line: typed,
          });
        return;
      }
      if (ways.game.via === 'line') {
        setOutcome({ text: 'Type this line in the game:', line: typed });
        return;
      }
      line('Making the data pack…');
      const pack = await props.pack();
      if ('refused' in pack) throw new Error(pack.refused);
      line('Putting the data pack into the world…');
      const answer = await platform.installForGame({
        targetId,
        world: world.id,
        pack,
        run: { function: fn, dimension, spot: here },
      });
      if (!answer.ok) throw new Error(answer.message);
      setOutcome({
        text: `Your mod’s data pack is in the world.${answer.backup === null ? '' : backedUp(answer.backup.fileName)} Type this line in the game:`,
        line: answer.line ?? typed,
      });
    });

  const takeOut = (placed: string) =>
    work.run('Backing up, then taking it out…', async () => {
      if (world === null) return;
      const answer = await platform.takeBackOut({
        session: client.session,
        targetId,
        world: world.id,
        placed,
      });
      if (!answer.ok) throw new Error(answer.message);
      setOutcome({
        text: `Taken back out: ${n(answer.blocks)} blocks put back.${backedUp(answer.backup.fileName)}`,
      });
      void loadDetail(world.id, true);
      round.current += 1;
      void preview(() => true).catch(() => {});
    });

  const chooseFolder = () =>
    platform
      .listWorldBox({ targetId, chooseFolder: true })
      .then((answer) => {
        setWorlds(answer.worlds);
        if (answer.refused !== undefined) setNotes([answer.refused]);
        else if (answer.chosen) setWorldId(answer.chosen);
      })
      .catch((error: unknown) => setNotes(sentencesOf(error)));

  const standing = playHere && play?.player ? play.player : null;
  const setAxis = (axis: number, value: number) => {
    const next = [...here] as CopyBuildingVec3;
    next[axis] = Number.isFinite(value) ? Math.round(value) : 0;
    setSpot(next);
  };

  return (
    <DialogRoot open onOpenChange={(open) => !open && props.onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <DialogContent
          aria-describedby={undefined}
          data-testid="put-in-world"
          size="large"
          className="fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="m-0 font-semibold text-base">
            Put it in my world: {building.name}
          </Dialog.Title>
          <div className="flex min-h-0 flex-col gap-3 md:flex-row">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Suspense fallback={<div className="h-80 rounded border border-border" />}>
                <BuildingView
                  className="h-80"
                  label={`${building.name} see-through over the land at the spot`}
                  layers={layers}
                  boxes={[{ from: [0, 0, 0], to: [1, 1, 1] }]}
                  coloured={coloured}
                />
              </Suspense>
              {heights !== null && (
                <PlaceMap heights={heights} box={box} spot={here} marks={marks} onPick={setSpot} />
              )}
              {reading !== null && (
                <p className={MUTED} role="status">
                  {reading}
                </p>
              )}
              <p className={MUTED}>{NO_CLEARING}</p>
              <Sentences lines={notes} />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-3 text-sm">
              <label className={COLUMN}>
                World
                <select
                  className={field}
                  value={worldId ?? ''}
                  onChange={(event) => setWorldId(event.target.value)}
                >
                  {worlds.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                      {entry.gameFolder === null ? '' : ` (${entry.gameFolder.name})`}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <Button onClick={() => void chooseFolder()}>Choose a world folder…</Button>
              </div>
              <label className={COLUMN}>
                Dimension
                <select
                  className={field}
                  value={dimension}
                  onChange={(event) => setDimension(event.target.value)}
                >
                  {(detail?.dimensions ?? [dimension]).map((id) => (
                    <option key={id} value={id}>
                      {DIMENSION_WORDS[id] ?? id}
                    </option>
                  ))}
                </select>
              </label>
              <section className={COLUMN}>
                <p className={MUTED}>
                  The spot: where the marked block lands. Click the map to move it.
                </p>
                <span className="flex flex-wrap items-center gap-1">
                  {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                    <label key={axis} className="flex items-center gap-1">
                      {axis}
                      <input
                        type="number"
                        className={`${field} w-20`}
                        value={here[i]}
                        onChange={(event) => setAxis(i, event.target.valueAsNumber)}
                        data-testid={`place-spot-${axis.toLowerCase()}`}
                      />
                    </label>
                  ))}
                </span>
                <span className="flex flex-wrap gap-1">
                  {detail?.player && (
                    <Button
                      onClick={() => {
                        setDimension(detail.player?.dimension ?? dimension);
                        setSpot(floor3(detail.player?.pos ?? here));
                      }}
                    >
                      Where I stood when the game last saved
                    </Button>
                  )}
                  {standing !== null && (
                    <Button
                      onClick={() => {
                        setDimension(standing.dimension);
                        setSpot(floor3([standing.x, standing.y, standing.z]));
                      }}
                      data-testid="place-standing"
                    >
                      Where I am standing now
                    </Button>
                  )}
                </span>
              </section>
              <span className="flex items-center gap-2">
                <Button
                  onClick={() => setTurns(((turns + 1) % 4) as Turns)}
                  data-testid="place-turn"
                >
                  Turn
                </Button>
                <span className="text-muted">({TURN_WORDS[turns]})</span>
              </span>
              <section className={COLUMN}>
                <p className="m-0">
                  {box.size.join(' × ')} blocks, from {box.at.join(' ')}.
                </p>
                {check?.ok && check.checked ? (
                  <>
                    <Button
                      onClick={() => setShowReplaces(!showReplaces)}
                      aria-expanded={showReplaces}
                      data-testid="place-show-replaces"
                    >
                      Show what it replaces
                    </Button>
                    {replacesWords(check).map((text) => (
                      <p key={text} className="m-0" data-testid="place-replaces">
                        {text}
                      </p>
                    ))}
                    {showReplaces && (
                      <ul className="m-0 pl-5">
                        {check.replaces.byBlock.map((entry) => (
                          <li key={entry.block}>
                            {entry.block.replace(/^minecraft:/, '').replaceAll('_', ' ')} (
                            {n(entry.count)})
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  detail?.open !== 'closed' &&
                  world?.readable && (
                    <p className={MUTED}>Close Minecraft to see what it replaces.</p>
                  )
                )}
              </section>
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-1 font-semibold text-sm">How it goes in</legend>
                {(
                  [
                    ['game', 'In the game', ways.game?.sentence ?? ways.gameRefused],
                    [
                      'save',
                      'Straight into the save',
                      ways.save?.sentence ?? ways.saveRefused ?? 'Checking the world…',
                    ],
                  ] as const
                ).map(([id, title, sentence]) => (
                  <label key={id} className="flex items-start gap-2">
                    <input
                      type="radio"
                      name="place-way"
                      checked={way === id}
                      disabled={ways[id] === null}
                      onChange={() => choose(id)}
                      data-testid={`place-way-${id}`}
                    />
                    <span>
                      <strong>{title}</strong>
                      <br />
                      <span className="text-muted" data-testid={`place-${id}-sentence`}>
                        {sentence}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={primaryButtonClass}
                  disabled={work.busy !== null || way === null || world === null || spot === null}
                  onClick={() => void putIn()}
                  data-testid="place-put-in"
                >
                  Put it in
                </button>
                <Button onClick={props.onClose}>Close</Button>
                {work.busy !== null && (
                  <span role="status" className="text-muted">
                    {work.busy}
                  </span>
                )}
              </div>
              <Sentences lines={work.problems} />
              {outcome !== null && (
                <div className={COLUMN} role="status" data-testid="place-outcome">
                  <p className="m-0">{outcome.text}</p>
                  {outcome.line !== undefined && (
                    <span className="flex flex-wrap items-center gap-1">
                      <code className="break-all rounded bg-surface px-1" data-testid="place-line">
                        /{outcome.line}
                      </code>
                      <Button
                        onClick={() => void navigator.clipboard?.writeText(`/${outcome.line}`)}
                      >
                        Copy
                      </Button>
                    </span>
                  )}
                  {outcome.placed !== undefined && (
                    <div>
                      <Button
                        onClick={() => void takeOut(outcome.placed as string)}
                        data-testid="place-take-out"
                      >
                        Take it back out
                      </Button>
                    </div>
                  )}
                </div>
              )}
              {(detail?.placed.length ?? 0) > 0 && outcome?.placed === undefined && (
                <section className={COLUMN}>
                  <p className={MUTED}>Put straight into this save before:</p>
                  {detail?.placed.slice(0, 5).map((entry) => (
                    <span key={entry.name} className="flex flex-wrap items-center gap-2">
                      {entry.building} at {entry.at.join(' ')}
                      <Button
                        onClick={() => void takeOut(entry.name)}
                        disabled={work.busy !== null}
                      >
                        Take it back out
                      </Button>
                    </span>
                  ))}
                </section>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
