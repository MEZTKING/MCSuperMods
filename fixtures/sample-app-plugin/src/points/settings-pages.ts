/**
 * Settings pages (app point `settingsPages`): a page under Settings > Plugins. The app keeps the
 * values and hands them to every request as `context.settings` (see `commands.ts`).
 */
import type { SettingsPage } from '@msm/plugin-api';

export const settingsPages: SettingsPage[] = [
  {
    id: 'sample.welcome.settings',
    title: 'Welcome kit',
    sentence: 'How a new welcome starts.',
    fields: [
      { key: 'word', label: 'The first word', type: 'string', default: 'Welcome', maxLength: 40 },
      {
        key: 'colour',
        label: 'Colour',
        type: 'choice',
        default: 'gold',
        choices: [
          { value: 'gold', label: 'Gold' },
          { value: 'aqua', label: 'Aqua' },
          { value: 'green', label: 'Green' },
        ],
      },
    ],
  },
];
