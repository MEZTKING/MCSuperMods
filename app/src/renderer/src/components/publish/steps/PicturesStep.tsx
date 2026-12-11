/**
 * The Publish dialog's **Pictures** step (ADR 0152 D7): the icon of a new project and the gallery
 * picks, each with its title and description, the first featured. The chosen pictures show at
 * their size; the candidates are listed by where they come from, read only when chosen.
 *
 * @packageDocumentation
 */

import { useEffect, useId, useState } from 'react';
import { PICTURE_GROUPS, type PictureCandidate } from '../../../publish/pictures';
import { Button } from '../../ui/Button';
import { PUBLISH_WORDS as W } from '../publish-words';
import type { GalleryPick, PublishState } from '../use-publish';
import { inputClass, StepHeading, TextField } from './parts';

/**
 * `bytes` as a `data:` address: the window's content security policy lets pictures load from
 * `data:` and not from `blob:` (B1268 found every thumbnail blocked).
 */
function dataAddress(bytes: Uint8Array): Promise<string> {
  return new Promise((settle, fail) => {
    const reader = new FileReader();
    reader.onload = () => settle(String(reader.result));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/png' }));
  });
}

/** A chosen picture, drawn at most 160 pixels high, with its size in pixels. */
function Thumb(props: { candidate: PictureCandidate | undefined; testId: string }) {
  const { candidate } = props;
  const [url, setUrl] = useState<string | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if (candidate === undefined || typeof FileReader !== 'function') return;
    let live = true;
    candidate
      .read()
      .then(dataAddress)
      .then(
        (address) => {
          if (live) setUrl(address);
        },
        () => {},
      );
    return () => {
      live = false;
    };
  }, [candidate]);
  if (url === null) return null;
  return (
    <figure className="m-0 flex flex-col gap-0.5" data-testid={props.testId}>
      <img
        src={url}
        alt={candidate?.title ?? ''}
        className="max-h-40 self-start rounded border border-border object-contain"
        onLoad={(event) =>
          setSize({
            width: event.currentTarget.naturalWidth,
            height: event.currentTarget.naturalHeight,
          })
        }
      />
      {size !== null && (
        <figcaption className="text-muted text-xs">
          {W.pictureSize(size.width, size.height)}
        </figcaption>
      )}
    </figure>
  );
}

function Pick(props: {
  pick: GalleryPick;
  index: number;
  candidate: PictureCandidate | undefined;
  onChange(pick: GalleryPick | null): void;
}) {
  const { pick, index } = props;
  return (
    <li
      className="flex flex-col gap-1 rounded border border-border p-2"
      data-testid={`publish-gallery-${index}`}
    >
      <div className="flex items-center gap-2 text-sm">
        <span className="font-medium">{props.candidate?.title ?? pick.key}</span>
        {index === 0 && <span className="text-muted">{W.featured}</span>}
        <Button
          data-testid={`publish-gallery-remove-${index}`}
          onClick={() => props.onChange(null)}
        >
          {W.remove}
        </Button>
      </div>
      <Thumb candidate={props.candidate} testId={`publish-gallery-thumb-${index}`} />
      <TextField
        label={W.pictureTitle}
        value={pick.title}
        testId={`publish-gallery-title-${index}`}
        onChange={(title) => props.onChange({ ...pick, title })}
      />
      <TextField
        label={W.pictureDescription}
        value={pick.description}
        testId={`publish-gallery-description-${index}`}
        onChange={(description) => props.onChange({ ...pick, description })}
      />
    </li>
  );
}

export function PicturesStep(props: { state: PublishState }) {
  const { state } = props;
  const { draft, candidates, loadCandidates } = state;
  const iconId = useId();
  useEffect(() => loadCandidates(), [loadCandidates]);
  const byKey = new Map((candidates ?? []).map((entry) => [entry.key, entry]));
  const picked = new Set(draft.gallery.map((entry) => entry.key));
  const isNew = draft.where === 'new';
  const setGallery = (gallery: GalleryPick[]) => state.update({ gallery });
  return (
    <div className="flex flex-col gap-3" data-testid="publish-step-pictures">
      <StepHeading>{W.picturesHeading}</StepHeading>
      {candidates === null || (candidates.length === 0 && state.source.dialogs === undefined) ? (
        <p className="text-muted text-sm" role="status">
          {candidates === null ? W.picturesLoading : W.picturesNone}
        </p>
      ) : null}
      <section className="flex flex-col gap-1" aria-label={W.iconLabel}>
        <label htmlFor={iconId} className="font-medium text-sm">
          {W.iconLabel}
        </label>
        {isNew ? (
          <>
            <select
              id={iconId}
              className={inputClass}
              data-testid="publish-icon"
              value={draft.icon ?? ''}
              onChange={(event) => state.update({ icon: event.target.value || null })}
            >
              <option value="">{W.iconNone}</option>
              {(candidates ?? []).map((entry) => (
                <option key={entry.key} value={entry.key}>
                  {PICTURE_GROUPS[entry.from]}: {entry.title}
                </option>
              ))}
            </select>
            <span className="text-muted text-xs">{W.iconHelp}</span>
            {draft.icon !== null && (
              <Thumb candidate={byKey.get(draft.icon)} testId="publish-icon-thumb" />
            )}
          </>
        ) : (
          <p className="text-sm">{W.iconNotNew}</p>
        )}
      </section>
      <section className="flex flex-col gap-1" aria-label={W.galleryLabel}>
        <span className="font-medium text-sm">{W.galleryLabel}</span>
        <span className="text-muted text-xs">{isNew ? W.galleryHelp : W.galleryNotNew}</span>
        <ul className="m-0 flex max-h-48 list-none flex-col gap-0.5 overflow-auto p-0">
          {(candidates ?? []).map((entry) => (
            <li key={entry.key}>
              <label className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  data-testid={`publish-candidate-${entry.key}`}
                  checked={picked.has(entry.key)}
                  onChange={(event) =>
                    setGallery(
                      event.target.checked
                        ? [
                            ...draft.gallery,
                            { key: entry.key, title: entry.title, description: '' },
                          ]
                        : draft.gallery.filter((pick) => pick.key !== entry.key),
                    )
                  }
                />
                <span className="text-muted">{PICTURE_GROUPS[entry.from]}:</span> {entry.title}
              </label>
            </li>
          ))}
        </ul>
        {state.source.dialogs !== undefined && (
          <Button
            className="self-start"
            data-testid="publish-picture-computer"
            onClick={() => void state.addFromComputer()}
          >
            {W.pictureFromComputer}
          </Button>
        )}
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {draft.gallery.map((pick, index) => (
            <Pick
              key={pick.key}
              pick={pick}
              index={index}
              candidate={byKey.get(pick.key)}
              onChange={(next) =>
                setGallery(
                  next === null
                    ? draft.gallery.filter((entry) => entry.key !== pick.key)
                    : draft.gallery.map((entry) => (entry.key === pick.key ? next : entry)),
                )
              }
            />
          ))}
        </ol>
      </section>
    </div>
  );
}
