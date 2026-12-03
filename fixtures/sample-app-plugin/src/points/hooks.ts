/**
 * Hooks (app point `hooks`): told when the mod is opened, saved, changed, exported or played.
 * `saved` counts the saves in the plugin's own store (`storage`); `beforeExport` (which needs
 * `game:hooks`) warns when the mod has no welcome. The app never waits for `opened` or `saved`,
 * and waits at most two seconds for `beforeExport`.
 */
import type { HookContribution } from '@msm/plugin-api';
import { WELCOME_KIND } from '../welcome';

/** The store key of the save count, per mod. */
export const SAVES_KEY = 'saves';

export const hooks: HookContribution[] = [
  {
    id: 'sample.welcome.count-saves',
    on: 'saved',
    run: async (_event, context) => {
      const saves = await context.storage.get(SAVES_KEY, 'project');
      await context.storage.set(SAVES_KEY, (typeof saves === 'number' ? saves : 0) + 1, 'project');
      return undefined;
    },
  },
  {
    id: 'sample.welcome.before-export',
    on: 'beforeExport',
    run: async (_event, context) => {
      const page = await context.project.list({ kinds: [WELCOME_KIND], limit: 1 });
      return page.total > 0
        ? undefined
        : {
            problems: [
              {
                severity: 'warning',
                code: 'sample.welcome.none',
                message: 'This mod has no welcome, so players are not greeted.',
              },
            ],
          };
    },
  },
];
