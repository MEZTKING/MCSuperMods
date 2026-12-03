/**
 * AI helper tools (app point `aiTools`, permission `ai:tools`): skills the AI helper may use.
 * The input is a small JSON schema the app checks before the tool runs; the result is data for
 * the helper to read, or a changeset the person sees as a card before it is applied.
 */
import type { AiToolContribution, Json } from '@msm/plugin-api';
import { addWelcome } from '../welcome';

const stringsOf = (value: Json | undefined): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export const aiTools: AiToolContribution[] = [
  {
    name: 'add_welcome',
    description: 'Adds a welcome message with a title and lines, read by every player on load.',
    input: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        lines: { type: 'array', items: { type: 'string' } },
      },
      required: ['title'],
      additionalProperties: false,
    },
    run: async (input, context) => {
      const object =
        typeof input === 'object' && input !== null && !Array.isArray(input) ? input : {};
      const info = await context.project.info();
      return {
        changeset: addWelcome(info.namespaces[0] ?? 'my_mod', 'welcome', {
          title: typeof object.title === 'string' ? object.title : 'Welcome!',
          lines: stringsOf(object.lines),
        }),
      };
    },
  },
];
