/**
 * The page **What this mod does** as the window loads it (B1248): a small component over the
 * page's own lazy chunk. The window's first paint lists the files of each chunk it may load;
 * loading the page through this module keeps that list to this one small file, and the page's
 * own list goes in here.
 *
 * The window loads this module lazily too, so its default export is a plain component that
 * renders the page's lazy one: a lazy component whose module gives another lazy component is
 * refused by React, which left the window blank (B1254).
 *
 * @packageDocumentation
 */

import { createElement, lazy } from 'react';
import type { WhatThisModDoesProps } from './WhatThisModDoes';

const Page = lazy(() => import('./WhatThisModDoes'));

/** The page, read from its own chunk when first shown. */
export default function WhatThisModDoesView(props: WhatThisModDoesProps) {
  return createElement(Page, props);
}
