/**
 * **Save as a template…** (ADR 0161 D4, D7; B1459), a lazy dialog: the title, one sentence, a
 * category, the licence in words (CC BY 4.0 by default), who made it, the tick "The pictures and
 * sounds are my own, not Minecraft's", the things the chosen ones use (each with its tick and
 * sentence), what goes in the template with each thing's live view, and **Save**, which checks
 * the template on each of the mod's versions and keeps it in My templates, or says in words why
 * it did not.
 *
 * @packageDocumentation
 */

import type { Element, ElementRef, Project, Reference } from '@msm/core';
import type { TemplateLicence } from '@msm/core/template';
import type { Plugin } from '@msm/plugin-api';
import { lazy, Suspense, useId, useMemo, useRef, useState } from 'react';
import type { PlatformAdapter } from '../../../../shared/platform';
import type { VanillaAssetReader } from '../../preview/model-chain';
import { displayNameOf } from '../../session/plain-problems';
import { type GatherOffer, gatherTemplate, refKey } from '../../templates/gather';
import {
  firstForm,
  firstTicks,
  LICENCE_ORDER,
  LICENCE_WORDS,
  SAVE_TEMPLATE_WORDS,
  type SaveTemplateForm,
  savedWords,
  TEMPLATE_CATEGORIES,
} from '../../templates/save/model';
import type { SaveTemplateSession } from '../../templates/save/ports';
import type { SaveTemplatePorts, SaveTemplateResult } from '../../templates/save/run';
import { fieldClass, Modal } from '../NewElementDialog';

const BundleLiveView = lazy(() => import('../../liveviews/BundleLiveView'));

/** Props of {@link SaveTemplateDialog}. */
export interface SaveTemplateDialogProps {
  readonly project: Project;
  /** The things the user chose (one, or the picked rows). */
  readonly chosen: readonly ElementRef[];
  readonly session: SaveTemplateSession;
  /**
   * Main's My templates (`templates`; without it the dialog says templates cannot be kept here),
   * Export for Bedrock's plan and the app's version.
   */
  readonly bridge: Pick<PlatformAdapter, 'templates' | 'bedrockExport' | 'app'>;
  /** The plugins the mod lowers with (the check lowers the template as the export does). */
  readonly plugins: readonly Plugin[];
  /** Every reference in a project in memory (the session's index rebuilt on it). */
  references(project: Project): Promise<readonly Reference[]>;
  /** Minecraft's pictures for the live views, when the Minecraft folder is set up. */
  readonly vanillaAssets?: VanillaAssetReader | null;
  /** Ports to use instead of the session's (tests). */
  readonly ports?: SaveTemplatePorts;
  /** Opens the Minecraft folder settings (from a live view). */
  onSetup?(): void;
  /** Called after a save with its result. */
  onSaved?(result: Extract<SaveTemplateResult, { ok: true }>): void;
  onClose(): void;
}

const findElement = (project: Project, ref: ElementRef): Element | undefined =>
  project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.id === ref.id && element.kind === ref.kind);

/** The Save dialog. */
export default function SaveTemplateDialog(props: SaveTemplateDialogProps) {
  const { project, chosen } = props;
  const chosenElements = useMemo(
    () => chosen.flatMap((ref) => findElement(project, ref) ?? []),
    [project, chosen],
  );
  const [form, setForm] = useState<SaveTemplateForm>(() => firstForm(project, chosenElements));
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => firstTicks(project, chosen));
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<readonly string[]>([]);
  const [saved, setSaved] = useState<Extract<SaveTemplateResult, { ok: true }> | null>(null);
  const gathering = useMemo(
    () => gatherTemplate(project, chosen, ticked),
    [project, chosen, ticked],
  );
  // Every tick offered so far, so a thing taken by its tick keeps its line to be unticked.
  const seen = useRef(new Map<string, GatherOffer>());
  for (const offer of gathering.offers) {
    if (!seen.current.has(refKey(offer.element))) seen.current.set(refKey(offer.element), offer);
  }
  const offered = new Set(gathering.offers.map((offer) => refKey(offer.element)));
  const ticks = [...seen.current.entries()].filter(([key]) => offered.has(key) || ticked.has(key));
  const [shown, setShown] = useState<string | null>(null);
  const shownElement =
    gathering.elements.find((element) => refKey(element) === shown) ?? gathering.elements[0];
  const readProject = useMemo(
    () => async (path: string) => {
      const match = /^assets\/([^/]+)\/(.+)$/.exec(path);
      if (match === null) return null;
      return props.session.readAsset(match[1] as string, match[2] as string).catch(() => null);
    },
    [props.session],
  );
  const mcVersion = project.targets[0] === undefined ? null : props.session.target.mcVersion;

  const ids = {
    title: useId(),
    description: useId(),
    category: useId(),
    author: useId(),
    licence: useId(),
  };
  const set = <K extends keyof SaveTemplateForm>(key: K, value: SaveTemplateForm[K]) => {
    setForm((now) => ({ ...now, [key]: value }));
    setRefused([]);
  };

  const save = (): void => {
    if (saved !== null) {
      props.onClose();
      return;
    }
    const { templates, bedrockExport, app } = props.bridge;
    if (templates === undefined && props.ports === undefined) {
      setRefused([SAVE_TEMPLATE_WORDS.noStore]);
      return;
    }
    setBusy(true);
    setRefused([]);
    // The save and its ports load when first pressed (their own chunk).
    Promise.all([import('../../templates/save/run'), import('../../templates/save/ports')])
      .then(([run, ports]) =>
        run.saveAsTemplate(
          { project, chosen, ticked, form },
          props.ports ??
            ports.sessionSavePorts(project, props.session, {
              templates: templates as NonNullable<typeof templates>,
              plugins: props.plugins,
              references: props.references,
              bedrockExport,
              appVersion: () => app.info().then((info) => info.version),
            }),
        ),
      )
      .then(
        (result) => {
          if (result.ok) {
            setSaved(result);
            props.onSaved?.(result);
          } else setRefused(result.sentences);
        },
        (error: unknown) => setRefused([error instanceof Error ? error.message : String(error)]),
      )
      .finally(() => setBusy(false));
  };

  return (
    <Modal
      title={SAVE_TEMPLATE_WORDS.title}
      error={null}
      testId="save-template"
      size="medium"
      busy={busy}
      submitLabel={saved === null ? SAVE_TEMPLATE_WORDS.save : SAVE_TEMPLATE_WORDS.close}
      onCancel={props.onClose}
      onSubmit={save}
    >
      {saved !== null ? (
        <div role="status" data-testid="save-template-saved" className="flex flex-col gap-1">
          <p>{savedWords(saved.record.manifest.title, saved.record.version)}</p>
          <p className="text-sm text-muted">Works on: {saved.worksOn}</p>
          {saved.bedrock !== null && <p className="text-sm text-muted">{saved.bedrock}</p>}
        </div>
      ) : (
        <>
          <p className="text-sm">{SAVE_TEMPLATE_WORDS.intro}</p>
          <label htmlFor={ids.title}>Title</label>
          <input
            id={ids.title}
            data-testid="save-template-title"
            className={fieldClass}
            value={form.title}
            maxLength={80}
            onChange={(event) => set('title', event.target.value)}
          />
          <label htmlFor={ids.description}>In one sentence, what is it?</label>
          <input
            id={ids.description}
            data-testid="save-template-description"
            className={fieldClass}
            value={form.description}
            maxLength={200}
            onChange={(event) => set('description', event.target.value)}
          />
          <label htmlFor={ids.category}>Category</label>
          <select
            id={ids.category}
            data-testid="save-template-category"
            className={fieldClass}
            value={form.category}
            onChange={(event) => set('category', event.target.value)}
          >
            {TEMPLATE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <label htmlFor={ids.author}>Made by</label>
          <input
            id={ids.author}
            data-testid="save-template-author"
            className={fieldClass}
            value={form.author}
            maxLength={200}
            onChange={(event) => set('author', event.target.value)}
          />
          <fieldset className="flex flex-col gap-1" data-testid="save-template-licence">
            <legend id={ids.licence}>Licence</legend>
            {LICENCE_ORDER.map((licence: TemplateLicence) => (
              <label key={licence} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="save-template-licence"
                  value={licence}
                  data-testid={`save-template-licence-${licence}`}
                  checked={form.licence === licence}
                  onChange={() => set('licence', licence)}
                />
                <span>
                  <span className="font-semibold">{LICENCE_WORDS[licence].name}</span>:{' '}
                  {LICENCE_WORDS[licence].sentence}
                </span>
              </label>
            ))}
          </fieldset>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              data-testid="save-template-own"
              checked={form.own}
              onChange={(event) => set('own', event.target.checked)}
            />
            <span>{SAVE_TEMPLATE_WORDS.own}</span>
          </label>
          {ticks.length > 0 && (
            <fieldset className="flex flex-col gap-1" data-testid="save-template-needed">
              <legend className="font-semibold">{SAVE_TEMPLATE_WORDS.needed}</legend>
              {ticks.map(([key, offer]) => (
                <label key={key} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    data-testid={`save-template-tick-${offer.element.id}`}
                    checked={ticked.has(key)}
                    onChange={(event) => {
                      const next = new Set(ticked);
                      if (event.target.checked) next.add(key);
                      else next.delete(key);
                      setTicked(next);
                      setRefused([]);
                    }}
                  />
                  <span>{offer.sentence}</span>
                </label>
              ))}
            </fieldset>
          )}
          <section className="flex flex-col gap-1" aria-label={SAVE_TEMPLATE_WORDS.gathered}>
            <h3 className="font-semibold">{SAVE_TEMPLATE_WORDS.gathered}</h3>
            <ul className="flex flex-wrap gap-1" data-testid="save-template-things">
              {gathering.elements.map((element) => (
                <li key={refKey(element)}>
                  <button
                    type="button"
                    className={`rounded border px-2 py-0.5 text-sm ${
                      element === shownElement ? 'border-accent bg-bg' : 'border-border'
                    }`}
                    aria-pressed={element === shownElement}
                    data-testid={`save-template-thing-${element.id}`}
                    onClick={() => setShown(refKey(element))}
                  >
                    {displayNameOf(element)}
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted" data-testid="save-template-files">
              {SAVE_TEMPLATE_WORDS.files}:{' '}
              {gathering.assets.length === 0
                ? SAVE_TEMPLATE_WORDS.noFiles
                : gathering.assets.map((asset) => asset.path).join(', ')}
            </p>
            {shownElement !== undefined && (
              <div
                className="min-h-40 rounded border border-border"
                data-testid="save-template-view"
              >
                <Suspense fallback={<p className="p-2 text-sm text-muted">Loading…</p>}>
                  <BundleLiveView
                    project={project}
                    element={shownElement}
                    vanillaAssets={props.vanillaAssets ?? null}
                    mcVersion={mcVersion}
                    readProject={readProject}
                    onSetup={() => props.onSetup?.()}
                  />
                </Suspense>
              </div>
            )}
          </section>
          {busy && (
            <p role="status" className="text-sm text-muted">
              {SAVE_TEMPLATE_WORDS.checking}
            </p>
          )}
          {refused.length > 0 && (
            <div role="alert" data-testid="save-template-refused" className="text-error">
              <p>{SAVE_TEMPLATE_WORDS.refused}</p>
              <ul className="list-disc pl-5">
                {refused.map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
