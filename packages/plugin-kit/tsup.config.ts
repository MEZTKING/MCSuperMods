import { defineConfig } from 'tsup';

/**
 * The publishable build of `@msm/plugin-kit`: the library (`createTestHost`, `checkPlugin`,
 * `packPlugin`, `buildPlugin`) and the `msm-plugin` command as ES modules with declarations in
 * `dist/`. `@msm/plugin-api` and esbuild stay dependencies. The workspace runs `src/` directly;
 * `publishConfig` points the packed tarball at `dist/`.
 */
export default defineConfig({
  entry: { index: 'src/index.ts', cli: 'src/bin.ts' },
  format: ['esm'],
  dts: { entry: { index: 'src/index.ts' } },
  clean: true,
  sourcemap: false,
  target: 'node24',
  platform: 'node',
  outDir: 'dist',
  tsconfig: 'tsconfig.build.json',
  external: ['@msm/plugin-api', 'esbuild'],
});
