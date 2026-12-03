/**
 * Where a plugin's dialog is mounted (B852): nothing until one of the plugins' commands opened
 * one (`studios/plugin/view-data.ts`), then the dialog from a chunk of its own. Mounted by
 * `main.tsx` beside the app, from a chunk of its own.
 *
 * @packageDocumentation
 */

import { lazy, Suspense } from 'react';
import { closePluginDialog } from '../../studios/plugin/plugin-views';
import { usePluginViews } from '../../studios/plugin/use-plugin-views';

const PluginDialog = lazy(() => import('./PluginDialog'));

/** The open plugin dialog, if any. */
export default function PluginDialogHost() {
  const { dialog } = usePluginViews();
  if (dialog === null) return null;
  return (
    <Suspense fallback={null}>
      <PluginDialog
        key={`${dialog.pluginId}:${dialog.id}`}
        view={dialog}
        onClose={closePluginDialog}
      />
    </Suspense>
  );
}
