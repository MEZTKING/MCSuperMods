/**
 * One valid and one invalid request and response for every `bedrockExport:*` channel (B1311),
 * for `ipc-contract.test.ts`'s table. A made-up mod only.
 */
import type { BedrockDevPlatform } from '../../src/shared/bedrock-dev';
import type { BedrockExportPlatform } from '../../src/shared/bedrock-export';

const uuids = {
  behaviour: '11111111-1111-4111-8111-111111111111',
  behaviourData: '22222222-2222-4222-8222-222222222222',
  resources: '33333333-3333-4333-8333-333333333333',
  resourcesModule: '44444444-4444-4444-8444-444444444444',
};

/** A made-up block's element with a small lowering and a structure job. */
export const bedrockExportElement = {
  element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
  name: 'Ruby block',
  lowering: {
    files: [
      {
        pack: 'behaviour',
        path: 'blocks/ruby_mod/ruby_block.json',
        contents: {
          json: { 'minecraft:block': { description: { identifier: 'ruby_mod:ruby_block' } } },
        },
      },
      {
        pack: 'behaviour',
        path: 'structures/ruby_mod/hut.mcstructure',
        contents: {
          structure: {
            size: [2, 1, 1],
            palette: ['minecraft:stone'],
            blocks: Int32Array.from([0, -1]),
          },
        },
      },
    ],
    entries: [
      {
        kind: 'picture',
        list: 'terrain',
        name: 'ruby_mod:ruby_block',
        java: 'assets/ruby_mod/textures/block/ruby_block.png',
      },
    ],
    leftOut: [
      {
        element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
        part: 'its ageing',
        reason: 'no-component',
        words: 'Bedrock has no ageing for blocks.',
      },
    ],
  },
};

/** A request the contract takes. */
export const bedrockExportRequest = {
  targetId: 'mc-26.3',
  projectName: 'Ruby Mod',
  description: 'Rubies and more.',
  elements: [
    bedrockExportElement,
    {
      element: { id: 'other_mod:thing', kind: 'other_mod:widget' },
      leftOut: "Things made by another plugin's kinds do not go to Bedrock yet.",
    },
  ],
  assets: ['assets/ruby_mod/textures/block/ruby_block.png', 'assets/ruby_mod/sounds/hum.ogg'],
  packPicture: 'assets/ruby_mod/pack.png',
  record: { uuids, version: [1, 0, 0] },
  output: 'mcaddon',
  uuids,
  version: [1, 0, 2],
};

const plan = {
  goes: [{ id: 'ruby_mod:ruby_block', kind: 'msm:block' }],
  goesWithChanges: [],
  leftOut: [],
  record: { uuids, version: [1, 0, 0] },
  elements: [],
  counts: { blocks: 1 },
  shared: { pictures: 1, sounds: 0, languages: 1 },
  bedrockVersion: '26.60',
  notes: [],
};

const failure = {
  ok: false,
  code: 'no-facts',
  message: 'This version of Minecraft cannot export for Bedrock yet.',
};

type Sample = { request: [unknown, unknown]; response: [unknown, unknown] };

export const bedrockExportSamples: Record<keyof BedrockExportPlatform, Sample> = {
  facts: {
    request: [{ targetId: 'mc-26.4' }, { targetId: '../mc-26.4' }],
    response: [
      { ok: true, facts: { version: [1, 26, 60, 0, 0] } },
      { ok: true, facts: () => 1 },
    ],
  },
  plan: {
    request: [bedrockExportRequest, { ...bedrockExportRequest, output: 'zip' }],
    response: [
      { ok: true, plan },
      { ok: true, plan, problems: [] },
    ],
  },
  build: {
    request: [
      bedrockExportRequest,
      { ...bedrockExportRequest, assets: ['assets/ruby_mod/../../../secret.png'] },
    ],
    response: [
      {
        ok: true,
        exportId: 'bedrock-1',
        output: 'mcaddon',
        written: [
          { name: 'MSM Bedrock report.txt', bytes: 120 },
          { name: 'Ruby Mod.mcaddon', bytes: 4096 },
        ],
        report: 'Ruby Mod for Bedrock',
        plan,
        record: { uuids, version: [1, 0, 0] },
        recordJson: { uuids, version: [1, 0, 0] },
        canOpenInMinecraft: false,
        problems: [
          { severity: 'info', code: 'bedrock.icon-unreadable', message: 'MSM’s own icon.' },
        ],
      },
      { ok: true, exportId: '/home/me/Ruby Mod.mcaddon', output: 'mcaddon' },
    ],
  },
  previewElement: {
    request: [
      { ...bedrockExportRequest, element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' } },
      { ...bedrockExportRequest, element: { id: 'ruby_mod:ruby_block' } },
    ],
    response: [
      {
        ok: true,
        element: {
          id: 'ruby_mod:ruby_block',
          kind: 'msm:block',
          name: 'Ruby block',
          bedrockId: 'ruby_mod:ruby_block',
          part: 'blocks',
          status: 'goes',
        },
        files: [
          { pack: 'behaviour', path: 'blocks/ruby_mod/ruby_block.json', text: '{}' },
          {
            pack: 'behaviour',
            path: 'structures/ruby_mod/hut.mcstructure',
            bytes: new Uint8Array([10]),
          },
          { pack: 'resources', path: 'textures/blocks/ruby_mod/big.png', size: 99_999_999 },
        ],
        leftOut: [],
      },
      { ok: true, element: null, files: [{ pack: 'world', path: 'a', text: '' }], leftOut: [] },
    ],
  },
  openInMinecraft: {
    request: [{ exportId: 'bedrock-3' }, { exportId: 'C:\\Ruby Mod.mcaddon' }],
    response: [{ ok: true }, { ok: false, code: 'not-windows' }],
  },
  showInFolder: {
    request: [{ exportId: 'bedrock-3' }, {}],
    response: [failure, { ok: true, path: '/home/me' }],
  },
  projectPlan: {
    request: [
      {
        ...bedrockExportRequest,
        elements: [
          {
            ...bedrockExportElement,
            lowering: {
              ...bedrockExportElement.lowering,
              leftOut: [
                {
                  element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
                  part: 'its ageing',
                  reason: 'no-component',
                  words: 'Bedrock has no ageing for blocks.',
                  at: '/components/msm:ageing',
                },
                {
                  element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
                  part: 'its name on Bedrock',
                  reason: 'identifier-changed',
                  words: 'Bedrock names take no full stops.',
                  section: 'name',
                },
              ],
            },
          },
        ],
      },
      {
        ...bedrockExportRequest,
        elements: [
          {
            ...bedrockExportElement,
            lowering: {
              ...bedrockExportElement.lowering,
              leftOut: [
                {
                  element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
                  reason: 'no-component',
                  words: 'Bedrock has no ageing for blocks.',
                  at: 'components/ageing',
                },
              ],
            },
          },
        ],
      },
    ],
    response: [
      {
        ok: true,
        plan: {
          counts: { goes: 0, changes: 1, leftOut: 0, carried: 0 },
          elements: [
            {
              id: 'ruby_mod:ruby_block',
              kind: 'msm:block',
              bedrockId: 'ruby_mod:ruby_block',
              status: 'changes',
              lines: [
                {
                  part: 'its ageing',
                  reason: 'no-component',
                  words: 'Bedrock has no ageing for blocks.',
                  at: '/components/msm:ageing',
                },
              ],
            },
          ],
          identifiers: [],
          others: [],
          bedrockVersion: '26.60',
          notes: [],
          ms: 2.4,
        },
      },
      { ok: true, plan: () => 1 },
    ],
  },
};

const devStatus = {
  windows: true,
  folder: {
    kind: 'found',
    game: 'release',
    folder: 'C:/Users/me/AppData/Roaming/Minecraft Bedrock/Users/Shared/games/com.mojang',
    message:
      'Test in Bedrock writes into the development folders of the Minecraft Bedrock on this computer.',
  },
};
const devWritten = {
  ok: true,
  packs: [
    { role: 'behaviour', name: 'Ruby Mod behaviour' },
    { role: 'resources', name: 'Ruby Mod resources' },
  ],
  recordJson: { uuids, version: [1, 0, 0] },
  firstTime: true,
  opened: true,
  problems: [],
};
const devFailure = {
  ok: false,
  code: 'update-bedrock',
  message: 'This computer has an older Bedrock that cannot load these add-ons.',
};

/** One valid and one invalid request and response for every `bedrockDev:*` channel (B1434). */
export const bedrockDevSamples: Record<keyof BedrockDevPlatform, Sample> = {
  status: {
    request: [undefined, { folder: 'C:/elsewhere' }],
    response: [devStatus, { ...devStatus, folder: { ...devStatus.folder, kind: 'mine' } }],
  },
  test: {
    request: [bedrockExportRequest, { ...bedrockExportRequest, folder: 'C:/elsewhere' }],
    response: [devWritten, { ...devWritten, path: 'C:/Users/me/development_behavior_packs' }],
  },
  reload: {
    request: [bedrockExportRequest, { ...bedrockExportRequest, output: 'zip' }],
    response: [devFailure, { ...devFailure, code: 'gone' }],
  },
  worlds: {
    request: [undefined, { path: 'C:/worlds' }],
    response: [
      { ok: true, worlds: [{ id: 'world-1', name: 'Ruby world', game: 'release' }] },
      { ok: true, worlds: [{ id: 'C:/worlds/AbC=', name: 'Ruby world', game: 'release' }] },
    ],
  },
  putInWorld: {
    request: [
      { ...bedrockExportRequest, worldId: 'world-1' },
      { ...bedrockExportRequest, worldId: '../AbC=' },
    ],
    response: [
      {
        ...devWritten,
        world: 'Ruby world',
        lists: ['world_behavior_packs.json', 'world_resource_packs.json'],
        notice: 'MSM could not tell whether Bedrock has this world open.',
      },
      { ...devWritten, world: 'Ruby world', lists: 'all' },
    ],
  },
  chooseFolder: {
    request: [undefined, { path: 'C:/elsewhere' }],
    response: [{ ok: true, ...devStatus }, { ok: true }],
  },
  useFoundFolder: {
    request: [undefined, { path: 'C:/elsewhere' }],
    response: [
      { ok: false, code: 'not-windows', message: 'Test in Bedrock works on Windows.' },
      { ok: false, code: 'not-windows' },
    ],
  },
};
