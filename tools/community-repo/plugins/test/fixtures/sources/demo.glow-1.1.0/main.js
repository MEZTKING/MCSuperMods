// A catalogue test plugin (B857): 1.1.0 adds a command and asks for nothing more.
defineMsmPlugin({
  id: 'demo.glow',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [
      {
        id: 'demo.glow.count',
        title: 'Count a glow',
        run: async (ctx) => {
          const count = Number((await ctx.storage.get('count')) ?? 0) + 1;
          await ctx.storage.set('count', count);
          return null;
        },
      },
      {
        id: 'demo.glow.reset',
        title: 'Start counting again',
        run: async (ctx) => {
          await ctx.storage.set('count', 0);
          return null;
        },
      },
    ],
  },
});
