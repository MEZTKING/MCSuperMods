import { describe, expect, it } from 'vitest';
import { downloadChecked, ModrinthError, webCryptoSha512 } from '../../src/index';

const bytes = new TextEncoder().encode('A pack MSM made up for this test.');
const url = 'https://cdn.modrinth.com/data/AbCd1234/versions/V/made-up.zip';

function rejection(run: Promise<unknown>): Promise<ModrinthError> {
  return run.then(
    () => {
      throw new Error('The call did not fail.');
    },
    (error: unknown) => {
      if (!(error instanceof ModrinthError)) throw error;
      return error;
    },
  );
}

function downloader(answer: Uint8Array | Error) {
  const asked: string[] = [];
  const download = async (address: string): Promise<Uint8Array> => {
    asked.push(address);
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { download, asked };
}

describe('downloadChecked', () => {
  it('hands back the bytes when their SHA-512 is the one Modrinth lists', async () => {
    const sha512 = await webCryptoSha512(bytes);
    const { download, asked } = downloader(bytes);
    const got = await downloadChecked(download, {
      url,
      size: bytes.length,
      sha512: sha512.toUpperCase(),
    });
    expect(got.sha512).toBe(sha512);
    expect(got.bytes).toBe(bytes);
    expect(asked).toEqual([url]);
  });

  it('refuses a file whose hash lies, and hands nothing back', async () => {
    const { download } = downloader(bytes);
    const error = await rejection(
      downloadChecked(download, { url, size: bytes.length, sha512: 'e'.repeat(128) }),
    );
    expect(error.code).toBe('hash-mismatch');
    expect(error.message).toBe(
      'The downloaded file is not the one Modrinth lists, so MCSuperMods did not keep it.',
    );
  });

  it('refuses a file over the cap before downloading when its listed size says so', async () => {
    const { download, asked } = downloader(bytes);
    const error = await rejection(
      downloadChecked(download, { url, size: 2 * 1024 ** 3, sha512: 'e'.repeat(128) }),
    );
    expect(error.code).toBe('too-large');
    expect(error.message).toBe(
      'This file is larger than MCSuperMods brings in (1 GB), so it was not kept.',
    );
    expect(asked).toEqual([]);
  });

  it('refuses bytes over the cap even when the listed size was smaller', async () => {
    const sha512 = await webCryptoSha512(bytes);
    const { download } = downloader(bytes);
    const error = await rejection(
      downloadChecked(download, { url, size: 1, sha512 }, { maxBytes: bytes.length - 1 }),
    );
    expect(error.code).toBe('too-large');
  });

  it('refuses an address off Modrinth, or a file with no SHA-512, without downloading', async () => {
    const { download, asked } = downloader(bytes);
    const off = await rejection(
      downloadChecked(download, {
        url: 'https://example.com/made-up.zip',
        size: 1,
        sha512: 'e'.repeat(128),
      }),
    );
    const plain = await rejection(
      downloadChecked(download, {
        url: url.replace('https', 'http'),
        size: 1,
        sha512: 'e'.repeat(128),
      }),
    );
    const unlisted = await rejection(downloadChecked(download, { url, size: 1, sha512: '' }));
    expect([off.code, plain.code, unlisted.code]).toEqual([
      'refused-address',
      'refused-address',
      'bad-answer',
    ]);
    expect(asked).toEqual([]);
  });

  it('takes the stub’s files when it is given the stub’s base', async () => {
    const stub = 'http://127.0.0.1:41234/v2';
    const sha512 = await webCryptoSha512(bytes);
    const { download } = downloader(bytes);
    const got = await downloadChecked(
      download,
      { url: `${stub}/files/made-up.zip`, size: bytes.length, sha512 },
      { api: { base: stub } },
    );
    expect(got.sha512).toBe(sha512);
  });

  it('says so when the download fails', async () => {
    const { download } = downloader(new Error('GET returned HTTP 500.'));
    const error = await rejection(
      downloadChecked(download, { url, size: 1, sha512: 'e'.repeat(128) }),
    );
    expect(error.code).toBe('unreachable');
  });
});
