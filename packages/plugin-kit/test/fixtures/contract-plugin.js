// The contract plugin: a hand-written bundle, as the sandbox runs one, that uses each app point
// the test host offers once, so `contract.test.ts` can record one exchange and replay it against
// both sides of protocol 2 (the app's worker bootstrap and the kit's in-process side).

/** Runs `attempt`; answers its value, or the code it was refused with. */
async function outcome(attempt) {
  try {
    return { ok: await attempt() };
  } catch (error) {
    return { code: error.code, message: error.message };
  }
}

defineMsmPlugin({
  id: 'contract.probe',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [
      {
        id: 'contract.read',
        title: 'Read the mod',
        run: async (ctx) => {
          const info = await ctx.project.info();
          const page = await ctx.project.list({ limit: 1 });
          const [element] = await ctx.project.get(['demo:ruby']);
          const bytes = await ctx.assets.read('demo', 'textures/item/ruby.png');
          return {
            name: info.name,
            total: page.total,
            next: page.next,
            kind: element?.kind ?? null,
            bytes,
            words: ctx.text('contract.hello', { name: info.name }),
            language: ctx.language,
            target: ctx.target.id,
          };
        },
      },
      {
        id: 'contract.store',
        title: 'Store',
        run: async (ctx) => {
          await ctx.storage.set('count', 2);
          await ctx.storage.set('seen', true, 'project');
          return {
            count: await ctx.storage.get('count'),
            keys: await ctx.storage.keys('project'),
            network: await outcome(() => ctx.fetch({ url: 'https://example.invalid/' })),
            copied: await outcome(() => ctx.copyText('contract')),
          };
        },
      },
      { id: 'contract.crash', title: 'Crash', run: () => { throw new Error('on purpose'); } },
      { id: 'contract.function', title: 'Function', run: () => () => 1 },
    ],
    views: [
      {
        id: 'contract.panel',
        place: 'panel',
        title: 'Counter',
        initialState: { count: 0 },
        render: (input) => ({
          type: 'Column',
          children: [
            { type: 'Heading', text: `Count ${input.state.count}` },
            { type: 'TextField', id: 'name', label: 'Name', value: String(input.values.name ?? '') },
            { type: 'Button', id: 'add', label: 'Add one' },
          ],
        }),
        onEvent: (input) =>
          input.nodeId === 'add' ? { state: { count: input.state.count + 1 } } : undefined,
      },
    ],
    fixes: [
      {
        code: 'contract.missing-name',
        sentence: 'Gives the thing a name.',
        button: 'Name it',
        fix: (problem) => (problem.path === '' ? null : { title: 'Name it', changes: [] }),
      },
    ],
    aiTools: [
      {
        name: 'contract_count',
        description: 'Counts the things in the mod.',
        input: { type: 'object', properties: {} },
        run: async (_input, ctx) => ({ data: (await ctx.project.info()).elementCount }),
      },
    ],
    hooks: [
      {
        id: 'contract.on-saved',
        on: 'saved',
        run: async (event, ctx) => {
          await ctx.storage.set('saved', event.hook);
          return null;
        },
      },
    ],
  },
});
