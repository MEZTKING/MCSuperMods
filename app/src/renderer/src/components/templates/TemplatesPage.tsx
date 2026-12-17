/**
 * Settings > **Templates** (ADR 0161 D4, D5; B1460), a lazy chunk of the Settings dialog: My
 * templates (made here, opened from a file or got from the catalogue), each with **Save as a
 * file…**, **Share it…** and **Remove**, and **Open a template…** for a file from a friend.
 *
 * Line (`settings-catalogue.ts`): `templates`. Test ids:
 * `settings-templates`, `settings-templates-none`, `settings-template-<n>` with
 * `settings-template-save-<n>`, `settings-template-share-<n>`, `settings-template-remove-<n>` and
 * `settings-template-said-<n>`, `settings-templates-open`.
 *
 * @packageDocumentation
 */

import { useCallback, useEffect, useState } from 'react';
import type { TemplateListItem, TemplatesPlatform } from '../../../../shared/templates';
import { USE_WORDS, versionWords } from '../../templates/use/words';
import { compactButtonClass } from '../ui/Button';
import { OpenTemplateCard } from './OpenTemplateCard';
import { ShareTemplate } from './ShareTemplate';

/** Main's file picker. */
const PICK = { type: 'pick' } as const;

/** Where a kept template came from, in words. */
export const SOURCE_WORDS = Object.freeze({
  'made-here': 'Made here',
  file: 'Opened from a file',
  catalogue: 'From the catalogue',
});

/** The page. */
export default function TemplatesPage(props: {
  platform: Pick<
    TemplatesPlatform,
    'list' | 'saveAsFile' | 'share' | 'remove' | 'openFile' | 'keep'
  >;
}) {
  const { platform } = props;
  const [list, setList] = useState<readonly TemplateListItem[] | null>(null);
  // The card of Open a template…, over Settings in Settings' own tree (its focus and Escape).
  const [opening, setOpening] = useState(false);
  const reload = useCallback(() => {
    void platform.list().then(setList, () => setList([]));
  }, [platform]);
  useEffect(() => {
    reload();
  }, [reload]);
  return (
    <section
      className="flex flex-col gap-2"
      data-testid="settings-templates"
      aria-label="Templates"
    >
      <h3>{USE_WORDS.templates}</h3>
      <div className="flex flex-col gap-1.5" data-setting="templates">
        <h4 className="m-0 font-semibold text-sm" data-setting-label>
          {USE_WORDS.myTemplates}
        </h4>
        {list === null ? (
          <p className="m-0 text-muted text-sm">Loading…</p>
        ) : list.length === 0 ? (
          <p className="m-0 text-muted text-sm" data-testid="settings-templates-none">
            {USE_WORDS.none}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {list.map((item, index) => (
              <li
                key={`${item.id}@${item.version}`}
                className="flex flex-col gap-1 rounded-control border border-border p-2"
                data-testid={`settings-template-${index}`}
              >
                <span className="font-medium [overflow-wrap:anywhere]">{item.manifest.title}</span>
                <span className="text-muted text-sm [overflow-wrap:anywhere]">
                  {item.manifest.description}
                </span>
                <span className="text-muted text-sm">
                  {versionWords(item.version)} · {SOURCE_WORDS[item.source]}
                </span>
                {item.recall !== null && (
                  <span className="text-sm text-warning">
                    {USE_WORDS.recalled} {item.recall.reason}
                  </span>
                )}
                <ShareTemplate
                  platform={platform}
                  template={{ id: item.id, version: item.version, title: item.manifest.title }}
                  index={index}
                  onRemoved={reload}
                />
              </li>
            ))}
          </ul>
        )}
        <div>
          <button
            type="button"
            className={compactButtonClass}
            data-testid="settings-templates-open"
            onClick={() => setOpening(true)}
          >
            {USE_WORDS.openTemplate}
          </button>
        </div>
      </div>
      {opening && (
        <OpenTemplateCard
          platform={platform}
          start={PICK}
          onClose={() => setOpening(false)}
          onKept={reload}
        />
      )}
    </section>
  );
}
