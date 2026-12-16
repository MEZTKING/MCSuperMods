import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');
const BEDROCK = join(SRC, 'bedrock');

/** The module specifiers a source file imports or re-exports. */
function specifiers(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  const found: string[] = [];
  const patterns = [
    /^\s*(?:import|export)\b[^;'"]*?\bfrom\s*['"]([^'"]+)['"]/gm,
    /^\s*import\s*['"]([^'"]+)['"]/gm,
    /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) found.push(match[1] as string);
  }
  return found;
}

function resolveRelative(from: string, specifier: string): string {
  const base = resolve(dirname(from), specifier);
  for (const candidate of [`${base}.ts`, join(base, 'index.ts'), base]) {
    if (existsSync(candidate) && candidate.endsWith('.ts')) return candidate;
  }
  throw new Error(`cannot resolve ${specifier} from ${from}`);
}

/** Every source file reachable from `entry`, and every package it imports. */
function closure(entry: string): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (files.has(file)) continue;
    files.add(file);
    for (const specifier of specifiers(file)) {
      if (specifier.startsWith('.')) queue.push(resolveRelative(file, specifier));
      else packages.add(specifier);
    }
  }
  return { files, packages };
}

function isBuiltin(specifier: string): boolean {
  return (
    specifier.startsWith('node:') || builtinModules.includes(specifier.split('/')[0] as string)
  );
}

function isDeepslate(specifier: string): boolean {
  return specifier === 'deepslate' || specifier.startsWith('deepslate/');
}

describe('bedrock/: what it may import', () => {
  const sources = readdirSync(BEDROCK).filter((name) => name.endsWith('.ts'));

  it('finds the imports it checks', () => {
    expect(sources.length).toBeGreaterThanOrEqual(11);
    expect(specifiers(join(BEDROCK, 'leveldb.ts'))).toEqual(['fflate', './errors']);
    expect(specifiers(join(BEDROCK, 'node.ts')).filter(isBuiltin).length).toBeGreaterThan(0);
  });

  it('never imports deepslate', () => {
    for (const name of sources) {
      expect(specifiers(join(BEDROCK, name)).filter(isDeepslate), name).toEqual([]);
    }
  });

  it('keeps Node built-ins to node.ts', () => {
    for (const name of sources) {
      if (name === 'node.ts') continue;
      expect(specifiers(join(BEDROCK, name)).filter(isBuiltin), name).toEqual([]);
    }
  });

  it('reaches nothing from its index but its own files, the install paths, the path checks and fflate', () => {
    const { files, packages } = closure(join(BEDROCK, 'index.ts'));
    expect([...packages].sort()).toEqual(['fflate']);
    const reached = [...files].map((file) => relative(SRC, file).split('\\').join('/')).sort();
    expect(reached).toEqual([
      'bedrock/chunk.ts',
      'bedrock/count.ts',
      'bedrock/dev-packs.ts',
      'bedrock/errors.ts',
      'bedrock/index.ts',
      'bedrock/keys.ts',
      'bedrock/level.ts',
      'bedrock/leveldb.ts',
      'bedrock/locations.ts',
      'bedrock/mcstructure.ts',
      'bedrock/mcworld.ts',
      'bedrock/nbt.ts',
      'bedrock/states.ts',
      'bedrock/world-packs.ts',
      'launchers/paths.ts',
      'minecraft-install/fs.ts',
    ]);
  });

  it('leaves the package entry point free of Node built-ins, and exports the reader from it', () => {
    const entry = join(SRC, 'index.ts');
    expect(specifiers(entry)).toContain('./bedrock/index');
    const { files, packages } = closure(entry);
    expect([...packages].filter(isBuiltin)).toEqual([]);
    expect(files.has(join(BEDROCK, 'node.ts'))).toBe(false);
    expect(specifiers(join(SRC, 'node.ts'))).toContain('./bedrock/node');
  });
});
