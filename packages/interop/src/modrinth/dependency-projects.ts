/**
 * The Modrinth project a file on Modrinth's file host belongs to (ADR 0152 D3): the path segment
 * after `/data/` of a `https://cdn.modrinth.com/data/<project>/versions/<version>/<file>`
 * address. The targets' existing Modrinth facts (`fabric.apiModrinth.url`, `geckolib.url`) name
 * Fabric API's and GeckoLib's projects this way, so a published version's dependencies need no
 * new target fact.
 *
 * @packageDocumentation
 */

import { MODRINTH_CDN_HOST } from './api';

/** A Modrinth project id as the file host writes it (base62). */
const PROJECT_ID = /^[A-Za-z0-9]{1,64}$/;

/**
 * The Modrinth project id in `url`, a file address on {@link MODRINTH_CDN_HOST} over HTTPS,
 * else `null` (another host, no `/data/<id>/` path, a malformed address).
 */
export function modrinthProjectOfUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname !== MODRINTH_CDN_HOST ||
    parsed.port !== '' ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    return null;
  }
  const segments = parsed.pathname.split('/');
  if (segments[0] !== '' || segments[1] !== 'data') return null;
  const id = segments[2] ?? '';
  return PROJECT_ID.test(id) && segments.length > 3 ? id : null;
}
