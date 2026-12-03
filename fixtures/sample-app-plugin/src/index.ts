/**
 * `sample.welcome`, the Welcome kit: the sample app plugin of MCSuperMods and the docs' running
 * example (ADR 0137). Its content is one kind, `sample:welcome` (a bold title and lines every
 * player reads in the chat when the world loads); around it the plugin uses all fifteen app
 * points and each of the nine permissions once.
 *
 * | Point | Where |
 * |---|---|
 * | `commands` | `src/points/commands.ts` |
 * | `shortcuts`, `homeRows`, `themes` | `data.json` (Tier 1 data, read before any code runs) |
 * | `settingsPages` | `src/points/settings-pages.ts` |
 * | `studioLayouts`, `studioSections` | `src/points/studio.ts` |
 * | `views` | `src/points/views.ts` |
 * | `liveViews` | `src/points/live-views.ts` |
 * | `fixes` | `src/points/fixes.ts` |
 * | `aiTools` | `src/points/ai-tools.ts` |
 * | `tryItTools` | `src/points/try-it.ts` |
 * | `exportSteps` | `src/points/export-steps.ts` |
 * | `hooks` | `src/points/hooks.ts` |
 * | `text` | `locales/de.json` (its words in German) |
 *
 * Like every plugin it imports nothing but `@msm/plugin-api`; `msm-plugin build` bundles it into
 * `dist/main.js`, which the app runs in a sandboxed worker with no Node, DOM, network or storage
 * of its own: everything it reaches goes through the `PluginContext` and its permissions.
 */
import { definePlugin } from '@msm/plugin-api';
import { aiTools } from './points/ai-tools';
import { commands } from './points/commands';
import { devState } from './points/dev-state';
import { exportSteps } from './points/export-steps';
import { fixes } from './points/fixes';
import { hooks } from './points/hooks';
import { liveViews } from './points/live-views';
import { settingsPages } from './points/settings-pages';
import { studioLayouts, studioSections } from './points/studio';
import { tryItTools } from './points/try-it';
import { views } from './points/views';
import {
  noTitleValidator,
  PLUGIN_ID,
  welcomeExample,
  welcomeKind,
  welcomeTemplate,
} from './welcome';

export default definePlugin({
  id: PLUGIN_ID,
  apiVersion: '^1.32.0',
  contributes: {
    // Content (plugin API 1.0).
    elementKinds: [welcomeKind],
    elementTemplates: [welcomeTemplate],
    examples: [welcomeExample],
    validators: [noTitleValidator],
    // App points (plugin API 1.31.0); shortcuts, homeRows and themes are in data.json.
    commands,
    settingsPages,
    studioLayouts,
    studioSections,
    views,
    liveViews,
    fixes,
    aiTools,
    tryItTools,
    exportSteps,
    hooks,
    // Dev mode's state handover (plugin API 1.32.0).
    devState,
  },
});
