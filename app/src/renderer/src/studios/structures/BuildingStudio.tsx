/**
 * The Building Studio (ADR 0145 D2, D7, D12, D13, A2, A8; B1128) for `msm:building`, its own lazy
 * chunk: the whole building in block colours (`building/building-mesh.ts`, shared with the live
 * view), following every edit of a piece within one piece's re-mesh; a click on the view chooses a
 * piece; the pieces listed with **Open** (the piece's Structure Studio and its textured preview);
 * where it came from with **Make it again**; **Blocks that change** with **Use instead…** (one undo
 * step over the pieces and the building); **Export this building…**; **Put it in my world…**
 * (B1129's chunk); **Walk in it** (Try it on the part around its origin).
 *
 * @packageDocumentation
 */

import type { BuildingData } from '@msm/buildings';
import type { Element, ResourceLocation } from '@msm/plugin-api';
import { type ComponentType, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { CopyBuildingPlatform, CopyBuildingVec3 } from '../../../../shared/copy-building';
import { Button } from '../../components/ui/Button';
import type { CopyBuildingStart } from '../../copybuilding/CopyBuildingDialog';
import { CopyClient, sentencesOf } from '../../copybuilding/client';
import { blockWords, WHY_WORDS } from '../../copybuilding/dialog-model';
import { field } from '../../copybuilding/work';
import { useUiStore } from '../../store/ui-store';
import { useTryItStore } from '../../tryit/tryit-store';
import { useBlocksItemsStudioHost } from '../blocks-items/host';
import type { StudioProps } from '../types';
import { MeshLines, spotBox } from './building/BuildingLiveView';
import { useBuildingMesh, windowPlatform } from './building/building-mesh';
import { readBuilding, remakeItems, sourceWords, useInstead } from './building/model';
import { useStructureStudioHost } from './host';

const BuildingView = lazy(() => import('../../copybuilding/view/BuildingView'));
const CopyAgain = lazy(() => import('./building/CopyAgain'));

/**
 * **Put it in my world…** (B1129): its chunk, when it is in this version. It takes
 * {@link PlaceProps}.
 */
const PLACE = import.meta.glob<{ default: ComponentType<PlaceProps> }>(
  '../../copybuilding/place/PutItInMyWorld.tsx',
);
const placeLoader = Object.values(PLACE)[0];
const Place = placeLoader === undefined ? null : lazy(placeLoader);

/** What the Building Studio hands **Put it in my world…** (B1129). */
export interface PlaceProps {
  platform: CopyBuildingPlatform;
  targetId: string;
  project: StudioProps['project'];
  /** The building element. */
  building: Element;
  onClose(): void;
}

/** The three exports of ADR 0145 D12, by the plugin's exporter ids. */
const EXPORTS = [
  ['building-sponge-schematic', 'WorldEdit schematic (.schem)'],
  ['building-litematic', 'Litematica schematic (.litematic)'],
  ['building-pieces-nbt', 'Its pieces as structure files (.nbt)'],
] as const;

const n = (value: number) => value.toLocaleString('en-GB');
const say = (text: string, kind: 'info' | 'error' = 'info') =>
  useUiStore.getState().setMessage({ kind, text });
const open = (id: string) => useUiStore.getState().select(id as ResourceLocation);
/** A piece's name in words: its place in the grid. */
const pieceWords = (id: string) => id.slice(id.lastIndexOf('/') + 1).replaceAll('_', ' ');

/** The dialog the Studio has open. */
type Open = { type: 'copy'; start: CopyBuildingStart } | { type: 'place' } | null;

export default function BuildingStudio(props: StudioProps) {
  const { element, project } = props;
  const building = useMemo(() => readBuilding(element.data), [element.data]);
  const targetId = project.targets[0] ?? props.target.id;
  const mesh = useBuildingMesh(targetId, element.id, project, building);
  const host = useStructureStudioHost();
  const apply = useBlocksItemsStudioHost()?.applyChanges;
  const [chosen, setChosen] = useState<number | null>(null);
  const [shown, setShown] = useState(40);
  const [dialog, setDialog] = useState<Open>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const namespace = element.id.slice(0, element.id.indexOf(':'));
  const name = element.id.replace(/^.*[:/]/, '').replaceAll('_', ' ');

  // A piece chosen on the view is shown in the list.
  useEffect(() => {
    if (chosen === null) return;
    if (chosen >= shown) setShown(chosen + 1);
    list.current?.querySelector(`[data-piece="${chosen}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [chosen]);

  if (building === null) {
    // Every setting below (ElementForm) shows what is there to fix.
    return (
      <p className="m-0 px-2 text-muted text-sm" data-testid="building-studio">
        This building’s size or pieces cannot be read. Every setting below shows what to fix.
      </p>
    );
  }

  const run = async (line: string, task: () => Promise<string>) => {
    setBusy(line);
    try {
      say(await task());
    } catch (error) {
      const words = sentencesOf(error);
      if (words.length > 0) say(words.join(' '), 'error');
    } finally {
      setBusy(null);
    }
  };
  const applyItems = async (items: Parameters<NonNullable<typeof apply>>[0], label: string) => {
    if (apply === undefined) throw new Error('This cannot be changed here.');
    await apply(items, label, []);
  };

  const pieces = mesh?.pieces ?? [];
  const pick = chosen === null ? undefined : pieces[chosen];
  const source = building.source;
  const again = makeAgain(source, name);
  const remakeModel = (platform: CopyBuildingPlatform) =>
    run('Making it again from the model…', async () => {
      if (source?.type !== 'model') return '';
      const data = await (
        globalThis as { msm?: { fs: { readFile(path: string): Promise<Uint8Array> } } }
      ).msm?.fs.readFile(`assets/${namespace}/${source.asset}`);
      if (data === undefined) throw new Error('The kept model cannot be read.');
      const copy = new CopyClient(platform, targetId);
      try {
        const answer = await platform.voxelise({
          session: copy.session,
          targetId,
          model: { name: source.asset.replace(/^.*\//, ''), data },
          settings: source.settings as never,
        });
        if (!answer.ok) throw new Error(answer.problems.map((one) => one.message).join(' '));
        const inside = building.origin.every((v, axis) => v < (answer.copy.size[axis] as number));
        const made = await copy.makeAll({
          copy: answer.copy.id,
          id: element.id,
          ...(inside ? { origin: building.origin } : {}),
          source,
        });
        const items = remakeItems(
          project,
          element,
          [made.building, ...made.pieces].flatMap((one) =>
            one === null
              ? []
              : [
                  {
                    op: 'create' as const,
                    elementId: one.id,
                    kind: one.kind,
                    after: one.data as never,
                  },
                ],
          ),
        );
        await applyItems(items, `Make it again: ${name}`);
        return `Made ${name} again in ${n(made.pieces.length)} pieces. Undo puts the old one back.`;
      } finally {
        void copy.cancel(true).catch(() => {});
      }
    });

  return (
    <section
      aria-label="Building"
      data-testid="building-studio"
      className="flex flex-col gap-3 px-2"
    >
      {mesh === null ? (
        <p className="text-muted text-sm">The building is drawn in MCSuperMods’ window.</p>
      ) : (
        <Suspense fallback={<div className="h-96 rounded border border-border" />}>
          <BuildingView
            className="h-96"
            label={`${name}, drawn in block colours: click a piece to choose it`}
            layers={[{ set: mesh.set }]}
            boxes={[
              spotBox(building.origin),
              ...(pick === undefined
                ? []
                : [
                    {
                      from: pick.offset,
                      to: pick.offset.map(
                        (v, i) => v + (pick.size[i] as number),
                      ) as CopyBuildingVec3,
                      colour: [0.2, 0.6, 1, 1] as [number, number, number, number],
                    },
                  ]),
            ]}
            coloured={mesh.coloured}
            progress={mesh.progress}
            onPick={(_layer, place) =>
              setChosen(
                place === null
                  ? null
                  : (pieces.filter((piece) => piece.element !== undefined)[place]?.index ?? null),
              )
            }
          />
        </Suspense>
      )}
      <p className="m-0 text-sm" data-testid="building-studio-size">
        {building.size.join(' × ')} blocks (wide, high, deep) in {n(building.pieces.length)} piece
        {building.pieces.length === 1 ? '' : 's'}. The yellow box is the block that lands on the
        spot.
      </p>
      {mesh !== null && (
        <MeshLines
          refused={mesh.refused}
          missing={pieces.filter((piece) => piece.element === undefined).length}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          onClick={() => setDialog({ type: 'place' })}
          disabled={Place === null || mesh === null}
          title={Place === null ? 'Coming in this version' : undefined}
          data-testid="building-put-in-world"
        >
          Put it in my world…
        </Button>
        <Button
          onClick={() => {
            // Walk in it (ADR 0145 D12): Try it's One of my buildings, the part around its origin.
            useUiStore.getState().select(null);
            useTryItStore.getState().tryBuilding(element.id);
          }}
          data-testid="building-walk-in"
        >
          Walk in it
        </Button>
      </div>

      <section aria-label="Where it came from" className="flex flex-col gap-1">
        <h3 className="m-0 font-semibold text-sm">Where it came from</h3>
        <p className="m-0 text-sm" data-testid="building-source">
          {sourceWords(source)}
        </p>
        {again !== null && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              disabled={busy !== null || apply === undefined}
              data-testid="building-make-again"
              onClick={() => {
                const platform = windowPlatform();
                if (again === 'model') {
                  if (platform !== undefined) void remakeModel(platform);
                } else setDialog({ type: 'copy', start: again });
              }}
            >
              Make it again
            </Button>
            <span className="text-muted text-xs">
              {again === 'model'
                ? 'From the kept model with the same settings, in this building’s place.'
                : 'Choose it again: Add to project then puts it in this building’s place.'}
            </span>
          </div>
        )}
      </section>

      <ChangedBlocks
        building={building}
        busy={busy !== null || apply === undefined}
        platform={windowPlatform()}
        targetId={targetId}
        onUse={(line, block) =>
          void run('Changing the blocks…', async () => {
            const made = useInstead(project, element, line, block);
            if (made.items.length === 0) return 'Nothing to change.';
            await applyItems(made.items, `Use instead: ${blockWords(block)}`);
            return `Changed ${n(made.blocks)} blocks to ${blockWords(block)}.${
              made.others > 0
                ? ` ${n(made.others)} of them did not come from this line: the building cannot tell them apart.`
                : ''
            } Undo takes it back.`;
          })
        }
      />

      <section aria-label="Export this building" className="flex flex-col gap-1">
        <h3 className="m-0 font-semibold text-sm">Export this building…</h3>
        <div className="flex flex-wrap gap-2">
          {EXPORTS.map(([id, label]) => (
            <Button
              key={id}
              disabled={host?.exportBuilding === undefined}
              onClick={() => host?.exportBuilding?.(id)}
              data-testid={`building-export-${id}`}
            >
              {label}
            </Button>
          ))}
        </div>
        {host?.exportBuilding === undefined && (
          <p className="m-0 text-muted text-xs">
            Use Export, More exports, “Building as …” to save it for other tools.
          </p>
        )}
      </section>

      <section aria-label="Pieces" className="flex flex-col gap-1">
        <h3 className="m-0 font-semibold text-sm">Pieces</h3>
        <p className="m-0 text-muted text-xs">
          Each piece is a structure of at most 32 blocks a side. Open one to see it with its
          textures; click the building above to find one.
        </p>
        <ol ref={list} className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm">
          {building.pieces.slice(0, shown).map((piece, index) => (
            <li
              key={piece.structure}
              data-piece={index}
              className={`flex items-center gap-2 rounded px-1 ${index === chosen ? 'bg-panel outline outline-accent' : ''}`}
            >
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left"
                onClick={() => setChosen(index)}
              >
                {pieceWords(piece.structure)}
                <span className="text-muted"> at {piece.offset.join(' ')}</span>
              </button>
              {pieces[index]?.element === undefined && mesh !== null ? (
                <span className="text-error text-xs">Missing</span>
              ) : (
                <Button onClick={() => open(piece.structure)} data-testid="building-piece-open">
                  Open
                </Button>
              )}
            </li>
          ))}
        </ol>
        {building.pieces.length > shown && (
          <Button onClick={() => setShown(building.pieces.length)}>
            Show all {n(building.pieces.length)}
          </Button>
        )}
      </section>

      {busy !== null && (
        <p role="status" className="m-0 text-muted text-sm">
          {busy}
        </p>
      )}

      {dialog?.type === 'copy' && (
        <Suspense fallback={null}>
          <CopyAgain
            project={project}
            targetId={targetId}
            namespace={namespace}
            start={dialog.start}
            apply={(items, label) => applyItems(remakeItems(project, element, items), label)}
            onDone={(_id, text) => {
              setDialog(null);
              open(element.id);
              say(text.replace(/^Added/, 'Made again:'));
            }}
            onClose={() => setDialog(null)}
          />
        </Suspense>
      )}
      {dialog?.type === 'place' && Place !== null && windowPlatform() !== undefined && (
        <Suspense fallback={null}>
          <Place
            platform={windowPlatform() as CopyBuildingPlatform}
            targetId={targetId}
            project={project}
            building={element}
            onClose={() => setDialog(null)}
          />
        </Suspense>
      )}
    </section>
  );
}

/**
 * How **Make it again** starts for a source (ADR 0145 D2): a kept model is made again here; a
 * plan opens the plan editor on it (B1127's `.plan.json`); a file or a world opens Copy a building
 * on that source to choose it again; `null` when nothing is kept.
 */
export function makeAgain(
  source: BuildingData['source'],
  name: string,
): CopyBuildingStart | 'model' | null {
  switch (source?.type) {
    case 'model':
      return 'model';
    case 'plan':
      return {
        source: 'photos',
        file: {
          name: `${name.replace(/[^A-Za-z0-9 _-]+/g, '').trim() || 'building'}.plan.json`,
          data: new TextEncoder().encode(JSON.stringify(source.plan)),
        },
      };
    case 'file':
      return { source: 'file', notice: `Choose ${source.file_name} again, or another file.` };
    case 'world':
      return { source: 'world', notice: `Choose the box in ${source.world_name} again.` };
    default:
      return null;
  }
}

/** **Blocks that change**, kept in the building, with **Use instead…** on each line. */
function ChangedBlocks(props: {
  building: BuildingData;
  busy: boolean;
  platform: CopyBuildingPlatform | undefined;
  targetId: string;
  onUse(line: number, block: string): void;
}) {
  const lines = props.building.replaced ?? [];
  const [editing, setEditing] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    if (editing === null || names.length > 0) return;
    props.platform
      ?.blockColours({ targetId: props.targetId })
      .then((answer) => setNames(answer.available ? answer.blocks : []))
      .catch(() => {});
  }, [editing]);
  const use = (line: number) => {
    const word = text.trim().toLowerCase();
    if (word === '') return;
    setEditing(null);
    props.onUse(line, word);
  };
  return (
    <section aria-label="Blocks that change" className="flex flex-col gap-1">
      <h3 className="m-0 font-semibold text-sm">Blocks that change</h3>
      {lines.length === 0 && (
        <p className="m-0 text-muted text-sm">None: it came in with every block it had.</p>
      )}
      <ul className="m-0 list-none p-0" data-testid="building-changes">
        {lines.map((line, index) => (
          <li
            key={`${line.from}>${index}`}
            className="flex flex-col gap-1 border-border border-b py-1"
          >
            <span className="text-sm">
              <strong>{blockWords(line.from)}</strong> became <strong>{blockWords(line.to)}</strong>{' '}
              ({n(line.count)})
            </span>
            <span className="text-muted text-xs">{WHY_WORDS[line.why]}</span>
            {editing === index ? (
              <span className="flex flex-wrap items-center gap-1">
                <input
                  className={field}
                  list="building-block-names"
                  value={text}
                  aria-label={`Use instead of ${blockWords(line.to)}`}
                  placeholder="oak_planks"
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') use(index);
                  }}
                />
                <Button onClick={() => use(index)}>Use</Button>
                <Button onClick={() => setEditing(null)}>Cancel</Button>
              </span>
            ) : (
              <span>
                <Button
                  disabled={props.busy}
                  onClick={() => {
                    setText('');
                    setEditing(index);
                  }}
                  data-testid="building-use-instead"
                >
                  Use instead…
                </Button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <datalist id="building-block-names">
        {names.map((block) => (
          <option key={block} value={block} />
        ))}
      </datalist>
    </section>
  );
}
