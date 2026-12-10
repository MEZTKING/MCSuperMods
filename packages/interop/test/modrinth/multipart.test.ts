import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  ModrinthError,
  MULTIPART_BOUNDARY_LENGTH,
  multipartBody,
  multipartLength,
} from '../../src/index';
import { parseMultipart } from '../helpers/modrinth-stub';

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const bytes = (value: string) => new TextEncoder().encode(value);

describe('multipartBody', () => {
  it('writes a JSON part and a file part CRLF exact with a fixed boundary', () => {
    const written = multipartBody(
      [
        { kind: 'json', name: 'data', value: { b: 2, a: [1, { d: 'x', c: true }] } },
        {
          kind: 'file',
          name: 'file-0',
          fileName: 'made-up.jar',
          mediaType: 'application/java-archive',
          bytes: bytes('JAR'),
        },
      ],
      'XyZ',
    );
    const expected =
      '--XyZ\r\n' +
      'Content-Disposition: form-data; name="data"\r\n' +
      '\r\n' +
      '{"a":[1,{"c":true,"d":"x"}],"b":2}\r\n' +
      '--XyZ\r\n' +
      'Content-Disposition: form-data; name="file-0"; filename="made-up.jar"\r\n' +
      'Content-Type: application/java-archive\r\n' +
      '\r\n' +
      'JAR\r\n' +
      '--XyZ--\r\n';
    expect(text(written.body)).toBe(expected);
    expect(written.contentType).toBe('multipart/form-data; boundary=XyZ');
  });

  it('draws a random boundary of the fixed length and the body reads back', () => {
    const parts = [
      { kind: 'json' as const, name: 'data', value: { title: 'Made-up' } },
      {
        kind: 'file' as const,
        name: 'icon',
        fileName: 'icon.png',
        mediaType: 'image/png',
        bytes: new Uint8Array([0, 13, 10, 45, 45, 255]),
      },
    ];
    const first = multipartBody(parts);
    const second = multipartBody(parts);
    expect(first.boundary).toHaveLength(MULTIPART_BOUNDARY_LENGTH);
    expect(first.boundary).not.toBe(second.boundary);
    expect(first.body.byteLength).toBe(multipartLength(parts));
    const read = parseMultipart(first.body, first.contentType);
    expect(read.map((part) => part.name)).toEqual(['data', 'icon']);
    expect([...(read[1]?.bytes ?? [])]).toEqual([0, 13, 10, 45, 45, 255]);
    expect(read[1]?.contentType).toBe('image/png');
  });

  it('refuses names and file names with quotes or line breaks', () => {
    const file = (name: string, fileName: string) =>
      multipartBody([
        { kind: 'file', name, fileName, mediaType: 'application/zip', bytes: bytes('Z') },
      ]);
    for (const [name, fileName] of [
      ['a"b', 'ok.zip'],
      ['a\r\nb', 'ok.zip'],
      ['ok', 'bad"name.zip'],
      ['ok', 'bad\nname.zip'],
      ['ok', 'sub/dir.zip'],
      ['', 'ok.zip'],
    ] as const) {
      expect(() => file(name, fileName)).toThrow(ModrinthError);
    }
  });

  it('refuses a fixed boundary found in a file', () => {
    expect(() =>
      multipartBody(
        [
          {
            kind: 'file',
            name: 'f',
            fileName: 'f.zip',
            mediaType: 'application/zip',
            bytes: bytes('x--B y'),
          },
        ],
        'B',
      ),
    ).toThrow(/boundary/);
  });

  it('writes canonical JSON with sorted keys and no undefined values', () => {
    expect(canonicalJson({ z: 1, a: { y: undefined, b: null } })).toBe('{"a":{"b":null},"z":1}');
  });
});
