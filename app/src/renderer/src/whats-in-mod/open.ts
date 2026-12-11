/**
 * Opening **What this mod does** (ADR 0151 D8; B1248) from the sidebar's link, My things' link,
 * the palette and Bring it in: whether the page covers the editor area, and the one link both
 * places show. Tiny on purpose: it is in the window's first paint (it imports nothing but zustand
 * and React), and the page is a lazy chunk (`view.ts`).
 *
 * @packageDocumentation
 */

import { createElement } from 'react';
import { create } from 'zustand';

/** The page's name, as its links and the palette say it. */
export const WHATS_IN_MOD = 'What this mod does';

/** The page's store: open or not. */
export const useWhatsInMod = create<{ open: boolean }>(() => ({ open: false }));

/** Shows the page (the open mod's). */
export const showWhatsInMod = (): void => useWhatsInMod.setState({ open: true });

/** Hides the page. */
export const hideWhatsInMod = (): void => useWhatsInMod.setState({ open: false });

/** The link **What this mod does**; `id` is its test id. */
export const WhatsInModLink = ({ id }: { id: string }) =>
  createElement(
    'button',
    {
      type: 'button',
      'data-testid': id,
      className: 'cursor-pointer self-start text-accent text-sm hover:underline',
      onClick: showWhatsInMod,
    },
    WHATS_IN_MOD,
  );
