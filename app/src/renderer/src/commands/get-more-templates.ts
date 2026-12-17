/**
 * The palette's **Get more templates…** (ADR 0161 D8, D13; B1463), loaded when chosen so the
 * window's first paint carries only the door: Settings opens at Get more on its **Templates** tab
 * once the catalogue is open (Get more is shown only then, B754); until then the sentence says
 * so. The kept index is read with `refresh: 'never'`, so choosing it makes no request.
 *
 * @packageDocumentation
 */

import type { TemplatesPlatform } from '../../../shared/templates';
import { requestGetMoreTemplates } from '../components/plugins/get-more-request';

/** What the palette says while the catalogue is not open. */
export const CATALOGUE_NOT_OPEN = 'The catalogue is not open yet.';

/**
 * Opens Get more's Templates, or says the catalogue is not open yet.
 *
 * @param platform - Main's templates.
 * @param openSettings - The window's Settings opener, at a focus and a setting.
 * @param say - The window's message line.
 */
export async function openGetMoreTemplates(
  platform: Pick<TemplatesPlatform, 'catalogue'>,
  openSettings: (focus: undefined, setting: string) => void,
  say: (message: { kind: 'info'; text: string }) => void,
): Promise<void> {
  const view = await platform.catalogue({ refresh: 'never' }).catch(() => null);
  if (view === null || !view.open) {
    say({ kind: 'info', text: CATALOGUE_NOT_OPEN });
    return;
  }
  requestGetMoreTemplates();
  openSettings(undefined, 'plugins-get-more');
}
