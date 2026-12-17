/**
 * A template's page in Get more's **Templates** (ADR 0161 D8; B1461): the card's words, then the
 * package downloaded from the catalogue (pinned by the signed index's SHA-256, by main) and
 * **See it**: its things drawn live in a read-only project of their own before anything is
 * added. **Keep it** puts it in My templates; **Add to my mod** keeps it and asks what it should
 * be called in the open mod, as the Add dialog's My templates do (`templates/use/add-mine.ts`), or
 * hands it to the Add dialog when Get more was opened from there. A version the catalogue
 * recalled, or the re-check found not working, is never offered; its reason is said.
 *
 * Part of the lazy Templates tab.
 *
 * @packageDocumentation
 */

import type { TemplateEntry, TemplateIndex } from '@msm/core/template';
import { lazy, type ReactNode, Suspense, useEffect, useId, useState } from 'react';
import type {
  TemplateOpened,
  TemplateRecord,
  TemplateRef,
  TemplatesPlatform,
} from '../../../../shared/templates';
import { useUiStore } from '../../store/ui-store';
import { USE_WORDS } from '../../templates/use/words';
import { TemplateCardBody } from '../templates/TemplateCardBody';
import { Button, primaryButtonClass } from '../ui/Button';
import {
  COMMUNITY_ISSUES,
  compareVersions,
  doesNotWorkWords,
  listedBedrockWords,
  listedManifest,
  type TemplateCatalogueCard,
  templateChangesBetween,
  templateChangesWords,
  templateRecalledWords,
  templateRecallOf,
  TEMPLATE_CATALOGUE_WORDS as WORDS,
} from './template-catalogue';

/** The See it chunk, loaded once a package is here. */
const SeeIt = lazy(() => import('./TemplateSeeIt'));

/** What a template's page needs of main. */
export type TemplatePagePlatform = Pick<
  TemplatesPlatform,
  'fromCatalogue' | 'openedEntries' | 'keep' | 'cataloguePicture'
>;

/** Adds a kept template to the open mod under a name; resolves with the sentences to show. */
export type AddKeptTemplate = (ref: TemplateRef, name: string) => Promise<readonly string[]>;

/** The window's adding: My templates' own (`templates/use/add-mine.ts`), loaded when asked. */
export const addToOpenMod: AddKeptTemplate = async (ref, name) => {
  const { addMyTemplate, windowAddDeps } = await import('../../templates/use/add-mine');
  const deps = windowAddDeps();
  if (deps === null) throw new Error(WORDS.openModFirst);
  const result = await addMyTemplate({ ref, name }, deps);
  const store = useUiStore.getState();
  const first = result.added[0];
  if (first !== undefined) store.navigateTo({ id: first.id as never, kind: first.kind }, null);
  store.setMessage({ kind: 'info', text: result.sentences.join('\n') });
  return result.sentences;
};

/** A plugin a template needs that this MCSuperMods does not have, and whether it is listed. */
export interface NeededPlugin {
  readonly id: string;
  readonly name: string;
  readonly listed: boolean;
}

/** Props of {@link TemplatePage}. */
export interface TemplatePageProps {
  readonly card: TemplateCatalogueCard;
  readonly index: TemplateIndex;
  readonly platform: TemplatePagePlatform;
  /** Offline or not open: nothing is downloaded. */
  readonly offline: boolean;
  /** The card's picture as base64, when the card had it. */
  readonly picture: string | null;
  /** The plugins it needs that are not installed. */
  readonly missing: readonly NeededPlugin[];
  /** Get it on a needed plugin; without it there is no Get it. */
  onGetPlugin?: (id: string) => void;
  onBack(): void;
  /** After Keep it (My templates changed). */
  onKept(record: TemplateRecord): void;
  /**
   * Opened from the Add dialog: **Add to my mod** keeps it and hands it to that dialog's name
   * question. Without it the page asks for the name itself.
   */
  onAddToMod?: (record: TemplateRecord) => void;
  /** Adds it under a name (default {@link addToOpenMod}). */
  readonly add?: AddKeptTemplate;
  /** Whether a mod is open (default: the window's). */
  readonly modOpen?: boolean;
  /** See it's milliseconds from the package's arrival to the drawing (tests, the e2e). */
  readonly onSeeItDrawn?: (ms: number) => void;
  /** Test hook passed to See it. */
  readonly webgl?: boolean;
}

type Download =
  | { readonly step: 'none' }
  | { readonly step: 'getting' }
  | { readonly step: 'refused'; readonly message: string }
  | {
      readonly step: 'ready';
      readonly opened: TemplateOpened;
      readonly entries: readonly TemplateEntry[];
    };

const errorText = (problem: unknown): string =>
  problem instanceof Error ? problem.message : String(problem);

function Part(props: { title: string; testId: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5" data-testid={props.testId}>
      <h5 className="m-0 font-semibold text-xs">{props.title}</h5>
      {props.children}
    </div>
  );
}

/** One template's page. */
export function TemplatePage(props: TemplatePageProps) {
  const { card, platform, index } = props;
  const { template } = card;
  const offered = card.offered;
  const storeOpen = useUiStore((state) => state.snapshot?.project != null);
  const modOpen = props.modOpen ?? storeOpen;
  const nameId = useId();
  const [download, setDownload] = useState<Download>({ step: 'none' });
  const [kept, setKept] = useState<TemplateRecord | null>(null);
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ms, setMs] = useState<number | null>(null);

  const offeredVersion = offered?.version ?? null;
  useEffect(() => {
    if (offeredVersion === null || props.offline) {
      setDownload({ step: 'none' });
      return;
    }
    let live = true;
    setDownload({ step: 'getting' });
    void (async () => {
      try {
        const got = await platform.fromCatalogue({ id: template.id, version: offeredVersion });
        if (!got.ok) {
          if (live) setDownload({ step: 'refused', message: got.message });
          return;
        }
        const read = await platform.openedEntries({ handle: got.opened.handle });
        if (!live) return;
        if (!read.ok) setDownload({ step: 'refused', message: read.message });
        else setDownload({ step: 'ready', opened: got.opened, entries: read.entries });
      } catch (problem) {
        if (live) setDownload({ step: 'refused', message: errorText(problem) });
      }
    })();
    return () => {
      live = false;
    };
  }, [platform, template.id, offeredVersion, props.offline]);

  const ready = download.step === 'ready' ? download : null;
  const alreadyKept = ready?.opened.kept === true;

  /** Keeps the opened package once; resolves with its record, or `null` when it was refused. */
  const keep = async (): Promise<TemplateRecord | null> => {
    if (kept !== null) return kept;
    if (ready === null) return null;
    const answer = await platform.keep({ handle: ready.opened.handle });
    if (!answer.ok) {
      setError(answer.message);
      return null;
    }
    setKept(answer.record);
    props.onKept(answer.record);
    return answer.record;
  };

  const run = async (task: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (problem) {
      setError(errorText(problem));
    }
    setBusy(false);
  };

  const keepIt = () =>
    run(async () => {
      await keep();
    });

  const addToMod = () =>
    run(async () => {
      const record = await keep();
      if (record === null) return;
      if (props.onAddToMod !== undefined) props.onAddToMod(record);
      else setAsking(true);
    });

  const addNamed = () =>
    run(async () => {
      if (kept === null) return;
      if (name.trim() === '') throw new Error(USE_WORDS.nameNeeded);
      const sentences = await (props.add ?? addToOpenMod)(
        { id: kept.id, version: kept.version },
        name,
      );
      setSaid(sentences);
      setAsking(false);
    });

  const shown = card.shown;
  const changes =
    card.state === 'update' && card.kept !== null && offered !== null
      ? templateChangesBetween(template, card.kept, offered.version)
      : [];
  return (
    <section
      className="flex min-w-0 flex-col gap-2"
      aria-label={template.title}
      data-testid={`get-more-template-page-${template.id}`}
      data-state={card.state}
    >
      <div>
        <Button data-testid="get-more-templates-back" onClick={props.onBack}>
          {WORDS.allTemplates}
        </Button>
      </div>
      {shown !== null && (
        <TemplateCardBody
          manifest={listedManifest(template, shown)}
          picture={props.picture ?? ready?.opened.picture ?? null}
          testId="get-more-template-page-card"
        />
      )}
      {shown !== null && listedBedrockWords(shown) !== null && (
        <p className="m-0 text-sm" data-testid="get-more-template-page-bedrock">
          {listedBedrockWords(shown)}
        </p>
      )}
      {props.missing.map((plugin) => (
        <p
          key={plugin.id}
          className="m-0 flex flex-wrap items-center gap-1.5 text-sm"
          data-testid={`get-more-template-needs-${plugin.id}`}
        >
          {`It needs the plugin ${plugin.name}, which you do not have yet.`}
          {plugin.listed && props.onGetPlugin !== undefined && (
            <Button
              data-testid={`get-more-template-needs-${plugin.id}-get`}
              onClick={() => props.onGetPlugin?.(plugin.id)}
            >
              {WORDS.getIt}
            </Button>
          )}
        </p>
      ))}
      {card.state === 'recalled' && (
        <p className="m-0 text-sm text-error" data-testid="get-more-template-recalled">
          {templateRecalledWords(card.recalledWhy ?? '')}
        </p>
      )}
      {card.notWorking !== null && (
        <p className="m-0 text-sm text-error" data-testid="get-more-template-not-working">
          {doesNotWorkWords(card.notWorking)}
        </p>
      )}
      {changes.length > 0 && card.kept !== null && (
        <Part title={templateChangesWords(card.kept)} testId="get-more-template-changes">
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {changes.map((version) => (
              <li key={version.version} className="text-sm">
                <span className="font-medium">{version.version}</span>{' '}
                <span className="whitespace-pre-line">{version.changelog}</span>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {offered !== null && (
        <Part title={WORDS.seeIt} testId="get-more-template-see-it">
          {download.step === 'getting' && (
            <p className="m-0 text-muted text-sm" data-testid="get-more-template-getting">
              {WORDS.getting}
            </p>
          )}
          {download.step === 'refused' && (
            <p
              role="alert"
              className="m-0 text-error text-sm"
              data-testid="get-more-template-refused"
            >
              {download.message}
            </p>
          )}
          {ready !== null && (
            <div className="flex min-w-0 flex-col gap-1" data-ms={ms ?? undefined}>
              <p className="m-0 text-muted text-xs">{WORDS.seeItIntro}</p>
              <Suspense fallback={<p className="m-0 text-muted text-sm">{WORDS.getting}</p>}>
                <SeeIt
                  entries={ready.entries}
                  onDrawn={(drawn) => {
                    setMs(Math.round(drawn));
                    props.onSeeItDrawn?.(drawn);
                  }}
                  {...(props.webgl === undefined ? {} : { webgl: props.webgl })}
                />
              </Suspense>
            </div>
          )}
        </Part>
      )}
      {ready !== null && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            className={primaryButtonClass}
            data-testid="get-more-template-add"
            disabled={busy || !modOpen}
            onClick={() => void addToMod()}
          >
            {WORDS.addToMyMod}
          </Button>
          <Button
            data-testid="get-more-template-keep"
            disabled={busy || kept !== null || alreadyKept}
            onClick={() => void keepIt()}
          >
            {WORDS.keepIt}
          </Button>
          {!modOpen && (
            <span className="text-muted text-xs" data-testid="get-more-template-no-mod">
              {WORDS.openModFirst}
            </span>
          )}
        </div>
      )}
      {(kept !== null || alreadyKept) && !asking && said.length === 0 && (
        <p className="m-0 text-sm" role="status" data-testid="get-more-template-kept">
          {kept !== null ? WORDS.keptNow : WORDS.keptAlready}
        </p>
      )}
      {asking && (
        // Not a form: Get more sits inside Settings' own, and a form inside a form submits the
        // outer one.
        <div
          className="flex flex-wrap items-end gap-1.5"
          data-testid="get-more-template-name-question"
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <label htmlFor={nameId} className="text-sm">
              {WORDS.nameQuestion}
            </label>
            <input
              id={nameId}
              data-testid="get-more-template-name"
              className="rounded border border-border bg-bg px-1.5 py-0.5 text-sm"
              value={name}
              placeholder={WORDS.namePlaceholder}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                void addNamed();
              }}
            />
          </span>
          <Button
            data-testid="get-more-template-name-add"
            disabled={busy}
            onClick={() => void addNamed()}
          >
            {busy ? WORDS.adding : WORDS.add}
          </Button>
        </div>
      )}
      {said.length > 0 && (
        <div role="status" data-testid="get-more-template-added">
          {said.map((line) => (
            <p key={line} className="m-0 text-sm">
              {line}
            </p>
          ))}
        </div>
      )}
      {error !== null && (
        <p role="alert" className="m-0 text-error text-sm" data-testid="get-more-template-error">
          {error}
        </p>
      )}
      <Part title={WORDS.versions} testId="get-more-template-versions">
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {[...template.versions]
            .sort((a, b) => compareVersions(b.version, a.version))
            .map((version) => {
              const recalled = templateRecallOf(index, template.id, version.version);
              return (
                <li key={version.version} className="text-sm" data-version={version.version}>
                  <span className="font-medium">{version.version}</span>
                  <span className="text-muted text-xs"> {version.date}</span>
                  {recalled !== undefined && (
                    <span className="text-error text-xs">
                      {' '}
                      {templateRecalledWords(recalled.reason)}
                    </span>
                  )}
                  {recalled === undefined && version.checked?.works === false && (
                    <span className="text-muted text-xs">
                      {' '}
                      {doesNotWorkWords(version.checked.msm)}
                    </span>
                  )}
                  <p className="m-0 whitespace-pre-line text-xs">{version.changelog}</p>
                </li>
              );
            })}
        </ul>
      </Part>
      <p className="m-0 flex flex-wrap gap-3 text-sm">
        {template.talk !== undefined && (
          <a
            href={template.talk}
            target="_blank"
            rel="noreferrer"
            data-testid="get-more-template-talk"
          >
            {WORDS.talkAboutIt}
          </a>
        )}
        <a
          href={`${COMMUNITY_ISSUES}/new?title=${encodeURIComponent(
            `Problem with the template ${template.id}${shown === null ? '' : ` ${shown.version}`}`,
          )}`}
          target="_blank"
          rel="noreferrer"
          data-testid="get-more-template-report"
        >
          {WORDS.report}
        </a>
      </p>
    </section>
  );
}
