import { describe, expect, it } from 'vitest';
import {
  MAX_MODEL_BYTES,
  MODEL_PROBLEM_CODES,
  meshFromCubes,
  modelFileNeeds,
  modelFormatOf,
  readModel,
  voxelise,
} from '../../src/models';
import {
  BLOCKS,
  bands,
  box,
  glb,
  gltfOf,
  objText,
  soup,
  stlBinary,
  stlText,
  TABLE,
} from './helpers';

const codes = (result: { problems: { code: string }[] }): string[] =>
  result.problems.map((problem) => problem.code);

const text = (value: string): Uint8Array => new TextEncoder().encode(value);

function bounds(positions: Float32Array): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  positions.forEach((value, i) => {
    min[i % 3] = Math.min(min[i % 3] as number, value);
    max[i % 3] = Math.max(max[i % 3] as number, value);
  });
  return {
    min: min.map((v) => Math.round(v * 1e4) / 1e4),
    max: max.map((v) => Math.round(v * 1e4) / 1e4),
  };
}

function cube(): number[] {
  const shape = soup();
  box(shape, [0, 0, 0], [1, 1, 1]);
  return shape.positions;
}

describe('the format and the limit', () => {
  it('goes by the bytes first and the name second', () => {
    const made = gltfOf(Float32Array.from(cube()));
    expect(modelFormatOf('house.GLB')).toBe('glb');
    expect(modelFormatOf('house.stl', glb(made.json, made.bin))).toBe('glb');
    expect(modelFormatOf('house.gltf')).toBe('gltf');
    expect(modelFormatOf('house.fbx')).toBeUndefined();
    expect(codes(readModel('house.fbx', new Uint8Array(10)))).toEqual([
      'buildings.model-unknown-format',
    ]);
  });

  it('refuses a file over 256 MB', () => {
    const result = readModel('big.stl', new Uint8Array(MAX_MODEL_BYTES + 1));
    expect(codes(result)).toEqual(['buildings.model-too-large']);
    expect(result.problems[0]?.message).toContain('257 MB');
  });

  it('names every code once', () => {
    expect(new Set(MODEL_PROBLEM_CODES).size).toBe(MODEL_PROBLEM_CODES.length);
    for (const code of MODEL_PROBLEM_CODES) expect(code.startsWith('buildings.model-')).toBe(true);
  });
});

describe('STL', () => {
  it('reads binary and text to the same triangles', () => {
    const positions = cube();
    const binary = readModel('cube.stl', stlBinary(positions));
    const plain = readModel('cube.stl', stlText(positions));
    expect(binary.mesh?.triangles).toBe(12);
    expect([...(plain.mesh?.positions ?? [])]).toEqual([...(binary.mesh?.positions ?? [])]);
    expect(binary.mesh?.materials).toHaveLength(1);
    expect(binary.mesh?.materials[0]?.hasColour).toBe(false);
  });

  it('reads a binary file whose header starts with the word solid', () => {
    const result = readModel('cube.stl', stlBinary(cube(), 'solid made by a tool that says so'));
    expect(result.problems).toEqual([]);
    expect(result.mesh?.triangles).toBe(12);
  });

  it('reads numbers in every spelling', () => {
    const file = text(
      'solid s\r\nfacet normal 0 0 1\r\n outer loop\r\n vertex 1e0 -2.5E-1 +3\r\n vertex .5 1.25e+1 0.000001\r\n vertex 123456789.125 -0 7\r\n endloop\r\nendfacet\r\nendsolid s\r\n',
    );
    const result = readModel('s.stl', file);
    expect([...(result.mesh?.positions ?? [])]).toEqual([
      ...Float32Array.from([1, -0.25, 3, 0.5, 12.5, 0.000001, 123456789.125, -0, 7]),
    ]);
  });

  it('leaves out a last triangle that is cut off, and refuses what is not STL', () => {
    const whole = new TextDecoder().decode(stlText(cube()));
    const cut = readModel('cut.stl', text(whole.slice(0, whole.lastIndexOf('vertex'))));
    expect(codes(cut)).toEqual(['buildings.model-parts-left-out']);
    expect(cut.mesh?.triangles).toBe(11);
    expect(codes(readModel('no.stl', text('hello')))).toEqual(['buildings.model-corrupt']);
    expect(codes(readModel('no.stl', text('solid nothing\nendsolid nothing\n')))).toEqual([
      'buildings.model-empty',
    ]);
    expect(codes(readModel('short.stl', stlBinary(cube()).subarray(0, 200)))).toEqual([
      'buildings.model-corrupt',
    ]);
  });
});

describe('OBJ', () => {
  it('reads faces of four corners, corners counted from the end, and materials', () => {
    const obj = text(
      [
        'mtllib colours.mtl',
        'v 0 0 0',
        'v 1 0 0',
        'v 1 1 0',
        'v 0 1 0',
        'vt 0 0',
        'vt 1 0',
        'vt 1 1',
        'vt 0 1',
        'vn 0 0 1',
        'usemtl red',
        'f 1/1/1 2/2/1 3/3/1 4/4/1',
        'usemtl nobody',
        'f -4//1 -3//1 -2//1',
        'l 1 2',
        'f 1 2 99',
      ].join('\r\n'),
    );
    expect(modelFileNeeds('a.obj', obj)).toEqual(['colours.mtl']);
    const result = readModel('a.obj', obj, {
      files: (name) =>
        name === 'colours.mtl' ? text('newmtl red\nKd 1 0 0\nnewmtl other\nKd 0 1\n') : undefined,
    });
    expect(codes(result)).toEqual(['buildings.model-parts-left-out']);
    const mesh = result.mesh as NonNullable<typeof result.mesh>;
    expect(mesh.triangles).toBe(3);
    expect([...mesh.positions.subarray(0, 18)]).toEqual([
      0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0,
    ]);
    // v counted from the picture's top.
    expect([...(mesh.uvs as Float32Array).subarray(0, 6)]).toEqual([0, 1, 1, 1, 1, 0]);
    expect(Number.isNaN((mesh.uvs as Float32Array)[12])).toBe(true);
    expect(mesh.materials.map((material) => material.name)).toEqual([
      undefined,
      'red',
      'other',
      'nobody',
    ]);
    expect(mesh.materials[1]).toMatchObject({ colour: [1, 0, 0], hasColour: true, image: -1 });
    expect([...mesh.materialOf]).toEqual([1, 1, 3]);
  });

  it('reads without its material file, in plain grey, and says so', () => {
    const shape = soup();
    box(shape, [0, 0, 0], [1, 1, 1]);
    const result = readModel('a.obj', objText(shape, { mtllib: 'gone.mtl', material: 'wall' }));
    expect(codes(result)).toEqual(['buildings.model-missing-file']);
    expect(result.mesh?.triangles).toBe(12);
    expect(result.mesh?.materials[1]).toMatchObject({ name: 'wall', hasColour: false });
  });

  it('reads a picture name after its options, and one with spaces', () => {
    const obj = text(
      'mtllib m.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl a\nf 1 2 3\nusemtl b\nf 1 2 3\n',
    );
    const mtl = text(
      'newmtl a\nmap_Kd -s 2 2 -o 0.5 -mm 0 1 textures\\wall one.png\nnewmtl b\nKd 0.2 0.2 0.2\nmap_Kd roof.png\n',
    );
    const result = readModel('a.obj', obj, { files: () => mtl });
    expect(result.mesh?.images).toEqual([
      { name: 'textures/wall one.png', uri: 'textures/wall one.png' },
      { name: 'roof.png', uri: 'roof.png' },
    ]);
    // Beside a picture, the file's own grey is not a colour.
    expect(result.mesh?.materials[2]).toMatchObject({
      colour: [1, 1, 1],
      hasColour: false,
      image: 1,
    });
  });

  it('refuses a file with no faces', () => {
    expect(codes(readModel('a.obj', text('v 0 0 0\nv 1 1 1\n')))).toEqual([
      'buildings.model-empty',
    ]);
  });
});

describe('glTF', () => {
  it('puts each mesh where its node stands', () => {
    const made = gltfOf(Float32Array.from(cube()), {
      more: {
        nodes: [
          { children: [1], translation: [10, 0, 0], scale: [2, 2, 2] },
          { mesh: 0, translation: [1, 0, 0], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] },
          { mesh: 0, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 5, 0, 1] },
        ],
        scenes: [{ nodes: [0, 2] }],
      },
    });
    const result = readModel('a.glb', glb(made.json, made.bin));
    expect(result.problems).toEqual([]);
    const mesh = result.mesh as NonNullable<typeof result.mesh>;
    expect(mesh.triangles).toBe(24);
    // A quarter turn about y takes (x, z) to (z, -x); then moved by 1, doubled, moved by 10.
    expect(bounds(mesh.positions.subarray(0, 108))).toEqual({ min: [12, 0, -2], max: [14, 2, 0] });
    expect(bounds(mesh.positions.subarray(108))).toEqual({ min: [0, 5, 0], max: [1, 6, 1] });
  });

  it('keeps the outside out through a mirroring node', () => {
    const made = gltfOf(Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), {
      node: { scale: [-1, 1, 1] },
    });
    const mesh = readModel('a.glb', glb(made.json, made.bin)).mesh as NonNullable<
      ReturnType<typeof readModel>['mesh']
    >;
    const p = mesh.positions;
    const normalZ =
      ((p[3] as number) - (p[0] as number)) * ((p[7] as number) - (p[1] as number)) -
      ((p[4] as number) - (p[1] as number)) * ((p[6] as number) - (p[0] as number));
    expect(normalZ).toBeGreaterThan(0);
  });

  it('reads corner lists, strips and fans, whole numbers scaled, and a file in two parts', () => {
    const corners = Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]);
    const indexed = gltfOf(corners, { indices: Uint32Array.from([0, 1, 2, 2, 1, 3]) });
    expect(readModel('a.glb', glb(indexed.json, indexed.bin)).mesh?.triangles).toBe(2);
    const strip = gltfOf(corners, { mode: 5 });
    const stripMesh = readModel('a.glb', glb(strip.json, strip.bin)).mesh;
    expect([...(stripMesh?.positions ?? [])]).toEqual([
      0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0,
    ]);
    const fan = gltfOf(corners, { mode: 6 });
    expect(readModel('a.glb', glb(fan.json, fan.bin)).mesh?.triangles).toBe(2);
    const lines = gltfOf(corners, { mode: 1 });
    expect(codes(readModel('a.glb', glb(lines.json, lines.bin)))).toEqual([
      'buildings.model-parts-left-out',
      'buildings.model-empty',
    ]);

    // Positions as bytes, normalised, in an interleaved view.
    const bytes = Uint8Array.from([0, 0, 0, 9, 255, 0, 0, 9, 0, 255, 0, 9]);
    const packed = {
      asset: { version: '2.0' },
      buffers: [{ byteLength: 12 }],
      bufferViews: [{ buffer: 0, byteLength: 12, byteStride: 4 }],
      accessors: [{ bufferView: 0, componentType: 5121, normalized: true, count: 3, type: 'VEC3' }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      nodes: [{ mesh: 0 }],
    };
    expect([...(readModel('a.glb', glb(packed, bytes)).mesh?.positions ?? [])]).toEqual([
      0, 0, 0, 1, 0, 0, 0, 1, 0,
    ]);

    // A `.gltf` with its numbers in a file beside it, and inside itself.
    const apart = gltfOf(corners, {
      indices: Uint32Array.from([0, 1, 2]),
      bufferUri: 'my%20shape.bin',
    });
    const file = text(JSON.stringify(apart.json));
    expect(modelFileNeeds('a.gltf', file)).toEqual(['my shape.bin']);
    expect(codes(readModel('a.gltf', file))).toEqual(['buildings.model-missing-file']);
    expect(
      readModel('a.gltf', file, {
        files: (name) => (name === 'my shape.bin' ? apart.bin : undefined),
      }).mesh?.triangles,
    ).toBe(1);
    const inside = gltfOf(corners, {
      bufferUri: `data:application/octet-stream;base64,${Buffer.from(corners.buffer).toString('base64')}`,
    });
    expect(modelFileNeeds('a.gltf', text(JSON.stringify(inside.json)))).toEqual([]);
    expect(readModel('a.gltf', text(JSON.stringify(inside.json))).mesh?.triangles).toBe(1);
  });

  it('reads vertex colours and pictures kept in the file', () => {
    const corners = Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    const colours = Uint8Array.from([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255]);
    const picture = Uint8Array.from([137, 80, 78, 71]);
    const bin = new Uint8Array(36 + 12 + 4);
    bin.set(new Uint8Array(corners.buffer));
    bin.set(colours, 36);
    bin.set(picture, 48);
    const json = {
      asset: { version: '2.0' },
      buffers: [{ byteLength: bin.length }],
      bufferViews: [
        { buffer: 0, byteLength: 36 },
        { buffer: 0, byteOffset: 36, byteLength: 12 },
        { buffer: 0, byteOffset: 48, byteLength: 4 },
      ],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
        { bufferView: 1, componentType: 5121, normalized: true, count: 3, type: 'VEC4' },
      ],
      images: [{ bufferView: 2, mimeType: 'image/png', name: 'wall' }],
      samplers: [{ wrapS: 33071, wrapT: 33648 }],
      textures: [{ source: 0, sampler: 0 }],
      materials: [{ name: 'm', pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, material: 0 }] }],
      nodes: [{ mesh: 0 }],
    };
    const mesh = readModel('a.glb', glb(json, bin)).mesh as NonNullable<
      ReturnType<typeof readModel>['mesh']
    >;
    expect([...(mesh.colours ?? [])]).toEqual([1, 0, 0, 1, 0, 0, 1, 0, 0]);
    expect(mesh.images).toEqual([{ name: 'wall', mimeType: 'image/png', bytes: picture }]);
    expect(mesh.materials[0]).toMatchObject({
      name: 'm',
      image: 0,
      wrapS: 'clamp',
      wrapT: 'mirror',
      hasColour: false,
    });
    expect(voxelise(mesh, { colourTable: TABLE, blocks: BLOCKS, size: 8 }).blocks.palette).toEqual([
      'minecraft:test_red',
    ]);
  });

  it('refuses meshopt and Draco by the extension name alone', () => {
    for (const [name, code] of [
      ['EXT_meshopt_compression', 'buildings.model-meshopt'],
      ['KHR_meshopt_compression', 'buildings.model-meshopt'],
      ['KHR_draco_mesh_compression', 'buildings.model-draco'],
    ] as const) {
      const required = {
        asset: { version: '2.0' },
        extensionsRequired: [name],
        extensionsUsed: [name],
      };
      expect(codes(readModel('a.glb', glb(required))), name).toEqual([code]);
      expect(codes(readModel('a.gltf', text(JSON.stringify(required)))), name).toEqual([code]);
      const used = { asset: { version: '2.0' }, extensionsUsed: [name] };
      expect(codes(readModel('a.glb', glb(used))), name).toEqual([code]);
    }
  });

  it('refuses a skinned mesh, an old version and a damaged file', () => {
    const skinned = gltfOf(Float32Array.from(cube()), {
      node: { skin: 0 },
      more: { skins: [{ joints: [0] }] },
    });
    expect(codes(readModel('a.glb', glb(skinned.json, skinned.bin)))).toEqual([
      'buildings.model-skinned',
    ]);
    const made = gltfOf(Float32Array.from(cube()));
    expect(codes(readModel('a.glb', glb(made.json, made.bin, 1)))).toEqual([
      'buildings.model-unsupported-version',
    ]);
    expect(codes(readModel('a.gltf', text('{"asset":{"version":"1.0"}}')))).toEqual([
      'buildings.model-unsupported-version',
    ]);
    const whole = glb(made.json, made.bin);
    expect(codes(readModel('a.glb', whole.subarray(0, whole.length - 40)))).toEqual([
      'buildings.model-corrupt',
    ]);
    expect(codes(readModel('a.glb', glb(made.json, made.bin.subarray(0, 100))))).toEqual([
      'buildings.model-corrupt',
    ]);
    expect(codes(readModel('a.gltf', text('{ not json')))).toEqual(['buildings.model-corrupt']);
    const wild = gltfOf(Float32Array.from(cube()), { indices: Uint32Array.from([0, 1, 4000]) });
    expect(codes(readModel('a.glb', glb(wild.json, wild.bin)))).toEqual([
      'buildings.model-corrupt',
    ]);
    expect(codes(readModel('a.glb', glb({ asset: { version: '2.0' } })))).toEqual([
      'buildings.model-empty',
    ]);
    // A node that is its own child is read once.
    const loop = gltfOf(Float32Array.from(cube()), { node: { children: [0] } });
    expect(readModel('a.glb', glb(loop.json, loop.bin)).mesh?.triangles).toBe(12);
  });
});

describe('Blockbench cubes', () => {
  const picture = bands(4, [
    [200, 30, 30, 255],
    [200, 30, 30, 255],
    [30, 30, 200, 255],
    [30, 30, 200, 255],
  ]);

  it('stands a cube as it stands in Blockbench: the file with x mirrored', () => {
    const result = meshFromCubes({
      description: { texture_width: 64, texture_height: 64 },
      bones: [
        {
          name: 'root',
          pivot: [0, 0, 0],
          cubes: [{ origin: [2, 0, 4], size: [4, 8, 2], uv: [0, 0] }],
        },
      ],
    });
    expect(result.problems).toEqual([]);
    const mesh = result.mesh as NonNullable<typeof result.mesh>;
    expect(mesh.triangles).toBe(12);
    expect(bounds(mesh.positions)).toEqual({ min: [-6, 0, 4], max: [-2, 8, 6] });
    expect(mesh.images).toEqual([{ name: 'texture' }]);
    // Every face looks out: the voxeliser fills nothing beside the box.
    const blocks = voxelise(mesh, { colourTable: TABLE, blocks: BLOCKS, size: 8, fill: 'solid' });
    expect(blocks.blocks.size).toEqual([4, 8, 2]);
    expect(blocks.stats.blocks).toBe(64);
  });

  it('turns a bone about its pivot, its children with it, and grows a cube by its inflate', () => {
    const result = meshFromCubes({
      description: { texture_width: 16, texture_height: 16 },
      bones: [
        { name: 'arm', pivot: [0, 0, 0], rotation: [0, 0, 90] },
        {
          name: 'hand',
          parent: 'arm',
          pivot: [0, 0, 0],
          cubes: [{ origin: [0, 0, 0], size: [4, 1, 1], uv: [0, 0] }],
        },
        {
          name: 'loose',
          parent: 'nobody',
          pivot: [0, 0, 0],
          cubes: [{ origin: [-1, 20, -1], size: [2, 2, 2], inflate: 0.5, uv: [0, 0] }],
        },
      ],
    });
    const mesh = result.mesh as NonNullable<typeof result.mesh>;
    // The scene's cube runs x -4 to 0; a quarter turn about z takes (x, y) to (-y, x).
    expect(bounds(mesh.positions.subarray(0, 108))).toEqual({ min: [-1, -4, 0], max: [0, 0, 1] });
    expect(bounds(mesh.positions.subarray(108))).toEqual({
      min: [-1.5, 19.5, -1.5],
      max: [1.5, 22.5, 1.5],
    });
  });

  it('colours a cube from its faces on the picture, per face and by box layout', () => {
    const perFace = meshFromCubes({
      description: { texture_width: 4, texture_height: 4 },
      bones: [
        {
          name: 'b',
          pivot: [0, 0, 0],
          cubes: [
            {
              origin: [0, 0, 0],
              size: [8, 8, 8],
              uv: {
                up: { uv: [0, 2], uv_size: [4, 2] },
                north: { uv: [0, 0], uv_size: [4, 2] },
                south: { uv: [0, 0], uv_size: [4, 2] },
                east: { uv: [0, 0], uv_size: [4, 2] },
                west: { uv: [0, 0], uv_size: [4, 2] },
              },
            },
          ],
        },
      ],
    });
    const mesh = perFace.mesh as NonNullable<typeof perFace.mesh>;
    // No `down` face: five faces drawn.
    expect(mesh.triangles).toBe(10);
    const blocks = voxelise(mesh, {
      colourTable: TABLE,
      blocks: BLOCKS,
      size: 8,
      textures: [picture],
    });
    const at = (x: number, y: number, z: number): string | undefined => {
      for (let i = 0; i < blocks.blocks.blocks.length; i += 4) {
        const b = blocks.blocks.blocks;
        if (b[i] === x && b[i + 1] === y && b[i + 2] === z)
          return blocks.blocks.palette[b[i + 3] as number];
      }
      return undefined;
    };
    expect(at(4, 7, 4)).toBe('minecraft:test_blue');
    expect(at(0, 3, 4)).toBe('minecraft:test_red');
    expect(at(4, 3, 7)).toBe('minecraft:test_red');

    // Box layout of a 1 by 1 by 1 cube at 0, 0: the top is the texel at (1, 0), the sides row 1.
    const boxed = meshFromCubes({
      description: { texture_width: 4, texture_height: 2 },
      bones: [
        {
          name: 'b',
          pivot: [0, 0, 0],
          cubes: [{ origin: [0, 0, 0], size: [1, 1, 1], uv: [0, 0] }],
        },
      ],
    });
    const layout = bands(4, [
      [30, 30, 200, 255],
      [200, 30, 30, 255],
    ]);
    const made = voxelise(boxed.mesh as never, {
      colourTable: TABLE,
      blocks: BLOCKS,
      size: 8,
      fill: 'solid',
      textures: [layout],
    });
    const counts: Record<string, number> = {};
    for (let i = 3; i < made.blocks.blocks.length; i += 4) {
      const name = made.blocks.palette[made.blocks.blocks[i] as number] as string;
      counts[name] = (counts[name] ?? 0) + 1;
    }
    expect(made.stats.blocks).toBe(512);
    expect(counts['minecraft:test_blue']).toBeGreaterThan(36);
    expect(counts['minecraft:test_red']).toBeGreaterThan(200);
  });

  it('refuses a model with no cubes and leaves out a cube without a place on the picture', () => {
    expect(
      codes(meshFromCubes({ description: { texture_width: 16, texture_height: 16 } })),
    ).toEqual(['buildings.model-empty']);
    const result = meshFromCubes({
      description: { texture_width: 16, texture_height: 16 },
      bones: [
        {
          name: 'b',
          pivot: [0, 0, 0],
          cubes: [
            { origin: [0, 0, 0], size: [1, 1, 1], uv: [0, 0] },
            { origin: [0, 0, 0], size: [1, 1, 1], uv: undefined as never },
          ],
        },
      ],
    });
    expect(codes(result)).toEqual(['buildings.model-parts-left-out']);
    expect(result.mesh?.triangles).toBe(12);
  });
});
