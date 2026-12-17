/**
 * A kept template's actions in Settings > **Templates** (ADR 0161 D4, D5; B1460): **Save as a
 * file…** (a `.msmtemplate` where the user chooses), **Share it…** (main writes
 * `<id>-<version>.zip` and opens the community repository's form **Share a template** with the
 * title, sentence and licence in the address; the window says what to do next and MCSuperMods
 * makes no request and holds no token) and **Remove**.
 *
 * @packageDocumentation
 */

import { useState } from 'react';
import type { TemplateRef, TemplatesPlatform } from '../../../../shared/templates';
import { savedAsWords, sharedWords, USE_WORDS } from '../../templates/use/words';
import { compactButtonClass } from '../ui/Button';

/** One template's buttons and what the last one said. */
export function ShareTemplate(props: {
  platform: Pick<TemplatesPlatform, 'saveAsFile' | 'share' | 'remove'>;
  template: TemplateRef & { readonly title: string };
  /** Its position in the list, for the test ids. */
  index: number;
  /** After **Remove**. */
  onRemoved(): void;
}) {
  const { platform, template, index } = props;
  const ref: TemplateRef = { id: template.id, version: template.version };
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<{ text: string; error: boolean } | null>) => {
    setBusy(true);
    try {
      setSaid(await work());
    } catch (problem) {
      setSaid({ text: problem instanceof Error ? problem.message : String(problem), error: true });
    } finally {
      setBusy(false);
    }
  };
  const answered = (
    answer: { ok: true; path: string } | { ok: false; code: string; message: string },
    text: (path: string) => string,
  ) =>
    answer.ok
      ? { text: text(answer.path), error: false }
      : answer.code === 'cancelled'
        ? null
        : { text: answer.message, error: true };
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={compactButtonClass}
          disabled={busy}
          data-testid={`settings-template-save-${index}`}
          aria-label={`${USE_WORDS.saveAsFile} ${template.title}`}
          onClick={() =>
            void run(async () => answered(await platform.saveAsFile(ref), savedAsWords))
          }
        >
          {USE_WORDS.saveAsFile}
        </button>
        <button
          type="button"
          className={compactButtonClass}
          disabled={busy}
          data-testid={`settings-template-share-${index}`}
          aria-label={`${USE_WORDS.shareIt} ${template.title}`}
          onClick={() => void run(async () => answered(await platform.share(ref), sharedWords))}
        >
          {USE_WORDS.shareIt}
        </button>
        <button
          type="button"
          className={compactButtonClass}
          disabled={busy}
          data-testid={`settings-template-remove-${index}`}
          aria-label={`${USE_WORDS.remove} ${template.title}`}
          onClick={() =>
            void run(async () => {
              await platform.remove(ref);
              props.onRemoved();
              return null;
            })
          }
        >
          {USE_WORDS.remove}
        </button>
      </div>
      {said !== null && (
        <p
          className={`m-0 text-sm [overflow-wrap:anywhere] ${said.error ? 'text-error' : ''}`}
          role={said.error ? 'alert' : 'status'}
          data-testid={`settings-template-said-${index}`}
        >
          {said.text}
        </p>
      )}
    </div>
  );
}
