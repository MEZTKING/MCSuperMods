/**
 * Studios from data (app points `studioLayouts` and `studioSections`): the Studio of the
 * plugin's own kind, and a section on a built-in kind. Both are plain data the app draws; a
 * field's `path` points into the element's data (or, with `where: 'meta'`, into the plugin's own
 * bag on the element).
 */
import type { StudioLayout, StudioSectionContribution } from '@msm/plugin-api';
import { WELCOME_KIND } from '../welcome';

export const studioLayouts: StudioLayout[] = [
  {
    kind: WELCOME_KIND,
    sections: [
      {
        id: 'words',
        title: 'What it says',
        help: 'Every player reads this in the chat when the world loads.',
        items: [
          { type: 'field', path: '/title', label: 'Title', widget: 'text' },
          {
            type: 'list',
            path: '/lines',
            label: 'Lines',
            rowLabel: '{/text}',
            newItem: { text: '' },
            max: 10,
            items: [{ type: 'field', path: '/text', label: 'Line', widget: 'text' }],
          },
          {
            type: 'field',
            path: '/colour',
            label: 'Colour',
            widget: 'choice',
            choices: {
              from: 'list',
              choices: [
                { value: 'gold', label: 'Gold' },
                { value: 'aqua', label: 'Aqua' },
                { value: 'green', label: 'Green' },
              ],
            },
          },
          {
            type: 'note',
            text: 'Players run /function {namespace}:welcome_{name} to read it again.',
          },
        ],
      },
    ],
  },
];

export const studioSections: StudioSectionContribution[] = [
  {
    id: 'sample.welcome.on-items',
    kind: 'msm:item',
    title: 'In the welcome',
    help: 'Name this item in the welcome board.',
    where: 'meta',
    items: [{ type: 'field', path: '/mention', label: 'Name it on the board', widget: 'toggle' }],
  },
];
