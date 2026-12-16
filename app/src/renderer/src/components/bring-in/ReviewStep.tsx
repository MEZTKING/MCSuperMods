/**
 * The review before anything is written (ADR 0151 D1, D5 to D7): the name, what it is, the
 * version line, **What this pack is made of** (`MadeOf.tsx`), the licence line (B1245's
 * `LicenceLine`: Modrinth's licence, else the mod's own) with **Where did this come from?** for a
 * file from the computer or the game (its SHA-1 sent on the press only, D3), **Keep a copy of the
 * original** (ticked), and **Bring it in**: the
 * new mod's name and folder, then the writer (B1246). **Add to my open mod** is under **More
 * options** (vetoable default 1). Nothing is written until a button is pressed. A Bedrock pack or
 * add-on (ADR 0151 R4, B1344) shows `BedrockReview` in place of **What this pack is made of**, its
 * manifest's version and authors, and no **Where did this come from?** (Modrinth has no Bedrock
 * packs).
 *
 * Test ids: `bring-in-review`, `bring-in-review-name`, `bring-in-what`, `bring-in-version-line`,
 * `bring-in-keep-original`, `bring-in-name`, `bring-in-folder`, `bring-in-change-folder`,
 * `bring-in-bring-it-in`, `bring-in-add-to-mod`, `bring-in-write-error`, `bring-in-back`,
 * `bring-in-licence`, `bring-in-where-from`, `bring-in-where-from-sentence`,
 * `bring-in-add-neoforge` (a NeoForge mod going into a mod made for Fabric only, ADR 0159 D7).
 *
 * @packageDocumentation
 */

import { type FormEvent, useId, useMemo, useState } from 'react';
import type { OnlinePacksPlatform } from '../../../../shared/bring-in';
import type { AddChoice } from '../../bring-in/add-to-mod';
import { Button, primaryButtonClass } from '../ui/Button';
import { MoreOptions } from '../ui/MoreOptions';
import { BedrockReview } from './BedrockReview';
import { LicenceLine } from './LicenceLine';
import { MadeOf } from './MadeOf';
import {
  type AddToMyMod,
  authorsOf,
  type BringInReview,
  type BringItIn,
  descriptionOf,
  isMod,
  noCopyReason,
  reviewNameOf,
  sizeLine,
  whatItIs,
} from './use-bring-in';
import { namesInWords, type WhereFromResult, whereFrom, whereFromOffered } from './where-from';

/** The licence the review names (D13): Modrinth's when it knows, else the mod's own, else none. */
export function licenceOf(
  review: BringInReview,
  found: WhereFromResult | null,
): { id: string | null; name: string | null; url: string | null; author: string | null } {
  if (found?.state === 'found') {
    const { licence, authors } = found.credit;
    return {
      id: licence.id ?? null,
      name: licence.name ?? null,
      url: licence.url ?? null,
      author: authors.length === 0 ? null : namesInWords(authors),
    };
  }
  if (review.online !== undefined) {
    return {
      id: review.online.hit.licenceId,
      name: null,
      url: null,
      author: review.online.hit.author,
    };
  }
  const meta = review.opened.mod?.meta.find((each) => each.licences.length > 0);
  if (meta !== undefined) {
    return {
      id: meta.licences[0] ?? null,
      name: null,
      url: null,
      author: meta.authors.length === 0 ? null : namesInWords(meta.authors),
    };
  }
  return { id: null, name: null, url: null, author: null };
}

/** The name field's look (the New element dialog's). */
const fieldClass = 'rounded border border-border bg-bg px-2 py-1';

/** The words of each choice for a clash (D7). */
const CHOICE_WORDS: Readonly<Record<AddChoice, string>> = {
  mine: 'Keep mine',
  pack: 'Use the pack’s',
  both: 'Keep both',
};

/** Shown while a writer is not there yet (a test build before B1246); never in a release. */
const COMING_SOON = 'Coming soon';

/** Props of {@link ReviewStep}. */
export interface ReviewStepProps {
  readonly review: BringInReview;
  /** Modrinth's look-ups, for **Where did this come from?**; absent: not offered. */
  readonly onlinePacks?: Pick<OnlinePacksPlatform, 'byHash' | 'project'> | undefined;
  /** The folder the new mod goes in, or `null` while it is not known. */
  readonly parent: string | null;
  /** Asks for another folder; resolves with it, or `null` when cancelled. */
  onChangeFolder?(): Promise<string | null>;
  /** Whether a mod may have a name: `null`, or the sentence that says why not. */
  nameError(name: string): string | null;
  /** Writes the new mod; absent: the button is off. */
  readonly bringItIn?: BringItIn | undefined;
  /** The open mod, for **Add to my open mod**; `null` with none open. */
  readonly openMod: { readonly name: string } | null;
  readonly addToMod?: AddToMyMod | undefined;
  /** Back to the sources. */
  onBack(): void;
  /** Whether to say a missing writer is coming (test builds only). */
  readonly testBuild?: boolean;
}

/** The review. */
export function ReviewStep(props: ReviewStepProps) {
  const { review } = props;
  const { opened, report } = review;
  const ids = { name: useId(), keep: useId(), neoforge: useId() };
  const noCopy = noCopyReason(opened);
  const [keepOriginal, setKeepOriginal] = useState(noCopy === null);
  const [name, setName] = useState(() => reviewNameOf(review));
  const [parent, setParent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<WhereFromResult | null>(null);
  const [asking, setAsking] = useState(false);
  const lookUp = props.onlinePacks;
  const bedrock = review.bedrock;
  const offered =
    bedrock === undefined && lookUp !== undefined && whereFromOffered(review.origin, opened.sha1);
  const licence = licenceOf(review, found);
  const ask = (): void => {
    if (lookUp === undefined || asking) return;
    setAsking(true);
    // Sent only on this press: the file's SHA-1, nothing about the user's mod (D3).
    void whereFrom(lookUp, opened.sha1).then((result) => {
      setAsking(false);
      setFound(result);
    });
  };
  const folder = parent ?? props.parent;
  const mod = isMod(opened);
  const authors = authorsOf(opened);
  const description = descriptionOf(opened, bedrock);
  const version =
    opened.mod?.meta.find((meta) => (meta.version ?? '') !== '')?.version ??
    opened.bedrock?.packs.find((pack) => pack.version !== null)?.version ??
    null;

  const finish = (work: Promise<string | null>): void => {
    setBusy(true);
    setError(null);
    work.then(
      (message) => {
        setBusy(false);
        setError(message);
      },
      () => {
        setBusy(false);
        setError('Something went wrong while bringing it in. Nothing was changed.');
      },
    );
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const write = props.bringItIn;
    if (write === undefined || folder === null || busy) return;
    const problem = props.nameError(name);
    if (problem !== null) {
      setError(problem);
      return;
    }
    finish(
      write(review, {
        name: name.trim(),
        parent: folder,
        folderName: name.trim(),
        keepOriginal,
        ...(found?.state === 'found' ? { credit: found.credit } : {}),
      }),
    );
  };

  const changeFolder = (): void => {
    props.onChangeFolder?.().then(
      (chosen) => {
        if (chosen !== null) setParent(chosen);
      },
      () => undefined,
    );
  };

  const add = props.addToMod;
  const modOpen = props.openMod !== null;
  // Worked out once a mod is open and the review is shown (pure, quick: B1246's census).
  const clashes = useMemo(
    () => (modOpen && add !== undefined ? add.clashes(review) : []),
    [modOpen, add, review],
  );
  const [choices, setChoices] = useState<ReadonlyMap<string, AddChoice>>(() => new Map());
  // A NeoForge mod into a mod made for Fabric only: NeoForge is added first, unless unticked.
  const offersNeoForge = useMemo(
    () => modOpen && add?.offersNeoForge?.(review) === true,
    [modOpen, add, review],
  );
  const [addNeoForge, setAddNeoForge] = useState(true);
  const choose = (key: string, choice: AddChoice): void => {
    setChoices((held) => new Map(held).set(key, choice));
  };
  return (
    <div className="flex flex-col gap-3" data-testid="bring-in-review">
      <div className="flex flex-col gap-0.5">
        <h3 className="m-0 font-semibold text-lg" data-testid="bring-in-review-name">
          {reviewNameOf(review)}
        </h3>
        <p className="m-0 text-sm" data-testid="bring-in-what">
          {whatItIs(opened)}
          {version === null ? '' : `, version ${version}`}: {sizeLine(opened)}.
        </p>
        {authors !== null && <p className="m-0 text-muted text-sm">{authors}</p>}
        {description !== null && <p className="m-0 text-muted text-sm">{description}</p>}
      </div>

      <p className="m-0 text-sm" data-testid="bring-in-version-line">
        {report.versionLine}
      </p>

      {bedrock === undefined ? (
        <MadeOf report={report} isMod={mod} />
      ) : (
        <BedrockReview report={bedrock.report} addon={opened.bedrock?.addon === true} />
      )}

      <div className="flex flex-col gap-1">
        <LicenceLine
          licenceId={licence.id}
          licenceName={licence.name}
          licenceUrl={licence.url}
          author={licence.author}
          testId="bring-in-licence"
        />
        {offered && (
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={asking} data-testid="bring-in-where-from" onClick={ask}>
              {asking ? 'Asking Modrinth…' : 'Where did this come from?'}
            </Button>
            {found !== null && (
              <span className="text-sm" role="status" data-testid="bring-in-where-from-sentence">
                {found.sentence}
              </span>
            )}
          </div>
        )}
      </div>

      <form className="flex flex-col gap-2 border-border border-t pt-3" onSubmit={submit}>
        <label className="flex items-start gap-2 text-sm" htmlFor={ids.keep}>
          <input
            id={ids.keep}
            type="checkbox"
            className="mt-0.5"
            checked={keepOriginal}
            disabled={noCopy !== null || busy}
            data-testid="bring-in-keep-original"
            onChange={(event) => setKeepOriginal(event.target.checked)}
          />
          <span className="flex flex-col">
            <span>Keep a copy of the original</span>
            <span className="text-muted text-xs">
              {noCopy ??
                'It goes in your mod’s own folder, so you can compare each file with it and put it back. It is never exported.'}
            </span>
          </span>
        </label>

        <div className="flex flex-col gap-1">
          <label htmlFor={ids.name} className="m-0 font-semibold text-sm">
            Name of your new mod
          </label>
          <input
            id={ids.name}
            className={fieldClass}
            value={name}
            disabled={busy}
            data-testid="bring-in-name"
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          <p className="m-0 flex flex-wrap items-center gap-1 text-muted text-xs">
            <span data-testid="bring-in-folder">
              {folder === null ? 'Finding where your mods go…' : `It goes in ${folder}.`}
            </span>
            {props.onChangeFolder !== undefined && (
              <button
                type="button"
                className="cursor-pointer text-accent underline-offset-2 hover:underline"
                disabled={busy}
                data-testid="bring-in-change-folder"
                onClick={changeFolder}
              >
                Change folder
              </button>
            )}
          </p>
        </div>

        {error !== null && (
          <p className="m-0 text-error text-sm" role="alert" data-testid="bring-in-write-error">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={props.bringItIn === undefined || folder === null || busy}
            data-testid="bring-in-bring-it-in"
          >
            {busy ? 'Bringing it in…' : 'Bring it in'}
          </button>
          <Button disabled={busy} data-testid="bring-in-back" onClick={props.onBack}>
            Choose something else
          </Button>
          {props.bringItIn === undefined && props.testBuild === true && (
            <span className="text-muted text-xs">{COMING_SOON}</span>
          )}
        </div>
        <p className="m-0 text-muted text-xs">
          Bring it in makes a new mod of your own from it. The original file is not changed.
        </p>
      </form>

      {props.openMod !== null && (add !== undefined || props.testBuild === true) && (
        <MoreOptions storageKey="bring-in-review" autoOpen={false}>
          <div className="flex flex-col gap-1">
            <p className="m-0 text-sm">
              Add its files to {props.openMod.name} instead of making a new mod. Undo takes them all
              back out in one step.
            </p>
            {offersNeoForge && props.openMod !== null && (
              <label className="flex items-start gap-2 text-sm" htmlFor={ids.neoforge}>
                <input
                  id={ids.neoforge}
                  type="checkbox"
                  className="mt-0.5"
                  checked={addNeoForge}
                  disabled={busy}
                  data-testid="bring-in-add-neoforge"
                  onChange={(event) => setAddNeoForge(event.target.checked)}
                />
                <span className="flex flex-col">
                  <span>Add NeoForge to {props.openMod.name} first</span>
                  <span className="text-muted text-xs">
                    This is a NeoForge mod, and {props.openMod.name} is made for Fabric only. With
                    NeoForge added, {props.openMod.name} is made for both.
                  </span>
                </span>
              </label>
            )}
            {clashes.length > 0 && (
              <div className="flex flex-col gap-1" data-testid="bring-in-clashes">
                <p className="m-0 text-sm">
                  {clashes.length === 1
                    ? `One of its things has the same name as one in ${props.openMod.name}. Choose what to keep.`
                    : `${clashes.length.toLocaleString('en-GB')} of its things have the same names as ones in ${props.openMod.name}. Choose what to keep.`}
                </p>
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {clashes.map((clash, index) => (
                    <li key={clash.key} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1 break-all">
                        {clash.thing.type === 'element' ? clash.thing.id : clash.thing.assetPath}
                      </span>
                      <select
                        className={fieldClass}
                        aria-label={`What to keep for ${clash.thing.type === 'element' ? clash.thing.id : clash.thing.assetPath}`}
                        value={choices.get(clash.key) ?? 'mine'}
                        disabled={busy}
                        data-testid={`bring-in-clash-${index}`}
                        onChange={(event) => choose(clash.key, event.target.value as AddChoice)}
                      >
                        {clash.choices.map((choice) => (
                          <option key={choice} value={choice}>
                            {CHOICE_WORDS[choice]}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Button
                disabled={add === undefined || busy}
                data-testid="bring-in-add-to-mod"
                onClick={() => {
                  if (add === undefined || busy) return;
                  const credit = found?.state === 'found' ? found.credit : undefined;
                  finish(add.add(review, choices, credit, offersNeoForge && addNeoForge));
                }}
              >
                Add to my open mod
              </Button>
              {add === undefined && <span className="text-muted text-xs">{COMING_SOON}</span>}
            </div>
          </div>
        </MoreOptions>
      )}
    </div>
  );
}
