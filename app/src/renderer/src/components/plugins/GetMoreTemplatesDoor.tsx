/**
 * The door of the Add dialog's **Get more templates…** (B1461): a tiny chunk that loads the
 * dialog (`GetMoreTemplatesDialog.tsx`), so the list of chunks the dialog needs stays out of the
 * Add dialog, which is in the first paint.
 *
 * @packageDocumentation
 */

import { type ComponentProps, lazy, Suspense } from 'react';
import type GetMoreTemplatesDialog from './GetMoreTemplatesDialog';

const Dialog = lazy(() => import('./GetMoreTemplatesDialog'));

/** Get more's Templates over the Add dialog, once loaded. */
export default function GetMoreTemplatesDoor(props: ComponentProps<typeof GetMoreTemplatesDialog>) {
  return (
    <Suspense fallback={null}>
      <Dialog {...props} />
    </Suspense>
  );
}
