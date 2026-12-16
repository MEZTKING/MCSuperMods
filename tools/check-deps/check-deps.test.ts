import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GENERATED_HEADER } from '../sync-runtime-sources/index.ts';
import {
  checkLayers,
  checkToolsOnly,
  compareGradleFacts,
  compareTargetFabricFacts,
  compareTargetNeoForgeFacts,
  FABRIC_BLOCK,
  findConversionFacts,
  findEngineImports,
  findLoaderNames,
  findVersionFacts,
  GRADLE_PROJECT_DIRS,
  isLoaderAllowedPath,
  isTestPath,
  isVersionCheckedPath,
  type LayerMap,
  LOADER_ALLOWED_DIRS,
  LOADER_ONLY_CALLS,
  matchesPattern,
  parseProperties,
  parseWorkspaceGlobs,
  readNeoForgeFact,
  readTargetString,
  ruleFor,
  run,
  SYNCED_HEADER,
  withIdentity,
} from './index.ts';

const layers: LayerMap = {
  '@msm/app': ['*'],
  '@msm/core': ['@msm/plugin-api', '@msm/schemas'],
  '@msm/plugin-*': ['@msm/plugin-api', '@msm/schemas'],
  '@msm/plugin-api': [],
  '@msm/schemas': ['@msm/plugin-api'],
  '@msm/target-*': ['@msm/plugin-api', '@msm/schemas', '@msm/core'],
};

describe('matchesPattern and ruleFor', () => {
  it('matches globs and exact names', () => {
    expect(matchesPattern('@msm/target-mc-x', '@msm/target-*')).toBe(true);
    expect(matchesPattern('@msm/core', '@msm/target-*')).toBe(false);
    expect(matchesPattern('@msm/anything', '*')).toBe(true);
  });

  it('prefers an exact key over a glob', () => {
    expect(ruleFor('@msm/plugin-api', layers)).toEqual([]);
    expect(ruleFor('@msm/plugin-datapack', layers)).toEqual(['@msm/plugin-api', '@msm/schemas']);
    expect(ruleFor('@msm/unknown', layers)).toBeUndefined();
  });
});

describe('@msm/targets aggregator rules', () => {
  const phase1: LayerMap = {
    '@msm/exporters': ['@msm/plugin-api', '@msm/schemas', '@msm/core', '@msm/targets'],
    '@msm/plugin-*': ['@msm/plugin-api', '@msm/schemas', '@msm/targets'],
    '@msm/target-*': ['@msm/plugin-api', '@msm/schemas', '@msm/core'],
    '@msm/targets': ['@msm/plugin-api', '@msm/schemas', '@msm/target-*'],
  };

  it('uses the exact @msm/targets key rather than the @msm/target-* glob', () => {
    expect(ruleFor('@msm/targets', phase1)).toEqual([
      '@msm/plugin-api',
      '@msm/schemas',
      '@msm/target-*',
    ]);
    expect(ruleFor('@msm/target-mc-x', phase1)).toEqual([
      '@msm/plugin-api',
      '@msm/schemas',
      '@msm/core',
    ]);
  });

  it('lets the aggregator depend on version targets but not on core', () => {
    const ok = checkLayers(
      [
        {
          name: '@msm/targets',
          dir: 'packages/targets/all',
          dependencies: ['@msm/plugin-api', '@msm/schemas', '@msm/target-mc-x'],
        },
        { name: '@msm/plugin-x', dir: 'packages/plugins/x', dependencies: ['@msm/targets'] },
        { name: '@msm/exporters', dir: 'packages/exporters', dependencies: ['@msm/targets'] },
      ],
      phase1,
    );
    expect(ok).toEqual([]);
    const bad = checkLayers(
      [{ name: '@msm/targets', dir: 'packages/targets/all', dependencies: ['@msm/core'] }],
      phase1,
    );
    expect(bad.map((v) => v.kind)).toEqual(['layer']);
  });

  it('does not let plugins depend on a version target directly', () => {
    const violations = checkLayers(
      [{ name: '@msm/plugin-x', dir: 'packages/plugins/x', dependencies: ['@msm/target-mc-x'] }],
      phase1,
    );
    expect(violations.map((v) => v.kind)).toEqual(['layer']);
  });
});

describe('checkLayers', () => {
  it('accepts dependencies that follow the layer map', () => {
    const violations = checkLayers(
      [
        { name: '@msm/plugin-api', dir: 'packages/plugin-api', dependencies: ['vitest'] },
        { name: '@msm/schemas', dir: 'packages/schemas', dependencies: ['@msm/plugin-api'] },
        {
          name: '@msm/target-mc-x',
          dir: 'packages/targets/mc-x',
          dependencies: ['@msm/core', '@msm/plugin-api'],
        },
        { name: '@msm/app', dir: 'app', dependencies: ['@msm/core', '@msm/target-mc-x'] },
      ],
      layers,
    );
    expect(violations).toEqual([]);
  });

  it('rejects a reverse dependency', () => {
    const violations = checkLayers(
      [{ name: '@msm/plugin-api', dir: 'packages/plugin-api', dependencies: ['@msm/core'] }],
      layers,
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]?.kind).toBe('layer');
    expect(violations[0]?.message).toContain('@msm/plugin-api must not depend on @msm/core');
  });

  it('rejects a plugin depending on core', () => {
    const violations = checkLayers(
      [{ name: '@msm/plugin-x', dir: 'packages/plugins/x', dependencies: ['@msm/core'] }],
      layers,
    );
    expect(violations.map((v) => v.kind)).toEqual(['layer']);
  });

  it('reports packages missing from the layer map', () => {
    const violations = checkLayers(
      [{ name: '@msm/mystery', dir: 'packages/mystery', dependencies: [] }],
      layers,
    );
    expect(violations.map((v) => v.kind)).toEqual(['unknown-package']);
  });
});

describe('the tools-only Bedrock packages (ADR 0155 A3 and A11)', () => {
  it('lets @msm/tools depend on them and refuses them anywhere else', () => {
    const violations = checkToolsOnly([
      {
        name: '@msm/tools',
        dir: 'tools',
        dependencies: ['@minecraft/vanilla-data', '@minecraft/bedrock-schemas'],
      },
      { name: '@msm/app', dir: 'app', dependencies: ['@minecraft/vanilla-data'] },
      {
        name: '@msm/target-mc-x',
        dir: 'packages/targets/mc-x',
        dependencies: ['@minecraft/bedrock-schemas', '@msm/plugin-api'],
      },
    ]);
    expect(violations.map((v) => v.kind)).toEqual(['tools-only', 'tools-only']);
    expect(violations.map((v) => v.message)).toEqual([
      'app: @msm/app must not depend on @minecraft/vanilla-data (only @msm/tools may)',
      'packages/targets/mc-x: @msm/target-mc-x must not depend on @minecraft/bedrock-schemas (only @msm/tools may)',
    ]);
  });
});

describe('findVersionFacts', () => {
  // Built at runtime so this file never holds the literal itself.
  const literal = ['26', '3'].join('.');

  it('flags version literals in package sources', () => {
    const violations = findVersionFacts([
      { path: 'packages/core/src/a.ts', content: `const ok = 1;\nconst v = '${literal}';\n` },
    ]);
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain('packages/core/src/a.ts:2');
  });

  it('honours the escape marker and exempts targets', () => {
    const violations = findVersionFacts([
      {
        path: 'packages/core/test/a.test.ts',
        content: `const v = '${literal}'; // msm-allow-version`,
      },
      { path: 'packages/targets/mc-x/src/target.ts', content: `const v = '${literal}';` },
      { path: 'app/src/main/index.ts', content: `const v = '${literal}.1';` },
      { path: 'docs/notes.ts', content: `const v = '${literal}';` },
    ]);
    expect(violations.map((v) => v.message.split(':')[0])).toEqual(['app/src/main/index.ts']);
  });

  it('leaves the Gradle projects engine-mod and engine-paper free (their versions/ files)', () => {
    expect(GRADLE_PROJECT_DIRS).toEqual(['engine-mod/', 'engine-paper/']);
    expect(isVersionCheckedPath('engine-paper/src/test/fixture.ts')).toBe(false);
    expect(isVersionCheckedPath('engine-mod/parity/tool.ts')).toBe(false);
    const violations = findVersionFacts([
      { path: 'engine-paper/versions/x.ts', content: `const v = '${literal}';` },
      { path: 'engine-mod/versions/x.ts', content: `const v = '${literal}';` },
    ]);
    expect(violations).toEqual([]);
  });

  it('does not flag other numbers', () => {
    const violations = findVersionFacts([
      {
        path: 'packages/core/src/a.ts',
        content: "const a = '1.21.9'; const b = 126.3; const c = 2.6; const d = '1.26.0';",
      },
    ]);
    expect(violations).toEqual([]);
  });
});

describe('findVersionFacts: the older line (ADR 0158 D13)', () => {
  // Built at runtime so this file never holds the literals themselves.
  const older = ['1', '21', '11'].join('.');
  const at = (content: string, path = 'packages/core/src/a.ts') =>
    findVersionFacts([{ path, content }]);

  it("flags '1.21.11' in single quotes", () => {
    expect(at(`const v = '${older}';`)).toHaveLength(1);
  });

  it('flags "1.21.11" in double quotes and in a template literal', () => {
    expect(at(`const v = "${older}";`)).toHaveLength(1);
    expect(at(`const v = \`${older}\`;`)).toHaveLength(1);
  });

  it('flags mc-1.21.11 as a target id, in a string or not', () => {
    expect(at(`const id = 'mc-${older}';`)).toHaveLength(1);
    expect(at(`// the target mc-${older} loads on first use`)).toHaveLength(1);
    expect(at(`const id = 'mc-${['1', '21'].join('.')}';`)).toHaveLength(1);
  });

  it('flags it in a test file and in the app too', () => {
    expect(at(`const v = '${older}';`, 'packages/core/test/a.test.ts')).toHaveLength(1);
    expect(at(`const v = '${older}';`, 'app/src/renderer/src/a.tsx')).toHaveLength(1);
  });

  it("does not flag the plugin API's x.y.0 versions", () => {
    expect(at(`const v = '${['1', '21', '0'].join('.')}'; const w = '1.54.0';`)).toEqual([]);
  });

  it("does not flag Bedrock's three-digit patches", () => {
    expect(at(`const v = '${['1', '21', '130'].join('.')}';`)).toEqual([]);
    expect(at(`const v = "${['1', '26', '100'].join('.')}";`)).toEqual([]);
  });

  it("does not flag Blockbench's format numbers", () => {
    expect(
      at(`const a = { format_version: '${['1', '21', '20'].join('.')}' }; const b = '1.12.0';`),
    ).toEqual([]);
    expect(at("const c = '4.10'; const d = '1.8.0';")).toEqual([]);
  });

  it("does not flag the schemas' one-digit patches or the tests' made-up ids", () => {
    expect(
      at("const a = '1.21.9'; const b = '1.20.1'; const c = 'mc-1.0'; const d = 'mc-1.2';"),
    ).toEqual([]);
  });

  it('leaves 1.90.1, the invented older test version, free', () => {
    expect(at("const v = '1.90.1'; const id = 'mc-1.90.1';")).toEqual([]);
  });

  it('honours msm-allow-version and leaves the target packages free', () => {
    expect(at(`const v = '${older}'; // msm-allow-version: the older target's own words`)).toEqual(
      [],
    );
    expect(at(`const v = '${older}';`, `packages/targets/mc-${older}/src/target.ts`)).toEqual([]);
  });
});

describe('findConversionFacts (ADR 0146 A9)', () => {
  // Built at runtime so this file never holds the literals themselves.
  const bedrock = ['1', '26', '60'].join('.');
  const bedrockFormat = ['BEDROCK', 'R26', '60'].join('_');
  const javaFormat = ['JAVA', '26', '3'].join('_');
  const at = (content: string, path = 'packages/interop/src/convert/a.ts') =>
    findConversionFacts([{ path, content }]);

  it('flags a Bedrock version and a Chunker format name in package and app sources', () => {
    expect(at(`const v = '${bedrock}';`)).toHaveLength(1);
    expect(at(`const v = '${['1', '21', '130'].join('.')}';`)).toHaveLength(1);
    expect(at(`run('-f', '${bedrockFormat}');`)).toHaveLength(1);
    expect(at(`run('-f', '${['BEDROCK', 'R12'].join('_')}');`)).toHaveLength(1);
    expect(at(`run('-f', '${['BEDROCK', '1', '26', '60'].join('_')}');`)).toHaveLength(1);
    expect(at(`run('-f', '${javaFormat}');`)).toHaveLength(1);
    expect(at(`run('-f', '${['JAVA', '1', '21', '11'].join('_')}');`)).toHaveLength(1);
    const violations = at(`const ok = 1;\nconst f = '${javaFormat}';\n`, 'app/src/main/convert.ts');
    expect(violations[0]?.kind).toBe('conversion-fact');
    expect(violations[0]?.message).toContain('app/src/main/convert.ts:2');
  });

  it('leaves the target packages, the tests and marked lines free', () => {
    const content = `const f = '${bedrockFormat}'; const v = '${bedrock}';`;
    expect(at(content, 'packages/targets/mc-x/src/conversion-facts/shared.ts')).toEqual([]);
    expect(at(content, 'packages/interop/test/convert/run.test.ts')).toEqual([]);
    expect(at(content, 'app/src/main/services/convert.test.ts')).toEqual([]);
    expect(at(content, 'app/src/renderer/src/test/setup.ts')).toEqual([]);
    expect(at(content, 'docs/notes.ts')).toEqual([]);
    expect(at(`${content} // msm-allow-version`)).toEqual([]);
    expect(isTestPath('packages/interop/src/latest/a.ts')).toBe(false);
    expect(isTestPath('packages/interop/src/contest.ts')).toBe(false);
  });

  it('does not flag other names and numbers', () => {
    expect(
      at(
        "const a = '1.26.0'; const b = '1.46.0'; const c = '1.21.9'; const d = '11.26.60'; " +
          'const JAVA_25 = 25; const JAVA_HOME = 1; const BEDROCK_READER = 2; ' +
          "const e = 'MY_BEDROCK_R'; const f = '31.26.60'; const g = '1.26.60.1';",
      ),
    ).toEqual([]);
  });
});

describe('the shared migration engine (ADR 0136 D3)', () => {
  const real = JSON.parse(
    readFileSync(new URL('./layers.json', import.meta.url), 'utf8'),
  ) as LayerMap;
  const literal = ['26', '3'].join('.');

  it('may depend on the plugin API only, and targets may depend on it but not on each other', () => {
    const violations = checkLayers(
      [
        {
          name: '@msm/target-migrate',
          dir: 'packages/targets/migrate',
          dependencies: ['@msm/plugin-api'],
        },
        {
          name: '@msm/target-mc-x',
          dir: 'packages/targets/mc-x',
          dependencies: ['@msm/plugin-api', '@msm/target-migrate'],
        },
      ],
      real,
    );
    expect(violations).toEqual([]);
    const wrong = checkLayers(
      [
        {
          name: '@msm/target-migrate',
          dir: 'packages/targets/migrate',
          dependencies: ['@msm/target-mc-x', '@msm/schemas', '@msm/core', '@msm/targets'],
        },
        {
          name: '@msm/target-mc-x',
          dir: 'packages/targets/mc-x',
          dependencies: ['@msm/target-mc-y'],
        },
      ],
      real,
    );
    expect(wrong.map((v) => v.message.split(' must not depend on ')[1]?.split(' ')[0])).toEqual([
      '@msm/target-mc-x',
      '@msm/schemas',
      '@msm/core',
      '@msm/targets',
      '@msm/target-mc-y',
    ]);
  });

  it('is grepped for version literals, unlike the target packages', () => {
    const violations = findVersionFacts([
      { path: 'packages/targets/migrate/src/engine.ts', content: `const v = '${literal}';` },
      { path: 'packages/targets/migrate/test/a.test.ts', content: `const t = 'mc-${literal}';` },
      { path: 'packages/targets/mc-x/src/target.ts', content: `const v = '${literal}';` },
    ]);
    expect(violations.map((v) => v.message.split(':')[0])).toEqual([
      'packages/targets/migrate/src/engine.ts',
      'packages/targets/migrate/test/a.test.ts',
    ]);
  });

  it('imports no target and no file outside its folder', () => {
    const violations = findEngineImports([
      {
        path: 'packages/targets/migrate/src/engine.ts',
        content: [
          "import type { Json } from '@msm/plugin-api';",
          "import { walk } from './walk';",
          "import { x } from '../../mc-x/src/removed-ids';",
          "export { y } from '@msm/target-mc-x';",
          "const z = await import('@msm/targets');",
        ].join('\n'),
      },
      {
        path: 'packages/targets/migrate/src/steps/ids.ts',
        content: "import type { IdStep } from '../types';",
      },
      {
        path: 'packages/targets/mc-x/src/migrate.ts',
        content: "import { x } from '@msm/target-migrate';",
      },
    ]);
    expect(violations.map((v) => v.message)).toEqual([
      'packages/targets/migrate/src/engine.ts:3: the migration engine must not import ../../mc-x/src/removed-ids',
      'packages/targets/migrate/src/engine.ts:4: the migration engine must not import @msm/target-mc-x',
      'packages/targets/migrate/src/engine.ts:5: the migration engine must not import @msm/targets',
    ]);
  });
});

describe('the shared Java project generator (ADR 0157)', () => {
  const real = JSON.parse(
    readFileSync(new URL('./layers.json', import.meta.url), 'utf8'),
  ) as LayerMap;
  const literal = ['26', '3'].join('.');

  it('may depend on the plugin API only, and targets may depend on it', () => {
    expect(
      checkLayers(
        [
          {
            name: '@msm/target-java-project',
            dir: 'packages/targets/java-project',
            dependencies: ['@msm/plugin-api'],
          },
          {
            name: '@msm/target-mc-x',
            dir: 'packages/targets/mc-x',
            dependencies: ['@msm/plugin-api', '@msm/target-java-project'],
          },
        ],
        real,
      ),
    ).toEqual([]);
    const wrong = checkLayers(
      [
        {
          name: '@msm/target-java-project',
          dir: 'packages/targets/java-project',
          dependencies: ['@msm/target-mc-x', '@msm/target-migrate'],
        },
      ],
      real,
    );
    expect(wrong).toHaveLength(2);
  });

  it('is grepped for version literals, but not its synced runtime copies', () => {
    const violations = findVersionFacts([
      {
        path: 'packages/targets/java-project/src/blocks.ts',
        content: `// the ${literal} name map`,
      },
      {
        path: 'packages/targets/java-project/src/runtime-sources.generated.ts',
        content: `${SYNCED_HEADER} from \`engine-mod/\`.\n */\nconst a = '${literal}';`,
      },
      {
        path: 'packages/targets/java-project/src/copied.ts',
        content: `/**\n * Hand-written.\n */\nconst a = '${literal}';`,
      },
      {
        path: 'packages/targets/mc-x/src/java-project/seams.ts',
        content: `const a = '${literal}';`,
      },
    ]);
    expect(violations.map((v) => v.message.split(':')[0])).toEqual([
      'packages/targets/java-project/src/blocks.ts',
      'packages/targets/java-project/src/copied.ts',
    ]);
  });

  it('starts its synced header as the sync tool writes it', () => {
    expect(GENERATED_HEADER).toBe(SYNCED_HEADER);
  });

  it('imports no target', () => {
    const violations = findEngineImports([
      {
        path: 'packages/targets/java-project/src/generate.ts',
        content: [
          "import type { JavaProjectInput } from '@msm/plugin-api';",
          "import { x } from '../../mc-x/src/sound-types';",
          "import { y } from '@msm/target-mc-x';",
        ].join('\n'),
      },
    ]);
    expect(violations.map((v) => v.message)).toEqual([
      'packages/targets/java-project/src/generate.ts:2: the shared Java project generator must not import ../../mc-x/src/sound-types',
      'packages/targets/java-project/src/generate.ts:3: the shared Java project generator must not import @msm/target-mc-x',
    ]);
  });
});

describe('the version pattern beyond 26', () => {
  it('flags later versions written as strings or target ids, not other numbers', () => {
    const flagged = (content: string) =>
      findVersionFacts([{ path: 'packages/core/src/a.ts', content }]).length;
    for (const line of [
      "const v = '27.1';",
      'const v = "27.1.1";',
      'const v = `30.2-snapshot-3`;',
      'const id = mc-27.1;',
      "const id = 'mc-41.2';",
    ]) {
      expect(flagged(line), line).toBe(1);
    }
    for (const line of [
      "seedJava(fs, 'a-31', '31.0.1');",
      "parse('forge-47.2.0');",
      "const mcVersion = '99.1';",
      'teleport({ x: 30.5, y: 0, z: 30.5 });',
      '// 87.8 % first',
      "const v = '27.0';",
    ]) {
      expect(flagged(line), line).toBe(0);
    }
  });
});

describe('parseWorkspaceGlobs', () => {
  it('reads the packages block list only', () => {
    const yaml = 'packages:\n  - app\n  - \'packages/*\'\n  - "tools"\n\ncatalog:\n  vite: 1.0.0\n';
    expect(parseWorkspaceGlobs(yaml)).toEqual(['app', 'packages/*', 'tools']);
  });
});

describe('Gradle facts of engine-mod and engine-mod/parity', () => {
  const engine = [
    '# Fabric',
    'minecraft_version=1.0',
    'loader_version=0.1.0',
    'loom_version = 2.0.0',
    'fabric_api_version=0.9.0+1.0',
    'mod_version=0.6.0',
  ].join('\n');

  it('parses properties, skipping comments', () => {
    const props = parseProperties(engine);
    expect(props.get('loom_version')).toBe('2.0.0');
    expect(props.has('# Fabric')).toBe(false);
    expect(props.size).toBe(5);
  });

  it('passes when the shared keys agree, whatever else differs', () => {
    expect(
      compareGradleFacts(engine, engine.replace('mod_version=0.6.0', 'mod_version=0.0.0')),
    ).toEqual([]);
  });

  it('reports a differing and a missing key', () => {
    const parity = engine
      .replace('loader_version=0.1.0', 'loader_version=0.2.0')
      .replace('loom_version = 2.0.0', '');
    const violations = compareGradleFacts(engine, parity);
    expect(violations.map((v) => v.kind)).toEqual(['gradle-facts', 'gradle-facts']);
    expect(violations[0]?.message).toContain(
      'loader_version: engine-mod/gradle.properties has 0.1.0',
    );
    expect(violations[1]?.message).toContain('has (missing)');
  });

  it('holds for the repository', () => {
    const read = (path: string): string =>
      readFileSync(new URL(`../../engine-mod/${path}`, import.meta.url), 'utf8');
    expect(compareGradleFacts(read('gradle.properties'), read('parity/gradle.properties'))).toEqual(
      [],
    );
  });
});

describe("the targets' Fabric facts against engine-mod/versions (B1211)", () => {
  const target = [
    "const MC_VERSION = '1.0';",
    '',
    'export const target = {',
    "  id: 'mc-1.0',",
    '  mcVersion: MC_VERSION,',
    '  java: 21,',
    '  geckolib: {',
    "    loader: 'not this one',",
    '  },',
    '  fabric: {',
    "    loader: '0.1.0',",
    "    api: '0.9.0+1.0',",
    '    apiModrinth: {',
    "      versionId: 'abc',",
    '    },',
    "    loom: '2.0.0',",
    "    minecraftDependency: '~1.0',",
    '  },',
    '};',
  ].join('\n');
  const properties = [
    '# Per-version facts',
    'minecraft_version=1.0',
    'loader_version=0.1.0',
    'fabric_api_version=0.9.0+1.0',
    'loom_version=2.0.0',
    'minecraft_dependency=~1.0',
    'java_release=21',
  ].join('\n');

  it('reads literals, a bound name and members of the fabric block only', () => {
    expect(readTargetString(target, 'mcVersion')).toBe('1.0');
    expect(readTargetString(target, 'fabric.loader')).toBe('0.1.0');
    expect(readTargetString(target, 'fabric.api')).toBe('0.9.0+1.0');
    expect(readTargetString(target, 'fabric.minecraftDependency')).toBe('~1.0');
    expect(readTargetString(target, 'java')).toBe('21');
    expect(readTargetString(target.replace('  fabric: {', '  other: {'), 'fabric.loom')).toBe(
      undefined,
    );
  });

  it('passes when every fact agrees', () => {
    expect(compareTargetFabricFacts('t.ts', target, 'p.properties', properties)).toEqual([]);
  });

  it("reads mcVersion from an older target's identity module", () => {
    const spread = target
      .replace('  mcVersion: MC_VERSION,', '  ...identity,')
      .replace('  java: 21,\n', '');
    expect(readTargetString(spread, 'mcVersion')).toBe(undefined);
    const identity =
      "export const identity = {\n  id: 'mc-1.0',\n  mcVersion: '1.0',\n  java: 21,\n};";
    expect(
      compareTargetFabricFacts('t.ts', withIdentity(spread, identity), 'p.properties', properties),
    ).toEqual([]);
    expect(withIdentity(spread, undefined)).toBe(spread);
  });

  it('finds the fabric block, so a target without one is skipped', () => {
    expect(FABRIC_BLOCK.test(target)).toBe(true);
    expect(FABRIC_BLOCK.test(target.replace('  fabric: {', '  other: {'))).toBe(false);
    // A nested member of that name is not the target's block.
    expect(FABRIC_BLOCK.test('  items: {\n    fabric: {\n')).toBe(false);
  });

  it("reports a runtime built for another Java than the target's game (B1382)", () => {
    expect(
      compareTargetFabricFacts(
        't.ts',
        target,
        'p.properties',
        properties.replace('java_release=21', 'java_release=25'),
      ).map((v) => v.message),
    ).toEqual(['java: t.ts has 21, java_release in p.properties has 25']);
  });

  it('reports a differing and a missing fact', () => {
    const violations = compareTargetFabricFacts(
      't.ts',
      target.replace("loom: '2.0.0'", "loom: '2.0.1'"),
      'p.properties',
      properties.replace('minecraft_dependency=~1.0', ''),
    );
    expect(violations.map((v) => v.message)).toEqual([
      'fabric.loom: t.ts has 2.0.1, loom_version in p.properties has 2.0.0',
      'fabric.minecraftDependency: t.ts has ~1.0, minecraft_dependency in p.properties has (missing)',
    ]);
  });

  it('holds for the repository', () => {
    const root = new URL('../..', import.meta.url).pathname;
    expect(run(root).filter((v) => v.kind === 'target-fabric-facts')).toEqual([]);
  });
});

describe("the targets' NeoForge facts against engine-mod/versions (B1408)", () => {
  const facts = [
    "import type { NeoForgeFacts } from '@msm/plugin-api';",
    '',
    'export const neoforgeFacts: NeoForgeFacts = {',
    "  version: '1.0.1-beta',",
    "  channel: 'beta',",
    "  buildTool: { pluginId: 'net.neoforged.moddev', version: '2.0.1' },",
    "  modsToml: { minecraft: '[1.0,1.1)', neoforge: '[1.0.1-beta,)', loaderVersion: '[1,)' },",
    '  geckolib: {',
    "    version: '5.0',",
    '    file: {',
    "      versionId: 'xyz',",
    "      fileName: 'geckolib.jar',",
    '    },',
    '  },',
    "  fml: '13.0.0',",
    '};',
  ].join('\n');
  const properties = [
    'minecraft_version=1.0',
    'neoforge_version=1.0.1-beta',
    'moddev_version=2.0.1',
    'neoforge_minecraft_dependency=[1.0,1.1)',
    'neoforge_geckolib_modrinth_version_id=xyz',
  ].join('\n');

  it('reads the top-level version, members of one-line blocks and of nested blocks', () => {
    expect(readNeoForgeFact(facts, 'version')).toBe('1.0.1-beta');
    expect(readNeoForgeFact(facts, 'buildTool.version')).toBe('2.0.1');
    expect(readNeoForgeFact(facts, 'modsToml.minecraft')).toBe('[1.0,1.1)');
    expect(readNeoForgeFact(facts, 'geckolib.file.versionId')).toBe('xyz');
    expect(readNeoForgeFact(facts, 'geckolib.version')).toBe('5.0');
    expect(
      readNeoForgeFact(facts.replace('  geckolib: {', '  other: {'), 'geckolib.file.versionId'),
    ).toBe(undefined);
  });

  it('passes when every fact agrees, and reports one that differs', () => {
    expect(compareTargetNeoForgeFacts('f.ts', facts, 'p.properties', properties)).toEqual([]);
    const violations = compareTargetNeoForgeFacts(
      'f.ts',
      facts,
      'p.properties',
      properties.replace('moddev_version=2.0.1', 'moddev_version=2.0.2'),
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]?.kind).toBe('target-neoforge-facts');
    expect(violations[0]?.message).toContain('buildTool.version: f.ts has 2.0.1');
  });

  it('wants the keys blank for a target without NeoForge facts', () => {
    const blank = [
      'minecraft_version=1.0',
      'neoforge_version=',
      'moddev_version=',
      'neoforge_minecraft_dependency=',
      'neoforge_geckolib_modrinth_version_id=',
    ].join('\n');
    expect(compareTargetNeoForgeFacts('f.ts', undefined, 'p.properties', blank)).toEqual([]);
    expect(
      compareTargetNeoForgeFacts('f.ts', undefined, 'p.properties', 'minecraft_version=1.0'),
    ).toEqual([]);
    expect(compareTargetNeoForgeFacts('f.ts', undefined, 'p.properties', properties)).toHaveLength(
      4,
    );
  });

  it('holds for the repository', () => {
    const read = (path: string): string =>
      readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    for (const line of ['26.3', '26.4']) {
      expect(
        compareTargetNeoForgeFacts(
          'facts',
          read(`packages/targets/mc-${line}/src/neoforge-facts.ts`),
          'properties',
          read(`engine-mod/versions/${line}.properties`),
        ),
      ).toEqual([]);
    }
  });
});

describe("the runtime's loader seams (ADR 0159 D2, B1404)", () => {
  const shared = 'engine-mod/src/main/java/dev/mcsupermods/runtime/registry/Thing.java';
  const at = (path: string, content: string) => findLoaderNames([{ path, content }]);

  it('fails a loader import in the shared code', () => {
    const found = at(shared, 'package a;\nimport net.fabricmc.api.ModInitializer;\n');
    expect(found).toHaveLength(1);
    expect(found[0]?.kind).toBe('loader-name');
    expect(found[0]?.message).toContain('Thing.java:2');
    expect(at(shared, 'import net.neoforged.fml.common.Mod;')).toHaveLength(1);
    expect(
      at(
        shared,
        '        net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents.SERVER_STOPPED.register(s -> {});',
      ),
    ).toHaveLength(1);
  });

  it('fails a loader name in a version overlay and a unit test too', () => {
    expect(
      at('engine-mod/src/mc/99.0/java/dev/X.java', 'import net.fabricmc.loader.api.FabricLoader;'),
    ).toHaveLength(1);
    expect(
      at('engine-mod/src/test/java/dev/X.java', 'import net.fabricmc.loader.api.FabricLoader;'),
    ).toHaveLength(1);
  });

  it('fails each call that compiles only with Fabric API in the shared code', () => {
    const lines = [
      'player.getAttached(TYPE);',
      'level.getAttachedOrElse(TYPE, EMPTY);',
      'level.setAttached(TYPE, index);',
      'level.removeAttached(TYPE);',
      'return server.globalAttachments();',
      'BlockEntityType.SIGN.addValidBlock(block);',
      'EntityRenderers.register(registry, type, provider);',
      'BlockEntityRenderers.register(registry, type, provider);',
      'MenuScreens.register(type, screen);',
    ];
    expect(LOADER_ONLY_CALLS).toHaveLength(lines.length);
    for (const line of lines) expect(at(shared, line), line).toHaveLength(1);
    expect(at(shared, 'Attachments.getOrElse(level, TYPE, EMPTY);')).toEqual([]);
    expect(at(shared, 'EntityRendererRegistration.register(type, provider);')).toEqual([]);
  });

  it("lets a loader's folder name its own loader and its calls, not another loader", () => {
    const fabric = 'engine-mod/src/loader/fabric/java/dev/mcsupermods/runtime/platform/Seam.java';
    expect(
      at(fabric, 'import net.fabricmc.api.ModInitializer;\nlevel.getAttachedOrElse(T, E);'),
    ).toEqual([]);
    expect(
      at(
        'engine-mod/src/loader/fabric/mc/99.0/java/dev/X.java',
        'return server.globalAttachments();',
      ),
    ).toEqual([]);
    expect(at(fabric, 'import net.neoforged.fml.common.Mod;')).toHaveLength(1);
    expect(
      at(
        'engine-mod/src/loader/neoforge/java/dev/X.java',
        'import net.fabricmc.api.ModInitializer;',
      ),
    ).toHaveLength(1);
  });

  it('allows no shared folder since the seam move of the GameTests, a list that may only shrink', () => {
    // B1405 emptied the list (B1404 held the two GameTest folders); no folder is ever added to it.
    expect(LOADER_ALLOWED_DIRS).toEqual([]);
    expect(isLoaderAllowedPath('engine-mod/src/gametest/java/dev/X.java')).toBe(false);
    expect(isLoaderAllowedPath('engine-mod/src/mc/99.0/gametest/dev/X.java')).toBe(false);
    expect(isLoaderAllowedPath('engine-mod/src/main/java/dev/X.java')).toBe(false);
    expect(
      at(
        'engine-mod/src/gametest/java/dev/X.java',
        'import net.fabricmc.fabric.api.gametest.v1.GameTest;',
      ),
    ).toHaveLength(1);
    expect(
      at('engine-mod/src/mc/99.0/gametest/dev/X.java', 'import net.fabricmc.api.ModInitializer;'),
    ).toHaveLength(1);
    expect(
      at(
        'engine-mod/src/loader/fabric/gametest/dev/X.java',
        'import net.fabricmc.fabric.api.gametest.v1.GameTest;',
      ),
    ).toEqual([]);
  });

  it('ignores files that are not Java under engine-mod/src and engine-mod/parity/src', () => {
    expect(at('engine-mod/src/main/resources/fabric.mod.json', '"net.fabricmc"')).toEqual([]);
    expect(
      at('engine-mod/parity/src/loader/fabric/resources/fabric.mod.json', '"net.fabricmc"'),
    ).toEqual([]);
    expect(
      at('engine-mod/parity/neoforge/build.gradle.kts', 'import net.neoforged.fml.common.Mod;'),
    ).toEqual([]);
  });

  it('holds the parity GameTests to the same rule since their seam move (B1413)', () => {
    const found = at(
      'engine-mod/parity/src/main/java/dev/mcsupermods/parity/X.java',
      'import net.fabricmc.fabric.api.gametest.v1.GameTest;',
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain('the shared parity code');
    expect(found[0]?.message).toContain('engine-mod/parity/src/loader/<loader>/');
    expect(
      at('engine-mod/parity/src/mc/99.0/java/dev/X.java', 'import net.neoforged.fml.common.Mod;'),
    ).toHaveLength(1);
    expect(
      at('engine-mod/parity/src/main/java/dev/X.java', 'level.setAttached(T, v);'),
    ).toHaveLength(1);
    expect(
      at(
        'engine-mod/parity/src/loader/fabric/java/dev/X.java',
        'import net.fabricmc.fabric.api.event.player.UseEntityCallback;',
      ),
    ).toEqual([]);
    expect(
      at(
        'engine-mod/parity/src/loader/neoforge/java/dev/X.java',
        'import net.neoforged.neoforge.common.NeoForge;',
      ),
    ).toEqual([]);
    expect(
      at(
        'engine-mod/parity/src/loader/neoforge/java/dev/X.java',
        'import net.fabricmc.api.ModInitializer;',
      ),
    ).toHaveLength(1);
  });

  it('finds no loader name in the repository', () => {
    const root = new URL('../..', import.meta.url).pathname;
    expect(run(root).filter((v) => v.kind === 'loader-name')).toEqual([]);
  });
});
