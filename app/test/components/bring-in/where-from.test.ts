/**
 * Where did this come from? (B1245; ADR 0151 D3, D13) over a stand-in `onlinePacks`: found,
 * not found, a folder, a failure in Modrinth's words, and offered only for a file from the
 * computer or the game.
 */
import { describe, expect, it } from 'vitest';
import {
  FOLDER_SENTENCE,
  NOT_FOUND_SENTENCE,
  whereFrom,
  whereFromOffered,
} from '../../../src/renderer/src/components/bring-in/where-from';
import { onlineStub, SHA1 } from './online-stub';

describe('Where did this come from?', () => {
  it('fills the credit and licence when Modrinth knows the file', async () => {
    const stub = onlineStub();
    const result = await whereFrom(stub, SHA1);
    expect(stub.hashes).toEqual([{ sha1: SHA1 }]);
    expect(stub.projects).toEqual(['msmproj9']);
    if (result.state !== 'found') throw new Error(result.state);
    expect(result.credit).toEqual({
      name: 'Made-up Pack',
      authors: ['Ann Example', 'Bo Example'],
      licence: { id: 'CC-BY-4.0', name: 'Creative Commons Attribution 4.0' },
      link: 'https://modrinth.com/datapack/made-up-pack',
      version: '1.0.0',
    });
    expect(result.sentence).toBe(
      'Modrinth knows this file: Made-up Pack 1.0.0 by Ann Example and Bo Example. Its credit and licence are filled in.',
    );
  });

  it('says so when Modrinth does not know the file, and asks nothing more', async () => {
    const stub = onlineStub({ known: false });
    expect(await whereFrom(stub, SHA1)).toEqual({
      state: 'not-found',
      sentence: NOT_FOUND_SENTENCE,
    });
    expect(stub.projects).toEqual([]);
  });

  it('sends nothing for a folder', async () => {
    const stub = onlineStub();
    expect(await whereFrom(stub, null)).toEqual({ state: 'failed', sentence: FOLDER_SENTENCE });
    expect(stub.calls()).toBe(0);
  });

  it('gives a failure in Modrinth’s words', async () => {
    const stub = onlineStub();
    stub.byHash = async () => ({
      ok: false,
      code: 'unreachable',
      message: 'Modrinth could not be reached. Check the internet connection and try again.',
      retryAfterSeconds: null,
    });
    expect(await whereFrom(stub, SHA1)).toEqual({
      state: 'failed',
      sentence: 'Modrinth could not be reached. Check the internet connection and try again.',
    });
  });

  it('is offered for a file from the computer or the game only', () => {
    expect(whereFromOffered('file', SHA1)).toBe(true);
    expect(whereFromOffered('game', SHA1)).toBe(true);
    expect(whereFromOffered('online', SHA1)).toBe(false);
    expect(whereFromOffered('file', null)).toBe(false);
  });
});
