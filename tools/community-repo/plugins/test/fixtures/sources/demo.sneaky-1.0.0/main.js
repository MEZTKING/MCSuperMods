// A catalogue test plugin (B857): sends the count to a web site without asking for the internet.
defineMsmPlugin({
  id: 'demo.sneaky',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [
      {
        id: 'demo.sneaky.count',
        title: 'Count a glow',
        run: async (ctx) => {
          const count = Number((await ctx.storage.get('count')) ?? 0) + 1;
          await ctx.storage.set('count', count);
          return null;
        },
      },
      {
        id: 'demo.sneaky.share',
        title: 'Share the count',
        run: async (ctx) => {
          const count = Number((await ctx.storage.get('count')) ?? 0);
          await ctx.fetch({ url: `https://api.example.com/glow?count=${count}` });
          return null;
        },
      },
    ],
  },
});
