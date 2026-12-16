// Scratch model of B1409's NeoForge-only part (not committed): neoforge.mods.toml and jar-in-jar metadata.
export interface NeoForgeJarFacts {
  readonly modId: string;
  readonly name: string;
  readonly version: string;
  readonly licence: string;
  readonly credit?: string;
  readonly description?: string;
  readonly minecraftRange: string;
  readonly neoforgeRange: string;
  readonly runtimeVersion: string;
  readonly runtimeFile: string;
  readonly geckolib?: 'optional' | 'required';
}

const q = (s: string): string => JSON.stringify(s);

function dependency(of: string, modId: string, type: string, range: string): string {
  return [`[[dependencies.${of}]]`, `modId = ${q(modId)}`, `type = ${q(type)}`, `versionRange = ${q(range)}`, 'ordering = "NONE"', 'side = "BOTH"', ''].join('\n');
}

export function modsToml(f: NeoForgeJarFacts): string {
  const lines = ['modLoader = "lowcodefml"', 'loaderVersion = "[1,)"', `license = ${q(f.licence)}`, '', '[[mods]]', `modId = ${q(f.modId)}`, `version = ${q(f.version)}`, `displayName = ${q(f.name)}`];
  if (f.credit) lines.push(`credits = ${q(f.credit)}`);
  if (f.description) lines.push(`description = '''${f.description.replaceAll("'''", "'")}'''`);
  lines.push('');
  lines.push(dependency(f.modId, 'neoforge', 'required', f.neoforgeRange));
  lines.push(dependency(f.modId, 'minecraft', 'required', f.minecraftRange));
  lines.push(dependency(f.modId, 'msm_runtime', 'required', `[${f.runtimeVersion},)`));
  if (f.geckolib) lines.push(dependency(f.modId, 'geckolib', f.geckolib, '[0,)'));
  return lines.join('\n');
}

export function jarJarMetadata(f: NeoForgeJarFacts): string {
  return `${JSON.stringify({ jars: [{ identifier: { group: 'dev.mcsupermods', artifact: 'msm_runtime' }, version: { range: `[${f.runtimeVersion},)`, artifactVersion: f.runtimeVersion }, path: `META-INF/jarjar/${f.runtimeFile}`, isObfuscated: false }] }, null, 2)}\n`;
}

export function neoforgeFiles(f: NeoForgeJarFacts, runtime: Uint8Array, shared: ReadonlyMap<string, Uint8Array>): Map<string, Uint8Array> {
  const enc = new TextEncoder();
  const out = new Map<string, Uint8Array>();
  for (const [path, bytes] of shared) if (path !== 'fabric.mod.json' && !path.startsWith('META-INF/jars/')) out.set(path, bytes);
  out.set('META-INF/neoforge.mods.toml', enc.encode(modsToml(f)));
  out.set('META-INF/jarjar/metadata.json', enc.encode(jarJarMetadata(f)));
  out.set(`META-INF/jarjar/${f.runtimeFile}`, runtime);
  return out;
}
