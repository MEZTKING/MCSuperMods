/**
 * Bedrock identifiers (ADR 0155 D10 as amended by A8): a project element keeps its namespace and
 * path, the characters Bedrock does not take (`/`, `-` and `.`) become the facts' replacement,
 * each change is named, and collisions are checked after it. A reserved namespace (`minecraft`,
 * `minecon`) is never written. Every rule comes from the facts' `identifiers`.
 *
 * Pure and small: the renderer's gatherer uses {@link bedrockIdentifier} for
 * `BedrockLowerContext.bedrockId` and {@link bedrockPictureName} for `pictureOf`, so the names a
 * lowering writes are the ones the assembler checks.
 *
 * Owner: B1303.
 */

import type { BedrockIdentifierFacts } from '@msm/plugin-api';

/** A Java id turned into a Bedrock identifier. @experimental */
export interface BedrockIdentifier {
  /** The Bedrock identifier, `namespace:name`. */
  id: string;
  /** The namespace alone. */
  namespace: string;
  /** The characters that were replaced, sorted, without repeats; empty when none were. */
  replaced: readonly string[];
  /** Whether the namespace is one Bedrock reserves. */
  reserved: boolean;
  /** Whether the result keeps Bedrock's rules (characters and length). */
  valid: boolean;
}

/** Replaces every character of `facts.replaced` in `text`, noting which were found. */
function replaceAll(text: string, facts: BedrockIdentifierFacts, found: Set<string>): string {
  let out = '';
  for (const char of text) {
    if (facts.replaced.includes(char)) {
      found.add(char);
      out += facts.replacement;
    } else {
      out += char;
    }
  }
  return out;
}

/**
 * The Bedrock identifier of a Java id (`namespace:path`; a bare path takes `minecraft`, as Java
 * reads it).
 *
 * @example
 * ```ts
 * bedrockIdentifier('ruby_mod:gems/ruby-block', facts.identifiers).id; // 'ruby_mod:gems_ruby_block'
 * ```
 *
 * @experimental
 */
export function bedrockIdentifier(
  javaId: string,
  facts: BedrockIdentifierFacts,
): BedrockIdentifier {
  const colon = javaId.indexOf(':');
  const javaNamespace = colon < 0 ? 'minecraft' : javaId.slice(0, colon);
  const javaPath = colon < 0 ? javaId : javaId.slice(colon + 1);
  const found = new Set<string>();
  const namespace = replaceAll(javaNamespace, facts, found);
  const name = replaceAll(javaPath, facts, found);
  const id = `${namespace}:${name}`;
  const pattern = new RegExp(facts.pattern);
  const valid =
    namespace !== '' &&
    name !== '' &&
    pattern.test(namespace) &&
    pattern.test(name) &&
    (facts.maxLength === null || id.length <= facts.maxLength);
  return {
    id,
    namespace,
    replaced: [...found].sort(),
    reserved: facts.reserved.includes(namespace),
    valid,
  };
}

/**
 * The short name of a project picture in `terrain_texture.json` or `item_texture.json`
 * (ADR 0155 D10): `<namespace>:<path with the replaced characters changed>`, from the picture's
 * project path (`assets/<ns>/textures/<path>.png`) or its Java texture id (`<ns>:<path>`).
 * `undefined` for anything else.
 *
 * @experimental
 */
export function bedrockPictureName(
  java: string,
  facts: BedrockIdentifierFacts,
): string | undefined {
  const asset = /^assets\/([^/]+)\/textures\/(.+)\.png$/.exec(java);
  const javaId = asset !== null ? `${asset[1]}:${asset[2]}` : java.includes(':') ? java : undefined;
  if (javaId === undefined) return undefined;
  const result = bedrockIdentifier(javaId, facts);
  return result.valid ? result.id : undefined;
}

/**
 * The project path of a picture named by a Java texture id (`<ns>:<path>`), or the path itself
 * when it already is one. @experimental
 */
export function picturePath(java: string): string {
  if (java.startsWith('assets/')) return java;
  const colon = java.indexOf(':');
  const namespace = colon < 0 ? 'minecraft' : java.slice(0, colon);
  const path = colon < 0 ? java : java.slice(colon + 1);
  return `assets/${namespace}/textures/${path}.png`;
}

/** The namespace of a Java id; `minecraft` for a bare path. */
export function namespaceOf(javaId: string): string {
  const colon = javaId.indexOf(':');
  return colon < 0 ? 'minecraft' : javaId.slice(0, colon);
}

/**
 * Bedrock's name of a Java sound event: the namespace, then the path, joined and split by `.`
 * (`ruby_mod:block.ruby/chime` to `ruby_mod.block.ruby.chime`). Bedrock's sound events are not
 * namespaced, so the sounds part writes each event by this name and the resolver answers a
 * `sound` reference with it. @experimental
 */
export function bedrockSoundEvent(javaId: string): string {
  const colon = javaId.indexOf(':');
  const namespace = colon < 0 ? 'minecraft' : javaId.slice(0, colon);
  const path = colon < 0 ? javaId : javaId.slice(colon + 1);
  return `${namespace}.${path.replace(/\//g, '.')}`;
}
