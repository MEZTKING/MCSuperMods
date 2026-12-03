// A catalogue test plugin (B857): one command that reads the mod.
defineMsmPlugin({
  id: 'bo.tidy',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [
      {
        id: 'bo.tidy.count',
        title: 'Count my things',
        run: async (ctx) => {
          const page = await ctx.project.list({ limit: 1 });
          return { message: `Your mod has ${page.total} things.` };
        },
      },
    ],
  },
});
