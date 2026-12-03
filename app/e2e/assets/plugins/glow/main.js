// The catalogue's e2e plugin (B862): a hand-written classic script, as the sandbox runs a
// bundle. `plugins-catalogue-path.spec.ts` writes its manifest for each version it lists
// (1.0.0 asks to remember its own settings; 1.1.0 also to copy things), packs it with
// `msm-plugin pack` and serves the packages from a local stand-in of the catalogue.

defineMsmPlugin({
  id: 'e2e.glow',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [
      {
        id: 'e2e.glow.count',
        title: 'Glow counter: count a glow',
        run: async (context) => {
          const seen = await context.storage.get('glows');
          await context.storage.set('glows', (typeof seen === 'number' ? seen : 0) + 1);
          return undefined;
        },
      },
    ],
  },
});
