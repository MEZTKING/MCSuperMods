/**
 * The Add dialog's **Get more templates…** (ADR 0161 D8; B1461): Get more's **Templates** over
 * the Add dialog (the Plugins tab stays in Settings > Plugins, where a plugin's question opens).
 * **Add to my mod** keeps the template and hands it back to the Add dialog, chosen under **My
 * templates**, where its Name is asked as for any template; **Keep it** only keeps it. A lazy
 * chunk, loaded through `GetMoreTemplatesDoor.tsx` when the button is pressed.
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import type { CatalogueIndex, PluginsPlatform } from '../../../../shared/platform';
import type { TemplateRecord } from '../../../../shared/templates';
import { Modal } from '../NewElementDialog';
import TemplatesTab, { type TemplatesTabPlatform } from './TemplateCard';

/** The dialog's words. */
export const GET_MORE_TEMPLATES_WORDS = Object.freeze({
  door: 'Get more templates…',
  title: 'Get more templates',
  close: 'Close',
  notHere: 'Get more needs the templates service, which this window does not have.',
});

/** Get more's Templates over the Add dialog. */
export default function GetMoreTemplatesDialog(props: {
  /** Main's templates (default the window's). */
  templates?: TemplatesTabPlatform | null;
  onClose(): void;
  /** Add to my mod: the kept template, for the Add dialog to choose. */
  onAddToMod(record: TemplateRecord): void;
}) {
  const msm = (
    globalThis as {
      msm?: { templates?: TemplatesTabPlatform; plugins?: PluginsPlatform };
    }
  ).msm;
  const templates = props.templates === undefined ? (msm?.templates ?? null) : props.templates;
  // The plugins installed and the plugins' kept index (no request), so Needs names only the
  // ones missing.
  const [installed, setInstalled] = useState<ReadonlySet<string>>(new Set());
  const [pluginIndex, setPluginIndex] = useState<CatalogueIndex | null>(null);
  useEffect(() => {
    const plugins = msm?.plugins;
    let live = true;
    plugins?.state?.().then(
      (answer) => {
        if (live) setInstalled(new Set(answer.plugins.map((plugin) => plugin.id)));
      },
      () => undefined,
    );
    plugins?.catalogue?.('never').then(
      (view) => {
        if (live) setPluginIndex(view.index);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [msm]);
  // React sends a portal's events up its own tree: a submit in this dialog (its Close, a press of
  // Enter in a field) would reach the Add dialog's form around it and create a thing there.
  return (
    <div className="contents" onSubmit={(event) => event.stopPropagation()}>
      <Modal
        title={GET_MORE_TEMPLATES_WORDS.title}
        error={null}
        size="wide"
        testId="get-more-templates-dialog"
        submitLabel={GET_MORE_TEMPLATES_WORDS.close}
        onCancel={props.onClose}
        onSubmit={props.onClose}
      >
        {templates === null ? (
          <p className="m-0 text-muted text-sm">{GET_MORE_TEMPLATES_WORDS.notHere}</p>
        ) : (
          <TemplatesTab
            platform={templates}
            pluginIndex={pluginIndex}
            installedPlugins={installed}
            onAddToMod={props.onAddToMod}
          />
        )}
      </Modal>
    </div>
  );
}
