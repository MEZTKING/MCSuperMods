/**
 * **From photos** (ADR 0145 D6, A7, A12; B1127): up to four photos (paste, drop or choose) beside
 * the plan editor and the building view. The photos are decoded here in the window, never in
 * main, by the AI panel's own picture path (`readPictures`: an `<img>` drawn on a canvas, which
 * applies a JPEG's EXIF orientation, then re-encoded at most 1568 pixels a side, which drops the
 * camera and location data). A click on a photo takes its colour into the wall or roof colour last
 * chosen.
 *
 * **Read my photos**, with the AI helper's key, starts a photo run (`startPhotoRun`, B1124) with
 * the re-encoded photos and the user's own words; the helper's plan opens in the editor when it
 * comes (`useBuildingPlanStore`), and the AI card's **Open in the plan editor** opens it here
 * while this step is shown (`setBuildingPlanEditor`). Without a key it says what it needs, and the
 * editor stays on the plain house.
 *
 * Every change to the plan is built by main (`copyBuilding:buildPlan`, checked there first) and
 * drawn within 300 ms; **Next** hands the copy to the review step, and the building keeps the plan
 * as its `source.plan`. A file the dialog was opened with that ends in `.json` is a plan to open
 * (**Make it again**: `planFile` of `plan/plan-model.ts`).
 *
 * @packageDocumentation
 */

import type { BuildingPlan } from '@msm/buildings/plan';
import {
  type ClipboardEvent,
  type DragEvent,
  lazy,
  type MouseEvent,
  Suspense,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { CopyBuildingCopyInfo } from '../../../../shared/copy-building';
import { useAiPanelStore } from '../../components/ai/ai-controller';
import {
  AI_PICTURES_MAX,
  type AiPicture,
  pictureFilesOf,
  readPictures,
} from '../../components/ai/ai-pictures';
import {
  setBuildingPlanEditor,
  useBuildingPlanStore,
} from '../../components/ai/building-plan-card';
import { Button, primaryButtonClass } from '../../components/ui/Button';
import { answered, sentencesOf } from '../client';
import { type ColourField, PlanEditor } from '../plan/PlanEditor';
import {
  changeMass,
  colourMaterial,
  isPlanFile,
  pickColour,
  plainHouse,
  readPlan,
  withRoof,
} from '../plan/plan-model';
import { READ_MY_PHOTOS, type SourceStepProps } from '../sources';
import { MeshSet } from '../view/mesh-set';
import { field, Sentences } from '../work';
import { photoHelper } from './helper-link';

const BuildingView = lazy(() => import('../view/BuildingView'));

/** Time after the last change before the plan is built again (the view follows within 300 ms). */
const SETTLE_MS = 80;

/** The words this step says. */
export const PHOTO_WORDS = {
  intro:
    'Give MCSuperMods one to four photos of a real building. You get its shape, size, roof and colours roughly, as a builder would sketch it from a photo: not its details or its inside. Fix the plan by hand; one block is one metre.',
  noHelper:
    'The AI helper is not available here: make the plan by hand while you look at the photos.',
  noKey:
    'Reading photos needs the AI helper’s key: add one in Settings > AI helper. Until then, make the plan by hand; it starts as a plain house.',
  noPhoto: 'Add a photo first.',
  busy: 'The AI helper is busy with another answer: wait for it to finish, then try again.',
  reading: 'The AI helper is reading your photos. Its plan opens here when it is ready.',
  arrived: 'The AI helper’s plan is open: fix what it got wrong.',
  pick: 'Click a photo to take its colour for the',
  next: 'Next: check it',
} as const;

/** One photo shown on a canvas, so a click can read its colour. */
function Photo(props: { picture: AiPicture; onPick(hex: string): void; onRemove(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      const c = canvas.current;
      const context = c?.getContext('2d', { willReadFrequently: true });
      if (c === null || c === undefined || context === null || context === undefined) return;
      c.width = image.naturalWidth;
      c.height = image.naturalHeight;
      context.drawImage(image, 0, 0);
    };
    image.src = props.picture.url;
  }, [props.picture.url]);
  const pick = (event: MouseEvent<HTMLCanvasElement>) => {
    const c = canvas.current;
    const context = c?.getContext('2d', { willReadFrequently: true });
    if (c === null || c === undefined || context === null || context === undefined) return;
    const box = c.getBoundingClientRect();
    const x = Math.floor(((event.clientX - box.left) / box.width) * c.width);
    const y = Math.floor(((event.clientY - box.top) / box.height) * c.height);
    const around = context.getImageData(Math.max(0, x - 2), Math.max(0, y - 2), 5, 5);
    const hex = pickColour(around.data, around.width, around.height, 2, 2);
    if (hex !== null) props.onPick(hex);
  };
  return (
    <figure className="m-0 flex flex-col gap-1">
      <canvas
        ref={canvas}
        className="max-h-40 w-full cursor-crosshair rounded border border-border object-contain"
        aria-label={`${props.picture.name}: click to take a colour`}
        onClick={pick}
        data-testid="copy-building-photo"
      />
      <figcaption className="flex items-center justify-between gap-1 text-xs">
        <span className="truncate">{props.picture.name}</span>
        <Button onClick={props.onRemove}>Take out</Button>
      </figcaption>
    </figure>
  );
}

/** The plan a file the dialog was opened with holds, or `null`. */
function planOfFile(file: SourceStepProps['file']): BuildingPlan | null {
  if (file === undefined || !isPlanFile(file.name)) return null;
  try {
    return readPlan(new TextDecoder().decode(file.data));
  } catch {
    return null;
  }
}

/** What a session's step held, so Back from the review step finds the plan and photos again. */
const held = new Map<string, { plan: BuildingPlan; photos: AiPicture[] }>();

export default function FromPhotos(props: SourceStepProps) {
  const { client } = props;
  const before = held.get(client.session);
  const [plan, setPlan] = useState<BuildingPlan>(
    () => planOfFile(props.file) ?? before?.plan ?? plainHouse(),
  );
  const [open, setOpen] = useState(0);
  const [colourField, setColourField] = useState<ColourField>({ mass: 0, field: 'walls' });
  const [photos, setPhotos] = useState<AiPicture[]>(before?.photos ?? []);
  const [words, setWords] = useState('');
  const [line, setLine] = useState<string | null>(props.notice ?? null);
  const [note, setNote] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [photoProblems, setPhotoProblems] = useState<string[]>([]);
  const [pending, setPending] = useState(true);
  const [copy, setCopy] = useState<CopyBuildingCopyInfo | null>(null);
  const [coloured, setColoured] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const set = useRef(new MeshSet()).current;
  const round = useRef(0);
  const keyStatus = useAiPanelStore((state) => state.keyStatus);

  /** Opens a plan the helper proposed. */
  const openProposal = (proposal: { plan: unknown; note: string }) => {
    try {
      setPlan(readPlan(proposal.plan));
      setOpen(0);
      setNote(proposal.note === '' ? null : proposal.note);
      setLine(PHOTO_WORDS.arrived);
    } catch (error) {
      setProblems(sentencesOf(error));
    }
  };

  // The AI card's Open in the plan editor, and a plan that arrives while this step is shown.
  useEffect(() => {
    setBuildingPlanEditor((proposal) => openProposal(proposal));
    const seen = new Set(Object.values(useBuildingPlanStore.getState().plans));
    const off = useBuildingPlanStore.subscribe((state) => {
      const root = photoHelper()?.root ?? null;
      const proposal = root === null ? undefined : state.plans[root];
      if (proposal !== undefined && !seen.has(proposal)) {
        seen.add(proposal);
        openProposal(proposal);
      }
    });
    return () => {
      off();
      setBuildingPlanEditor(null);
    };
  }, []);

  // Build the plan in main and draw it, a moment after the last change.
  useEffect(() => {
    held.delete(client.session);
    held.set(client.session, { plan, photos });
    // Only the newest dialogs' steps are kept.
    for (const session of [...held.keys()].slice(0, -2)) held.delete(session);
  }, [plan, photos]);

  useEffect(() => {
    const mine = ++round.current;
    setPending(true);
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const answer = answered(
            await client.platform.buildPlan({
              session: client.session,
              targetId: client.targetId,
              ...client.context(),
              plan,
            }),
          );
          if (mine !== round.current) return;
          setCopy(answer.copy);
          setProblems([]);
          setPending(false);
          set.round();
          let done = 0;
          await client.meshAll(
            { type: 'copy', copy: answer.copy.id },
            (part) => {
              for (const piece of part.pieces) set.put(piece);
              done += part.pieces.length;
              set.size = part.size;
              set.expected = part.total.pieces;
              setColoured(part.coloured);
              setProgress({ done, total: part.total.pieces });
            },
            { current: () => mine === round.current },
          );
        } catch (error) {
          if (mine === round.current) {
            setProblems(sentencesOf(error));
            setPending(false);
          }
        }
      })();
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [plan]);

  const addPhotos = async (files: File[]) => {
    const room = AI_PICTURES_MAX - photos.length;
    const { pictures, errors } = await readPictures(files.slice(0, Math.max(0, room)));
    if (files.length > room) errors.push(`At most ${AI_PICTURES_MAX} photos.`);
    setPhotos((now) => [...now, ...pictures].slice(0, AI_PICTURES_MAX));
    setPhotoProblems(errors);
  };

  const takeColour = (hex: string) => {
    const target =
      colourField.mass < plan.masses.length ? colourField : { mass: 0, field: 'walls' };
    setPlan(
      changeMass(plan, target.mass, (mass) =>
        target.field === 'walls'
          ? { ...mass, walls: colourMaterial(hex) }
          : withRoof(mass, { material: colourMaterial(hex) }),
      ),
    );
  };

  const readPhotos = async () => {
    setNote(null);
    if (photos.length === 0) return setLine(PHOTO_WORDS.noPhoto);
    const helper = photoHelper();
    if (helper === null || !helper.available) return setLine(PHOTO_WORDS.noHelper);
    const key = keyStatus?.set === true ? keyStatus : await helper.refreshKey();
    if (key?.set !== true) return setLine(PHOTO_WORDS.noKey);
    const { startPhotoRun } = await import('../../components/ai/photo-run');
    const run = await startPhotoRun(helper, photos, words);
    setLine(run === null ? PHOTO_WORDS.busy : PHOTO_WORDS.reading);
  };

  const target = plan.masses[colourField.mass]?.name ?? `part ${colourField.mass + 1}`;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a paste and drop target; Choose photos is the keyboard path
    <div
      className="flex min-h-0 flex-col gap-3"
      data-testid="copy-building-photos"
      onPaste={(event: ClipboardEvent) => {
        const files = pictureFilesOf(event.clipboardData?.files);
        if (files.length > 0) void addPhotos(files);
      }}
      onDragOver={(event: DragEvent) => event.preventDefault()}
      onDrop={(event: DragEvent) => {
        event.preventDefault();
        void addPhotos(pictureFilesOf(event.dataTransfer?.files));
      }}
    >
      <p className="m-0 text-sm">{PHOTO_WORDS.intro}</p>
      <div className="flex min-h-0 flex-col gap-3 md:flex-row">
        <section aria-label="Photos" className="flex flex-col gap-2 md:w-56">
          <div className="grid grid-cols-2 gap-2">
            {photos.map((picture, index) => (
              <Photo
                key={picture.url}
                picture={picture}
                onPick={takeColour}
                onRemove={() => setPhotos(photos.filter((_, at) => at !== index))}
              />
            ))}
          </div>
          {photos.length < AI_PICTURES_MAX && (
            <label className="flex flex-col gap-1 rounded border border-border border-dashed p-2 text-sm">
              Choose, paste or drop photos (up to {AI_PICTURES_MAX})
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(event) => {
                  void addPhotos(pictureFilesOf(event.target.files));
                  event.target.value = '';
                }}
                data-testid="copy-building-photo-input"
              />
            </label>
          )}
          {photos.length > 0 && (
            <p className="m-0 text-muted text-xs">
              {PHOTO_WORDS.pick} {colourField.field === 'walls' ? 'walls' : 'roof'} of {target}.
            </p>
          )}
          <label className="flex flex-col gap-1 text-sm">
            What you know about it
            <input
              className={field}
              value={words}
              placeholder="about 12 metres wide, three floors"
              onChange={(event) => setWords(event.target.value)}
            />
          </label>
          <span>
            <button
              type="button"
              className={primaryButtonClass}
              onClick={() => void readPhotos()}
              data-testid="copy-building-read-photos"
            >
              {READ_MY_PHOTOS}
            </button>
          </span>
          {line !== null && (
            <p role="status" className="m-0 text-sm" data-testid="copy-building-photos-line">
              {line}
            </p>
          )}
          {note !== null && <p className="m-0 text-muted text-xs">The helper says: {note}</p>}
          <Sentences lines={photoProblems} />
        </section>
        <section aria-label="The plan" className="flex min-w-0 flex-1 flex-col gap-2">
          <PlanEditor
            plan={plan}
            onChange={setPlan}
            open={open}
            onOpen={setOpen}
            onColourField={setColourField}
          />
        </section>
        <section aria-label="The building" className="flex min-w-0 flex-1 flex-col gap-2">
          <Suspense fallback={<div className="h-80 rounded border border-border" />}>
            <BuildingView
              className="h-80"
              label={`${plan.name}, drawn in block colours`}
              layers={[{ set }]}
              coloured={coloured}
              progress={progress}
            />
          </Suspense>
          {copy !== null && (
            <p className="m-0 text-sm" data-testid="copy-building-plan-stats">
              {copy.size.join(' × ')} blocks (wide, high, deep):{' '}
              {copy.stats.blocks.toLocaleString('en-GB')} blocks.
            </p>
          )}
          <Sentences lines={problems} />
          <span>
            <button
              type="button"
              className={primaryButtonClass}
              disabled={copy === null || pending || problems.length > 0}
              onClick={() => {
                if (copy !== null) props.onCopy({ copy });
              }}
              data-testid="copy-building-plan-next"
            >
              {PHOTO_WORDS.next}
            </button>
          </span>
        </section>
      </div>
    </div>
  );
}
