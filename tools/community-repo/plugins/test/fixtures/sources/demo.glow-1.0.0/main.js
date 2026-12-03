// A catalogue test plugin (B857): one command that counts in its own store.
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
    ],
  },
});
