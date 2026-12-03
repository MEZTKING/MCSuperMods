# @msm/plugin-api

The public plugin API of [MCSuperMods](https://github.com/MEZTKING/MCSuperMods) (MSM), the desktop mod maker for Minecraft Java. Every MSM plugin, built-in or third-party, is written against these TypeScript interfaces: element kinds and their lowering to files, templates, project starters and examples, validators, exporters, importers and the target facts of each Minecraft version. Built-in plugins have no private hooks: whatever a built-in can do, a third-party plugin can do through this package.

The package holds types plus a few tiny helpers (`definePlugin`, `isProjectRelativePath`, `assertProjectRelativePath`, `validateSearchContributions`, `validateManifest`, `isPermittedHost`), the `API_VERSION` constant and the limits and names the app's plugin host uses. It has no dependencies and no Node or DOM types, because third-party plugins run sandboxed in a Web Worker.

## Install

The package is attached to every MCSuperMods release as `msm-plugin-api-<version>.tgz`:

```sh
npm install --save-dev https://github.com/MEZTKING/MCSuperMods/releases/download/v<app version>/msm-plugin-api-<version>.tgz
```

It ships ES module and CommonJS builds with type declarations.

## A minimal plugin

```ts
import { definePlugin, type ElementKind } from '@msm/plugin-api';

const greeting: ElementKind = {
  id: 'sample:greeting',
  schema: '::sample::greeting::Greeting',
  folder: 'greeting',
  lower: (element, target) => {
    const [namespace, path] = element.id.split(':');
    const message = (element.data as { message?: string }).message ?? 'Hello';
    return [
      {
        path: `data/${namespace}/${target.folders.data.function}/${path}.mcfunction`,
        contents: new TextEncoder().encode(`say ${message}\n`),
        layer: 'datapack',
        language: 'mcfunction',
      },
    ];
  },
};

export default definePlugin({
  id: 'sample.greetings',
  apiVersion: '^1.0.0',
  contributes: { elementKinds: [greeting] },
});
```

## Compatibility policy

From 1.0.0 the API follows semver:

- 1.x releases only add optional fields and new contribution points; a plugin written for 1.0 keeps loading in every 1.x host.
- Anything that removes or narrows a member is a 2.0.0 release, with a migration note in `CHANGELOG.md`.
- Every exported declaration is marked `@stable` or `@experimental` (a member inside one has its declaration's tag unless it carries its own). A stable member is not removed or narrowed before 2.0. An experimental member may change in any minor release; a plugin that uses an experimental app point lists it in its manifest's `experimental`.
- A deprecated member keeps working, is marked `@deprecated` with its replacement, and is reported by the app as `plugin.deprecated-api`.
- A security fix may break a plugin; that is the only exception, and the release notes say so.

A plugin declares the range it supports in `apiVersion` (for example `^1.0.0`); MSM refuses a plugin whose range excludes the host's `API_VERSION`, with a message naming both.

## Changing the app (1.31.0, experimental)

From 1.31.0 a plugin can also change the app itself (ADR 0137): commands with their places and keys, Home rows, Settings pages, Studios and sections from data or drawn from the view kit, live views, fixes, AI helper tools, themes, Try it tools, export steps, hooks and its own words in other languages. Its code still runs only in its sandboxed worker; its screens are trees of plain data the app draws; what it may reach is listed as `permissions` in a version 2 manifest and checked by the app on every call; it changes a mod only by returning a `Changeset`, which the app applies as one undo step. The types live in `src/app/`; the manifest is checked by `validateManifest`.

From 1.32.0 a plugin may also give `devState` (`save()` and `restore(value)`): while it is loaded in dev mode, the app hands what `save` returned in the old worker to `restore` in the new one each time it starts the plugin again after a change. It is not an app point and needs no permission.

## Documentation

- [Writing plugins](https://meztking.github.io/MCSuperMods/plugins.html), the plugins page of the user guide.
- [`CHANGELOG.md`](https://github.com/MEZTKING/MCSuperMods/blob/main/packages/plugin-api/CHANGELOG.md): every API change, with migration notes.
- Every exported symbol carries JSDoc, which your editor shows.

## Licence

MIT.
