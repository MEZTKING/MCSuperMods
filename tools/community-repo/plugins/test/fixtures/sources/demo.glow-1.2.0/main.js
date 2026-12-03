// A catalogue test plugin (B857): 1.2.0 shares the count with a web site, so it asks for more.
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
        id: 'demo.glow.share',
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
