/**
 * The small compounds of a copy (block entities, entities) between their binary form and SNBT,
 * through the structure plugin's codec. Only for small compounds (ADR 0145 A5): nothing here is
 * given a block array.
 */
import { parseSnbt, printSnbt, readNbt, writeNbt } from '@msm/plugin-structures';

/** A compound as the codec holds it. */
export type Compound = ReturnType<typeof parseSnbt>;

/** Reads a binary compound (uncompressed, unnamed root). Throws when the bytes are not NBT. */
export function compoundOf(nbt: Uint8Array): Compound {
  return readNbt(nbt).root;
}

/** Writes a compound in the binary form {@link CopiedBlocks} carries. */
export function bytesOf(compound: Compound): Uint8Array {
  return writeNbt(compound, 'none');
}

/** A binary compound as SNBT. */
export function snbtOf(nbt: Uint8Array): string {
  return printSnbt(compoundOf(nbt));
}

/** A compound as SNBT. */
export function snbtOfCompound(compound: Compound): string {
  return printSnbt(compound);
}

/** SNBT as a binary compound. Throws when the text is not one compound. */
export function bytesOfSnbt(text: string): Uint8Array {
  return bytesOf(parseSnbt(text));
}

/** Sets a member of a compound to a value written as SNBT (`90.0f`, `[I;1,2,3]`). */
export function setFromSnbt(compound: Compound, key: string, value: string): void {
  const tag = parseSnbt(`{v:${value}}`).get('v');
  if (tag !== undefined) compound.set(key, tag);
}

/** A string as SNBT writes it. */
export function quoted(text: string): string {
  return `"${text.replace(/[\\"]/g, '\\$&')}"`;
}
