/**
 * One valid and one invalid request and response for every `templates:*` channel (B1456), for
 * `ipc-contract.test.ts`'s table. A made-up template only.
 */
import type { TemplatesPlatform } from '../../src/shared/templates';

const sha = 'b'.repeat(64);
const manifest = {
  formatVersion: 1,
  id: 'ann.ruby-tools',
  title: 'Ruby tools',
  description: 'A ruby block with its item and recipe.',
  category: 'Blocks',
  version: '1.0.0',
  author: 'Ann',
  licence: 'CC-BY-4.0',
  madeWith: '9.9.0',
  targets: ['mc-26.4'],
  editions: ['java'],
  plugins: {},
  elements: { 'msm:block': 1 },
  hasScripts: false,
};
const record = {
  id: 'ann.ruby-tools',
  version: '1.0.0',
  sha256: sha,
  size: 512,
  source: 'made-here',
  from: null,
  savedAt: '2026-12-17T10:00:00.000Z',
  manifest,
  hasPicture: true,
};
const ref = { id: 'ann.ruby-tools', version: '1.0.0' };
const badRef = { id: 'Ann.Ruby', version: '1.0.0' };
const entries = [{ path: 'template.json', bytes: new Uint8Array([123, 125]) }];
const opened = {
  handle: 'f0a1b2c3-0000-4000-8000-000000000000',
  fileName: 'ann.ruby-tools-1.0.0.msmtemplate',
  sha256: sha,
  size: 512,
  source: 'file',
  manifest,
  picture: null,
  kept: false,
};
const failure = { ok: false, code: 'not-found', message: 'That template is not in My templates.' };

type Sample = { request: [unknown, unknown]; response: [unknown, unknown] };

export const templatesSamples: Record<keyof TemplatesPlatform, Sample> = {
  list: {
    request: [undefined, { all: true }],
    response: [[{ ...record, recall: null }], [{ ...record, recall: null, extra: 1 }]],
  },
  picture: { request: [ref, badRef], response: ['iVBORw0KGgo=', 42] },
  read: {
    request: [ref, { ...ref, version: '1.0' }],
    response: [
      { ok: true, record, entries },
      { ok: true, record },
    ],
  },
  save: {
    request: [{ entries }, { entries: [] }],
    response: [failure, { ok: false, code: 'nope', message: 'x' }],
  },
  remove: { request: [ref, {}], response: [undefined, ref] },
  saveAsFile: {
    request: [ref, badRef],
    response: [{ ok: true, path: '/home/a/ann.ruby-tools-1.0.0.msmtemplate' }, { ok: true }],
  },
  share: {
    request: [ref, { ...ref, extra: true }],
    response: [
      {
        ok: true,
        path: '/home/a/ann.ruby-tools-1.0.0.zip',
        address:
          'https://github.com/MEZTKING/MCSuperMods-Community/issues/new?template=share-a-template.yml',
      },
      { ok: true, path: '/home/a/x.zip', address: 'http://example.com/' },
    ],
  },
  openFile: {
    request: [{ path: '/home/a/ann.ruby-tools-1.0.0.msmtemplate' }, { path: '' }],
    response: [
      { ok: true, opened },
      { ok: true, opened: { ...opened, source: 'made-here' } },
    ],
  },
  openedEntries: {
    request: [{ handle: opened.handle }, { handle: '' }],
    response: [
      { ok: true, entries },
      { ok: true, entries: [{ path: '/etc/x', bytes: 1 }] },
    ],
  },
  keep: {
    request: [{ handle: opened.handle }, {}],
    response: [
      { ok: true, record },
      { ok: true, record: { ...record, size: -1 } },
    ],
  },
  catalogue: {
    request: [{ refresh: 'open' }, { refresh: 'always' }],
    response: [
      {
        open: true,
        state: 'updating',
        message: 'The catalogue is being updated; try again in a few minutes.',
        checkedAt: null,
        index: { indexVersion: 1, templates: [], recalled: [], updated: null },
        updates: [{ id: 'ann.ruby-tools', from: '1.0.0', to: '1.1.0', changelog: 'Rubies.' }],
      },
      {
        open: true,
        state: 'ok',
        message: null,
        checkedAt: null,
        index: { indexVersion: 2, templates: [], recalled: [], updated: null },
        updates: [],
      },
    ],
  },
  cataloguePicture: { request: [ref, badRef], response: [null, { png: true }] },
  fromCatalogue: {
    request: [ref, { id: 'ann.ruby-tools' }],
    response: [{ ok: true, opened: { ...opened, source: 'catalogue' } }, { ok: false }],
  },
};
