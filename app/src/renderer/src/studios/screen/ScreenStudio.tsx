/**
 * The Screen Studio of `msm:screen` (ADR 0142 D14), a stub until B1010 fills this folder: it
 * shows the schema form, so a screen is editable meanwhile. Loaded with `React.lazy` from
 * `studios/blocks-items/studios.tsx`, so it is a chunk of its own.
 *
 * @packageDocumentation
 */

import type { StudioProps } from '../types';

/** The stub Screen Studio: the schema form until B1010. */
export default function ScreenStudio(props: StudioProps) {
  return <div data-testid="screen-studio">{props.form}</div>;
}
