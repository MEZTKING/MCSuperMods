/**
 * Everything of `msm:building` that loads on demand (ADR 0145 D2 and D12; B1121): the lowering in
 * parts and the ids it makes, the checks and the entry counts, and the building-level exports.
 * One module so that it is one chunk; only `./kinds/building` reaches it, by `import()`, and the
 * plugin's entry never re-exports it, so the app's first paint does not carry it.
 */
export * from './exporters-building';
export * from './lowering/building';
export * from './validators-building';
