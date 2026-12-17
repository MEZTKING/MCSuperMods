# packages/core — Core project model (IR)

Phase 2 code complete: model, serialisation, load/save with the `SaveManifest` (ADR 0012), migrations, kind registry, command stack with asset commands and coalesced value-level edits, the `lowerProject` driver, and the reference index with one-step `renameElement` (ADR 0016). Phase 4 code complete: the shared merge of `OutputFile.merge` outputs (`tag`, `object`; conflicts per key as `lowering.merge-conflict`), used by both `lowerProject` and `runExport` (ADR 0027). Phases 5 and 6 needed no core change (the `typescript` language is checked by the host). Rules batch (B367, ADR 0082 D3): `src/lowering/expand-project.ts` (`expandProject` async, `expandProjectSync`, `expansionOriginKey`, `originForProblem`, `mapProblemsToOrigins`; `LowerProjectOptions.plugins`) runs the plugins' `projectExpanders` (plugin API 1.15.0) before lowering, with the codes `core.expansion-conflict` (the same element and path twice), `core.expansion-failed` and `core.expansion-invalid-patch`; hosts call it once per path and validate and lower the result. Ids unique within an id space (B1242b, ADR 0156 D1 to D6, plugin API 1.51.0): `src/model/element-ref.ts` (`ElementRef`, `elementKey` (the kind and the id joined by a space, never persisted), `idSpacesOf`, `spacesMeet`, `refsClash`, `clashes`, `sharedIds`, `compareElements`, `AmbiguousElementError`), `findElement(project, id, kind?)`, `ElementKindRegistry.idSpacesFor`; every id-taking command takes an optional `kind` (an id-only write on a shared id throws `AmbiguousElementError`), `addElement`, `renameElement`, `expandWorldDesign` and `collapseIntoWorldDesign` an optional `spaces` lookup (without it, today's rule: any element with the id refuses); load checks clashes by spaces (an unregistered kind always loads and takes no id); elements sorted by id then kind; `Reference.fromKind`, `referencesFrom(id, kind?)`; `elementKind` on core's problems; an expander's id-only patch on a shared id is `core.expansion-invalid-patch`; `expansionOriginKey(id, pointer, kind?)`, origins keyed with the kind only for a shared id; `problemKey` adds `elementKind` when set (`{ kind: false }` leaves it out, `openItems` matches a saved problem without a kind leniently).

## Purpose

`@msm/core` owns the project model's behaviour: it loads, saves and migrates projects, runs the command stack and registers element kinds, and drives lowering (`lowerProject`). The IR types themselves are declared in `@msm/plugin-api` and re-exported here unchanged (ADR 0008). It knows nothing about specific Minecraft versions or element kinds; plugins and targets supply those.

## Contents

- `src/model/`: re-exported IR types plus `ResourceLocation` helpers.
- `src/serialise/`: deterministic JSON (`stableStringify`, `parseJson`).
- `src/fs/`: injected `ProjectFileSystem` interface, in-memory implementation, path checks.
- `src/io/`: layout, load (returns a `SaveManifest`), save (`createSaveManifest`; deletes only loaded files), append-only migrators for `msm.project.json` and `content/<ns>/<kind-folder>/<path>.json`.
- `src/commands/`: command stack (Immer patches as RFC 6902 / RFC 6901 pointers, undo/redo, `coalesce` keys within a time window, `effects` handed to subscribers on execute/undo/redo, ADR 0045; for working together, ADR 0162: `applyRemote(patches, effects, { label, author, touches })` applies another copy's change with no undo step and a `remote` event, `isMarked`, a step id in `StoredStep.id` and the events' `step`, `steps()`, and `undo(recipe?)` and `redo(recipe?)` that run a caller's recipe in place of the stored patches and still move the step; a project not shared behaves as before); `commands.*` incl. `setElementValue`, `addAsset`, `removeAsset`, `renameElement(oldId, newId, references)` (id, string and key references, text ranges; one undo step).
- `src/history/` (ADR 0153, B1274): project history's pure half: `paths.ts` (`inPoint`: `msm.project.json`, `content/**`, `assets/**`; the store's names), `manifest.ts` (`HistoryPoint` format 1, `parsePoint`, `serialisePoint`, `projectFilesOf` with the bytes `saveProject` writes), `diff.ts` (`diffPoints` by file path, renames by `bodySha256`, `labelOf`), `prune.ts` (`choosePrune`, `unreferencedBlobs`), `restore-plan.ts` (`restorePlan`, `bringBackPlan`, `planCommand` as one undo step with asset effects, element commands keyed by id and kind, `projectOfPointFiles`); side-effect free, so it stays out of first paint.
- `src/template/` (the subpath `@msm/core/template` only, never the index, so never in first paint; ADR 0161, B1454): `format.ts` (`template.json` format 1, `readTemplateManifest`, `templateManifestText`, `TemplateFormatError`, `holdsScripts`), `entries.ts` (`templateEntries`, `readTemplateEntries`: `template.json`, `elements/<id ns>/<kind ns>/<kind path>/<id path>.json`, `assets/`, `picture.png`, sorted, one SHA-256 for one input), `placeholders.ts` (`toPlaceholders`, `fromPlaceholders`: `{{namespace}}`, `{{name}}`, `{{Name}}` by a textual rule, text assets yes, binary no), `limits.ts` (5 MB zipped, 16 MB unzipped, 2,000 entries, 512 KB the picture, review at 1 MB), `catalogue.ts` (the template entry, `recalled.json` and the index, `indexVersion` 1, strict); pure (core makes entries, main zips them), read by main, the renderer and `tools/community-repo/templates/`.
- `src/together/` (the subpath `@msm/core/together` only, never the index; ADR 0162, B1474): `messages.ts` (protocol 1, `compareHello`), `validate.ts` (hand-written checks naming the field and reason), `address.ts` (`address(previous, next)` by identity into `project`, `ns-*`, `el-*` and `asset-*` operations, `addressInverse`, `applyAddressed`, `patchesFor`, clash keys cut at the first array index), `order.ts` (the host's numbering and clash rule), `pending.ts` (a guest's unanswered changes), `holds.ts`, `files.ts` (by `inPoint`), `limits.ts`; the convergence test runs 2,000 seeded sessions on real stacks.
- `src/model/element-ref.ts`: ids unique within an id space (ADR 0156): element refs and keys, spaces, clashes, shared ids, `AmbiguousElementError`.
- `src/registry/`: element kind registry and `registerPlugin` (semver `apiVersion` check).
- `src/problems/`: problem codes (incl. `lowering.merge-conflict`, `refs.rename-conflict`, `project.edition-unknown`, `bedrock.left-out`, `bedrock.identifier`). `src/project/edition.ts` (the subpath `@msm/core/edition`, ADR 0160 B1427, as `@msm/core/loaders`): `projectEdition`, `readProjectEdition`, `editionSetting`, `editionHasBedrock`; the index exports only `EDITION_SETTING` and `ProjectEdition` (the plugin API's type).
- `src/lowering/`: `lowerProject` (unknown kind, thrown lowering and same-path conflicts become `lowering.*` error problems); `mergeOutputFiles` (ADR 0027: `OutputFile.merge` `tag`/`object`, `lowering.merge-conflict`; also used by `runExport` with `export.conflict`).
- `src/refs/`: `buildReferenceIndex(project, resolveSchema, textReferences?)` over `collectReferences` from `@msm/schemas` (`Reference` with `key?` for map keys, `range?` for text), `collectTextReferences` (exact id tokens in function lines, registry `''`), `normaliseReferenceId`; `dotted.ts` (an id's dotted form and its rewrite, `Reference.dotted`) and `dotted-references.ts` (the finder, the subpath `@msm/core/dotted-references`, never in first paint), so the index sees ids inside language keys and other dotted strings and `renameElement` rewrites them (ADR 0016's amendment, ADR 0163 D10, B1504).
- `src/upgrade/`: moving a project across versions (ADR 0136 D3, D4, D6, D7; B815), pure with targets as arguments: `migrationChain` (the `previous` links up or down), `runChain` (each up hop's `migrateFrom` on a copy, one merged report, reverses hashed by `elementDataHash`), `applyMigration`, `invert` (undoes recorded steps and puts dropped values back; never overwrites, lists element gone, place taken, changed since), `problemKey`/`newProblems` (code + element + path, mapped through `details`; errors and warnings), `matchChanges`, `buildUpgradeReport` (the six parts and the untouched count) and `openItems` (the After moving list).
- `test/fixtures/`: golden projects; the root `biome.json` excludes `**/test/fixtures`.

## Conventions

- Pure TypeScript (strict). No DOM, no Node `fs`: file access is injected so core runs in tests and in the renderer (ADR 0007).
- Deterministic serialisation: sorted keys, 2-space indent, trailing newline. JSON only.
- Format v1 drops unknown fields on load; elements of unregistered kinds round-trip via `_unknown/<kind ns>/<kind path>`.
- Load skips invalid element files (error problems with `Problem.file`); save deletes only files in the manifest and is never blocked (ADR 0012).
- Asset commands change only `Asset` records; byte moves (import, trash, undoable writes through command `effects`) belong to the app session.
- Every public symbol is exported from `src/index.ts`.
- Depends on `@msm/plugin-api` and `@msm/schemas` (the reference index uses `collectReferences`).
- A rename onto an existing id fails; the session reports `refs.rename-conflict` rather than throwing.

## Do / Don't

- Do keep `formatVersion` migrators append-only; never edit a shipped migrator.
- Do treat renames as explicit refactors that rewrite references via schema knowledge.
- Do declare new shared IR types in `@msm/plugin-api`, not here.
- Don't know about Minecraft versions, pack formats or specific kinds (check-deps flags version literals).
- Don't depend on `packages/plugins`, `packages/exporters` or `packages/targets`.

## Commands

- `pnpm --filter @msm/core test` (includes the byte-for-byte round-trip golden tests)
- `pnpm typecheck` and `pnpm lint` from the repository root

## Read next

- [DESIGN §4 Core Project Model (IR)](../../docs/DESIGN.md#4-core-project-model-ir)
- [DESIGN §5 Project File Format](../../docs/DESIGN.md#5-project-file-format)
- [DESIGN §16 Testing Strategy](../../docs/DESIGN.md#16-testing-strategy)
- [ADR 0008](../../docs/adr/0008-ir-types-in-plugin-api.md), [ROADMAP](../../docs/ROADMAP.md)
