/**
 * The page **What this mod does** as the window loads it (B1248): a lazy component over the page's
 * own chunk. The window's first paint lists the files of each chunk it may load; loading the page
 * through this module keeps that list to this one small file, and the page's own list goes in
 * here.
 *
 * @packageDocumentation
 */

import { lazy } from 'react';

export default lazy(() => import('./WhatThisModDoes'));
