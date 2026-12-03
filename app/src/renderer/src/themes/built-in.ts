/**
 * The built-in look's colours (B848), as `styles.css` sets them: the Looks section draws its
 * preview strips from these, and `app/test/themes/` checks that both agree and pass the same
 * contrast check as a plugin's theme.
 *
 * @packageDocumentation
 */

import type { ThemeColours } from '@msm/plugin-api';

/** The built-in look in light and dark colours. */
export const BUILT_IN_LOOK: Readonly<{ light: ThemeColours; dark: ThemeColours }> = Object.freeze({
  light: Object.freeze({
    bg: '#f6f6f4',
    panel: '#ffffff',
    border: '#d4d4d0',
    text: '#1d1d1b',
    muted: '#6a6a66',
    accent: '#2f6f4e',
    error: '#b3261e',
    warning: '#8a5a00',
  }),
  dark: Object.freeze({
    bg: '#1b1c1a',
    panel: '#242522',
    border: '#3a3b37',
    text: '#e6e6e1',
    muted: '#9a9a94',
    accent: '#7fc4a0',
    error: '#f2948c',
    warning: '#e8c06a',
  }),
});
