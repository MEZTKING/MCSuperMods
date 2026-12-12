/**
 * **A copy for my game** on an add-on's **What this mod does** (ADR 0151 R2 as amended after the
 * spike B1341; B1258), found by the page's parts registry (order 16, under **Your add-on**).
 *
 * **Make a changed copy for my game** writes a jar of the mod with the add-on's changes inside
 * (`bring-in/changed-jar-plan.ts`, then main's pack reader): its code and description byte for
 * byte, only its file name saying it is changed. The base is the add-on's copy in `original/` or,
 * for a Modrinth-pinned mod, the pinned file downloaded on the press into MSM's download cache
 * and checked against the pin's SHA-512 (ADR 0151 F17, B1350). Then:
 *
 * - **Play with it**: Play puts the copy in place of the mod (made afresh at every Play from the
 *   add-on as it is then), without the add-on's changes above it;
 * - **Put it in my game…**: into one of the user's game folders, the mod's own file moved aside
 *   into `mods/.msm-replaced/` first, so the game never has both (B1341 "Two copies");
 * - **Put the original back**, for every game holding a copy: the copy out first, then the mod;
 * - **Save it as a file…** only when the mod's licence lets a changed copy be shared (open,
 *   same-licence, credit or public domain), with what the licence asks; otherwise the words of
 *   `plain-problems-import.ts` and no button.
 *
 * The live view of the changes is the add-on's own (each change in its Studio); this part says
 * what the copy holds in counts and words.
 *
 * @packageDocumentation
 */

import { licenceFamily } from '@msm/interop';
import { useEffect, useMemo, useState } from 'react';
import type { BringInPlatform, OnlinePacksPlatform } from '../../../../shared/bring-in';
import type {
  ChangedJarFolder,
  ChangedJarPlace,
  ChangedJarPlatform,
} from '../../../../shared/changed-jar';
import {
  type AddOn,
  addOnOf,
  baseFileOf,
  onPlayWithChangedCopy,
  playsWithChangedCopy,
  setPlayWithChangedCopy,
} from '../../bring-in/add-on-play';
import {
  type MadeChangedCopy,
  type MakeChangedCopyDeps,
  makeChangedCopy,
  planWords,
} from '../../bring-in/changed-jar-plan';
import { licenceShareSentence } from '../../bring-in/licences';
import { Button } from '../../components/ui/Button';
import { importPlainProblemsLoaded, plainProblem } from '../../session/plain-problems';
import { usePlayStore } from '../../store/play-store';
import type { WhatsInModHost, WhatsInModPart, WhatsInModPartProps } from '.';

/** The part's title, and the palette's command. */
export const CHANGED_COPY_TITLE = 'A copy for my game';
/** The button that makes the copy. */
export const MAKE_CHANGED_COPY = 'Make a changed copy for my game';
/** The line on a copy of a signed mod (B1341 CJ9). */
export const SIGNED_LINE = 'This mod was signed by its author. Your changed copy is not.';

/** The licence families that let a changed copy be saved and shared (R2). */
const SHARES_CHANGED_COPIES = new Set(['public-domain', 'open', 'credit', 'open-same-licence']);

/** Whether the mod's licence lets a changed copy be saved as a file and shared. */
export function mayShareChangedCopy(addOn: Pick<AddOn, 'record'>): boolean {
  return SHARES_CHANGED_COPIES.has(licenceFamily(addOn.record.licence.id));
}

interface Bridges {
  bringIn?: BringInPlatform;
  changedJar?: ChangedJarPlatform;
  onlinePacks?: OnlinePacksPlatform;
}

function bridges(): Bridges {
  return (globalThis as { msm?: Bridges }).msm ?? {};
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** What making the copy needs, from the page's host. */
function copyDeps(host: WhatsInModHost): MakeChangedCopyDeps | null {
  const { bringIn, changedJar, onlinePacks } = bridges();
  if (bringIn === undefined || changedJar === undefined || host.root === null) return null;
  const data = host.target.folders.data as Readonly<Partial<Record<string, string>>>;
  const resource = host.target.folders.resource as Readonly<Partial<Record<string, string>>>;
  return {
    bringIn,
    changedJar,
    onlinePacks,
    root: host.root,
    lowered: async () => (await host.session.lowerExpandedProject()).files,
    assets: host.project.namespaces.flatMap((namespace) =>
      namespace.assets.map((asset) => ({ namespace: namespace.name, path: asset.path })),
    ),
    readAsset: (namespace, path) => host.readAsset(namespace, path),
    folders: {
      recipe: data.recipe ?? 'recipe',
      advancement: data.advancement ?? 'advancement',
      tags: data.tags ?? 'tags',
      lang: resource.lang ?? 'lang',
    },
  };
}

/** Whether Play puts this add-on's copy in, following the choice. */
function usePlaysWithCopy(addOn: AddOn): boolean {
  const [plays, setPlays] = useState(() => playsWithChangedCopy(addOn));
  useEffect(() => {
    setPlays(playsWithChangedCopy(addOn));
    return onPlayWithChangedCopy(() => setPlays(playsWithChangedCopy(addOn)));
  }, [addOn]);
  return plays;
}

function ChangedCopy({ host }: WhatsInModPartProps) {
  const addOn = useMemo(() => addOnOf(host.project), [host.project]);
  const [made, setMade] = useState<MadeChangedCopy | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [folders, setFolders] = useState<ChangedJarFolder[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [places, setPlaces] = useState<ChangedJarPlace[]>([]);
  // The mod's own file as a game's `mods/` finds it (a Modrinth pin's own SHA-512, B1350).
  const sha512 = addOn === undefined ? undefined : baseFileOf(addOn).sha512;

  const refreshPlaces = async (): Promise<void> => {
    const { changedJar } = bridges();
    if (changedJar === undefined || sha512 === undefined) return;
    try {
      setPlaces((await changedJar.placed({ baseSha512: sha512 })).places);
    } catch {
      setPlaces([]);
    }
  };
  useEffect(() => {
    void refreshPlaces();
  }, [sha512]);

  // The copy says what the add-on was when it was made: an edit since asks for it again.
  useEffect(() => {
    setMade(null);
  }, [host.project]);

  if (addOn === undefined) return null;
  return (
    <ChangedCopyBody
      host={host}
      addOn={addOn}
      made={made}
      busy={busy}
      said={said}
      folders={folders}
      chosen={chosen}
      places={places}
      onMake={async () => {
        const deps = copyDeps(host);
        if (deps === null) {
          setSaid('Save the mod first.');
          return;
        }
        setBusy(true);
        setSaid(null);
        try {
          const result = await makeChangedCopy(deps, addOn);
          if (typeof result === 'string') setSaid(result);
          else setMade(result);
        } catch (error) {
          setSaid(messageOf(error));
        } finally {
          setBusy(false);
        }
      }}
      onPlay={() => {
        const deps = copyDeps(host);
        if (deps === null) return;
        setPlayWithChangedCopy(addOn, async () => {
          const result = await makeChangedCopy(deps, addOn);
          return typeof result === 'string'
            ? result
            : { fileName: result.copy.fileName, data: result.copy.bytes };
        });
        void usePlayStore.getState().play();
      }}
      onStopPlaying={() => setPlayWithChangedCopy(addOn, null)}
      onChooseGame={async () => {
        const { changedJar } = bridges();
        if (changedJar === undefined) return;
        setSaid(null);
        const listed = (await changedJar.folders()).folders;
        setFolders(listed);
        setChosen(listed[0]?.id ?? '');
        if (listed.length === 0) setSaid('MCSuperMods found no game folders on this computer.');
      }}
      onChoose={setChosen}
      onPutIn={async () => {
        const { changedJar } = bridges();
        if (changedJar === undefined || made === null || chosen === '') return;
        setBusy(true);
        try {
          const answer = await changedJar.putInGame({
            folderId: chosen,
            fileName: made.copy.fileName,
            bytes: made.copy.bytes,
            base: { fileName: made.copy.baseFileName, sha512: baseFileOf(addOn).sha512 },
            modName: addOn.name,
          });
          setSaid(
            answer.ok
              ? answer.movedAside
                ? `Your changed copy is in ${answer.folderName}. ${addOn.name}'s own file waits beside it until you put it back.`
                : `Your changed copy is in ${answer.folderName}. ${addOn.name} was not in that game, so nothing was moved aside.`
              : answer.reason,
          );
          if (answer.ok) setFolders(null);
          await refreshPlaces();
        } finally {
          setBusy(false);
        }
      }}
      onPutBack={async (place) => {
        const { changedJar } = bridges();
        if (changedJar === undefined) return;
        setBusy(true);
        try {
          const answer = await changedJar.putBack({
            folderId: place.folderId,
            baseSha512: baseFileOf(addOn).sha512,
          });
          setSaid(
            answer.ok
              ? `${addOn.name}'s own file is back in ${answer.folderName}, and the changed copy is out.`
              : answer.reason,
          );
          await refreshPlaces();
        } finally {
          setBusy(false);
        }
      }}
      onSave={async () => {
        const { changedJar } = bridges();
        if (changedJar === undefined || made === null) return;
        const answer = await changedJar.save({
          fileName: made.copy.fileName,
          bytes: made.copy.bytes,
        });
        if (!answer.ok) setSaid(answer.reason);
        else if (answer.saved) setSaid('Your changed copy is saved.');
      }}
    />
  );
}

/** What the part's body shows and does. */
export interface ChangedCopyBodyProps {
  readonly host: WhatsInModHost;
  readonly addOn: AddOn;
  readonly made: MadeChangedCopy | null;
  readonly busy: boolean;
  readonly said: string | null;
  readonly folders: readonly ChangedJarFolder[] | null;
  readonly chosen: string;
  readonly places: readonly ChangedJarPlace[];
  onMake(): void;
  onPlay(): void;
  onStopPlaying(): void;
  onChooseGame(): void;
  onChoose(id: string): void;
  onPutIn(): void;
  onPutBack(place: ChangedJarPlace): void;
  onSave(): void;
}

/** The part's body (its own component, so a test drives it with made-up answers). */
/**
 * The code of `plain-problems-import.ts`'s words for a changed copy that cannot be shared
 * (written here, not imported, so that chunk stays lazy and first paint keeps its size).
 */
const NOT_SHARED_CODE = 'import.changed-copy-not-shared';

/** Those words for `modName`, once the lazy table has merged; `null` before. */
function useNotSharedWords(modName: string): string | null {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void importPlainProblemsLoaded.then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);
  if (!ready) return null;
  const words = plainProblem({ severity: 'info', code: NOT_SHARED_CODE, message: '' }, modName);
  return words.known ? words.text : null;
}

export function ChangedCopyBody(props: ChangedCopyBodyProps) {
  const { addOn, made, busy, said, folders, chosen, places } = props;
  const plays = usePlaysWithCopy(addOn);
  const shares = mayShareChangedCopy(addOn);
  const notShared = useNotSharedWords(addOn.name);
  const credit = shares ? licenceShareSentence(addOn.record) : null;
  return (
    <div className="flex flex-col gap-2" data-testid="changed-copy-part">
      <p className="m-0 text-sm">
        Make a jar of {addOn.name} with your changes inside, for your own game. {addOn.name}&apos;s
        code and description stay exactly as they are; only the file&apos;s name says it is changed.
        {'modrinth' in addOn.base &&
          ` MCSuperMods downloads ${addOn.name} from Modrinth first, and checks it is the file your add-on changes.`}
      </p>
      <Button
        className="self-start"
        disabled={busy}
        data-testid="changed-copy-make"
        onClick={props.onMake}
      >
        {MAKE_CHANGED_COPY}
      </Button>
      {made !== null && (
        <section aria-label="Your changed copy" className="flex flex-col gap-2">
          <p className="m-0 text-sm" data-testid="changed-copy-made">
            Your changed copy is ready: {planWords(made.plan)}.
            {made.plan.withIt.length > 0 &&
              ' The advancements that unlock the recipes taken out go too, as the game needs.'}
          </p>
          {made.copy.signed && (
            <p className="m-0 text-sm" data-testid="changed-copy-signed">
              {SIGNED_LINE}
            </p>
          )}
          {made.plan.notHeld.length > 0 && (
            <p className="m-0 text-muted text-sm" data-testid="changed-copy-not-held">
              {made.plan.notHeld.length === 1
                ? '1 of your changes stays in your add-on: '
                : `${made.plan.notHeld.length} of your changes stay in your add-on: `}
              {made.plan.notHeld[0]?.why}
            </p>
          )}
          <span className="flex flex-wrap gap-2">
            <Button disabled={busy} data-testid="changed-copy-play" onClick={props.onPlay}>
              Play with it
            </Button>
            <Button disabled={busy} data-testid="changed-copy-put-in" onClick={props.onChooseGame}>
              Put it in my game…
            </Button>
            {shares && (
              <Button disabled={busy} data-testid="changed-copy-save" onClick={props.onSave}>
                Save it as a file…
              </Button>
            )}
          </span>
          {shares && credit !== null && (
            <p className="m-0 text-muted text-xs" data-testid="changed-copy-credit">
              {credit}
            </p>
          )}
          {!shares && notShared !== null && (
            <p className="m-0 text-muted text-xs" data-testid="changed-copy-not-shared">
              {notShared}
            </p>
          )}
        </section>
      )}
      {folders !== null && folders.length > 0 && made !== null && (
        <fieldset className="m-0 flex flex-col gap-1 border-0 p-0" data-testid="changed-copy-games">
          <legend className="text-sm">Which game?</legend>
          {folders.map((folder) => (
            <label key={folder.id} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="changed-copy-game"
                checked={chosen === folder.id}
                onChange={() => props.onChoose(folder.id)}
              />
              {folder.name}
            </label>
          ))}
          <p className="m-0 text-muted text-xs">
            {addOn.name}&apos;s own file is moved aside in that game, so the game never loads both.
            Put the original back undoes it.
          </p>
          <Button
            className="self-start"
            disabled={busy || chosen === ''}
            data-testid="changed-copy-put-in-go"
            onClick={props.onPutIn}
          >
            Put it in
          </Button>
        </fieldset>
      )}
      {plays && (
        <p
          className="m-0 flex flex-wrap items-center gap-2 text-sm"
          data-testid="changed-copy-plays"
        >
          Play puts your changed copy in place of {addOn.name}.
          <Button data-testid="changed-copy-stop-playing" onClick={props.onStopPlaying}>
            Play with your add-on instead
          </Button>
        </p>
      )}
      {places.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="changed-copy-places">
          {places.map((place) => (
            <li key={`${place.folderId} ${place.fileName}`} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 text-sm">
                Your changed copy is in {place.folderName}.
              </span>
              <Button
                disabled={busy}
                data-testid="changed-copy-put-back"
                onClick={() => props.onPutBack(place)}
              >
                Put the original back
              </Button>
            </li>
          ))}
        </ul>
      )}
      {said !== null && (
        <p role="status" className="m-0 text-sm" data-testid="changed-copy-said">
          {said}
        </p>
      )}
    </div>
  );
}

export const part: WhatsInModPart = {
  id: 'changed-copy',
  order: 16,
  title: CHANGED_COPY_TITLE,
  // Either base (D11): the copy in `original/`, or a Modrinth-pinned file (B1350).
  shows: (_model, host) => addOnOf(host.project) !== undefined,
  Part: ChangedCopy,
};
