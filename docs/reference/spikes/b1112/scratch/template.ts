// Throwaway (B1112): a vanilla structure template (.nbt) writer for the place template checks.
import { NbtCompound, NbtFile, NbtInt, NbtList, NbtString, NbtDouble, NbtTag } from 'deepslate/nbt';
import { parseState } from './writer.ts';

export interface TemplateBlock { pos: [number, number, number]; state: string; nbt?: NbtCompound }
export interface TemplateEntity { pos: [number, number, number]; nbt: NbtCompound }

export function templateBytes(dataVersion: number, size: [number, number, number], blocks: TemplateBlock[], entities: TemplateEntity[] = [], keys: 'id' | 'Name' = 'id'): Uint8Array {
  const palette: string[] = [];
  const index = new Map<string, number>();
  const blockList = blocks.map((b) => {
    let i = index.get(b.state);
    if (i === undefined) { i = palette.length; palette.push(b.state); index.set(b.state, i); }
    const c = new NbtCompound();
    c.set('pos', new NbtList(b.pos.map((v) => new NbtInt(v))));
    c.set('state', new NbtInt(i));
    if (b.nbt) c.set('nbt', b.nbt);
    return c;
  });
  const root = new NbtCompound();
  root.set('DataVersion', new NbtInt(dataVersion));
  root.set('size', new NbtList(size.map((v) => new NbtInt(v))));
  root.set('palette', new NbtList(palette.map((s) => {
    const { name, props } = parseState(s);
    const c = new NbtCompound();
    c.set(keys === 'id' ? 'id' : 'Name', new NbtString(name));
    if (props.length > 0) {
      const p = new NbtCompound();
      for (const [k, v] of props) p.set(k, new NbtString(v));
      c.set(keys === 'id' ? 'properties' : 'Properties', p);
    }
    return c;
  })));
  root.set('blocks', new NbtList(blockList));
  root.set('entities', new NbtList(entities.map((e) => {
    const c = new NbtCompound();
    c.set('pos', new NbtList(e.pos.map((v) => new NbtDouble(v))));
    c.set('blockPos', new NbtList(e.pos.map((v) => new NbtInt(Math.floor(v)))));
    c.set('nbt', e.nbt);
    return c;
  })));
  return new NbtFile('', root, 'gzip', false, undefined).write();
}

export function snbt(s: string): NbtCompound {
  return NbtTag.fromString(s) as NbtCompound;
}
