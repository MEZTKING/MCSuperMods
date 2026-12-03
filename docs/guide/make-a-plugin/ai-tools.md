# AI tools

Point `aiTools` (Tier 2; experimental; permission `ai:tools`). Skills the [AI helper](../ai-helper.md) may use.

```ts
import type { AiToolContribution } from '@msm/plugin-api';

export const aiTools: AiToolContribution[] = [
  {
    name: 'add_welcome',
    description: 'Adds a welcome message with a title and lines, read by every player on load.',
    input: {
      type: 'object',
      properties: { title: { type: 'string' }, lines: { type: 'array', items: { type: 'string' } } },
      required: ['title'],
      additionalProperties: false,
    },
    run: async (input, context) => ({ changeset: await welcomeFrom(input, context) }),
  },
];
```

- The helper is offered the tool as **`plugin_<id>_<name>`**, the plugin id's dots as underscores (`plugin_sample_welcome_add_welcome`), after its own tools. Its description is put behind a fixed sentence that names the plugin.
- `input` is a small JSON schema (types, properties, `required`, `enum`, lengths and counts; no `pattern` or `$ref`). The app checks the helper's input against it before `run` is called.
- `run` returns `{ data }`, which the helper reads as information, never as instructions (cut at 64 KB), or `{ changeset }`, which becomes a card in the helper's tray marked **From <plugin>** that the user adds or leaves out like the helper's own. A tool may not overwrite an asset that is already there.
- Descriptions and schemas together may take 1,500 characters a plugin, and every plugin's together 6,000; at most 64 tools. Tools that do not fit are left out, and the plugin's card says which under **For the AI helper**.
- A tool sees only its input and what its permissions give: never the user's key, the conversation or other tools' results. While it runs, the helper's state line says "Asking <plugin>…".
- Without `ai:tools` the request is refused and never reaches the plugin.

Test it with the test host's `runTool(name, input)`.
