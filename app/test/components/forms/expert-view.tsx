/**
 * Test helper: the expert view of the schema form (ADR 0148 D2), as inside an open More options
 * or Every setting, where every label is the schema's own key. The form tests written before
 * D2 render in it, so their meaning is unchanged; `plain-labels.test.tsx` tests the plain view.
 */
import type { ReactNode } from 'react';
import { PlainContext } from '../../../src/renderer/src/components/ui/MoreOptions';

export function ExpertView({ children }: { children: ReactNode }) {
  return <PlainContext.Provider value={false}>{children}</PlainContext.Provider>;
}
