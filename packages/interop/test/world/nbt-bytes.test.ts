import {
  NbtByte,
  NbtByteArray,
  NbtCompound,
  NbtDouble,
  NbtFile,
  NbtFloat,
  NbtInt,
  NbtIntArray,
  NbtList,
  NbtLong,
  NbtLongArray,
  NbtShort,
  NbtString,
  type NbtTag,
} from 'deepslate/nbt';
import { describe, expect, it } from 'vitest';
import {
  copyCompound,
  type EntryRule,
  NbtBytesError,
  NbtSink,
  NbtType,
  nbtBytes,
  ROOT_HEAD,
  rootPayload,
  skipPayload,
  stringAt,
  walkCompound,
  walkCompoundList,
} from '../../src/world/nbt-bytes';

/** A compound with a tag of every type, nested lists and compounds, and a name that is not ASCII. */
function everything(): NbtCompound {
  return new NbtCompound()
    .set('byte', new NbtByte(-3))
    .set('short', new NbtShort(-300))
    .set('int', new NbtInt(70000))
    .set('long', new NbtLong(-5n))
    .set('float', new NbtFloat(1.5))
    .set('double', new NbtDouble(-2.25))
    .set('bytes', new NbtByteArray([1, 2, 3]))
    .set('text', new NbtString('Größe ☃'))
    .set('ints', new NbtIntArray([1, -2, 3]))
    .set('longs', new NbtLongArray([1n, -2n]))
    .set('empty', new NbtList<NbtTag>([]))
    .set('doubles', new NbtList([new NbtDouble(1), new NbtDouble(2)]))
    .set('lists', new NbtList<NbtTag>([new NbtList([new NbtString('a')]), new NbtList<NbtTag>([])]))
    .set(
      'things',
      new NbtList<NbtTag>([
        new NbtCompound().set('n', new NbtInt(1)),
        new NbtCompound().set('n', new NbtInt(2)).set('inner', new NbtCompound()),
      ]),
    )
    .set('näme', new NbtCompound().set('', new NbtString('bare')));
}

const bytesOf = (tree: NbtCompound): Uint8Array =>
  new NbtFile('', tree, 'none', false, undefined).write();
const treeOf = (bytes: Uint8Array): NbtCompound =>
  NbtFile.read(bytes, { compression: 'none' }).root;

describe('the NBT byte walker', () => {
  it('walks every tag type and ends where the file ends', () => {
    const bytes = bytesOf(everything());
    const nbt = nbtBytes(bytes);
    const names: string[] = [];
    const end = walkCompound(nbt, rootPayload(nbt), (name) => {
      names.push(name);
    });
    expect(names).toEqual([...everything().keys()]);
    expect(end).toBe(bytes.length);
    expect(skipPayload(nbt, rootPayload(nbt), NbtType.compound)).toBe(bytes.length);
  });

  it('reads strings, also past ASCII, and lists of compounds', () => {
    const nbt = nbtBytes(bytesOf(everything()));
    const found: Record<string, unknown> = {};
    walkCompound(nbt, rootPayload(nbt), (name, type, payload) => {
      if (name === 'text') found.text = stringAt(nbt, payload);
      if (name === 'things' && type === NbtType.list) {
        const seen: number[] = [];
        const after = walkCompoundList(nbt, payload, (item, index) => {
          walkCompound(nbt, item, (key, _type, at) => {
            if (key === 'n') seen.push(index * 10 + nbt.view.getInt32(at));
          });
        });
        found.things = seen;
        return after;
      }
      // A list of another item type is stepped over whole.
      if (name === 'doubles') return walkCompoundList(nbt, payload, () => expect.unreachable());
    });
    expect(found).toEqual({ text: 'Größe ☃', things: [1, 12] });
  });

  it('copies a compound unchanged but for its rules', () => {
    const bytes = bytesOf(everything());
    const nbt = nbtBytes(bytes);
    const copy = (rules: Map<string, EntryRule>, extra?: (sink: NbtSink) => void): Uint8Array => {
      // A sink that starts far too small, so every kind of write has to grow it.
      const sink = new NbtSink(1);
      sink.copy(ROOT_HEAD);
      copyCompound(nbt, rootPayload(nbt), sink, rules);
      extra?.(sink);
      sink.u8(NbtType.end);
      return sink.finish();
    };
    expect(copy(new Map())).toEqual(bytes);

    const changed = treeOf(
      copy(
        new Map<string, EntryRule>([
          ['longs', 'drop'],
          ['things', 'drop'],
          ['int', (sink) => sink.intEntry('int', -1)],
          [
            'short',
            (sink, type, payload, start, end) => {
              expect([type, end - payload, payload - start]).toEqual([NbtType.short, 2, 8]);
              sink.copy(nbt.bytes, start, end);
            },
          ],
        ]),
        (sink) => {
          sink.byteEntry('flag', 200);
          sink.stringEntry('späť', 'añadido');
          sink.intArrayEntry('four', Int32Array.of(1, 2, 3, 4));
          sink.head(NbtType.list, 'pos');
          sink.list(NbtType.double, 2);
          sink.f64(0.5);
          sink.f64(-1e300);
          sink.head(NbtType.list, 'none');
          sink.list(NbtType.compound, 0);
        },
      ),
    );
    const expected = everything();
    expected.delete('longs');
    expected.delete('things');
    expected
      .set('int', new NbtInt(-1))
      .set('flag', new NbtByte(-56))
      .set('späť', new NbtString('añadido'))
      .set('four', new NbtIntArray([1, 2, 3, 4]))
      .set('pos', new NbtList([new NbtDouble(0.5), new NbtDouble(-1e300)]))
      .set('none', new NbtList<NbtTag>([]));
    expect(changed.toString()).toBe(expected.toString());
  });

  it('refuses what is not NBT instead of reading past it', () => {
    const bytes = bytesOf(everything());
    const walkAll = (data: Uint8Array): number => {
      const nbt = nbtBytes(data);
      return skipPayload(nbt, rootPayload(nbt), NbtType.compound);
    };
    for (const cut of [5, 40, 90, bytes.length - 1]) {
      expect(() => walkAll(bytes.subarray(0, cut)), String(cut)).toThrow();
    }
    expect(() => rootPayload(nbtBytes(new Uint8Array([8, 0, 0])))).toThrow(NbtBytesError);
    expect(() => rootPayload(nbtBytes(new Uint8Array(0)))).toThrow(NbtBytesError);
    // An unknown tag type, an array longer than the file, and nesting past the limit.
    expect(() => walkAll(new Uint8Array([10, 0, 0, 99, 0, 0, 0]))).toThrow(NbtBytesError);
    expect(() => walkAll(new Uint8Array([10, 0, 0, 12, 0, 0, 0x7f, 0, 0, 0, 0]))).toThrow(
      NbtBytesError,
    );
    const deep = new Uint8Array(3 + 600 * 3);
    deep.set([10, 0, 0]);
    for (let i = 0; i < 600; i += 1) deep.set([10, 0, 0], 3 + i * 3);
    expect(() => walkAll(deep)).toThrow('nested too deep');
  });
});
