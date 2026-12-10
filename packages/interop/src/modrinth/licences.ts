/**
 * A licence id as Modrinth gives it (an SPDX id or expression, or `LicenseRef-…`) to the family
 * that says what the user may do with the files (ADR 0151 D13). No words here: the app turns a
 * family into a sentence (B1253).
 *
 * @packageDocumentation
 */

/**
 * What a licence lets the user do:
 * - `public-domain`: anything, no credit needed;
 * - `open`: anything, keeping the notice (MIT, Apache, BSD and the like);
 * - `credit`: anything, giving credit (CC BY);
 * - `open-same-licence`: anything, sharing changes under the same licence (GPL, MPL, CC BY-SA);
 * - `non-commercial`: changes allowed, not for money (CC BY-NC);
 * - `no-derivatives`: shared as it is, never changed (CC BY-ND);
 * - `all-rights-reserved`: the author keeps every right;
 * - `own-terms`: the author's own licence, read on its page;
 * - `none`: no licence given.
 */
export type LicenceFamily =
  | 'public-domain'
  | 'open'
  | 'credit'
  | 'open-same-licence'
  | 'non-commercial'
  | 'no-derivatives'
  | 'all-rights-reserved'
  | 'own-terms'
  | 'none';

/** The families from the most to the least the user may do; `own-terms` and `none` are not ranked. */
const RANK: readonly LicenceFamily[] = [
  'public-domain',
  'open',
  'credit',
  'open-same-licence',
  'non-commercial',
  'no-derivatives',
  'all-rights-reserved',
];

const PUBLIC_DOMAIN = new Set(['CC0-1.0', 'UNLICENSE', 'WTFPL', '0BSD', 'CC-PDDC', 'PDDL-1.0']);

const OPEN = new Set([
  'MIT',
  'MIT-0',
  'X11',
  'ISC',
  'ZLIB',
  'BSL-1.0',
  'APACHE-1.1',
  'APACHE-2.0',
  'BSD-2-CLAUSE',
  'BSD-3-CLAUSE',
  'BSD-4-CLAUSE',
  'PYTHON-2.0',
  'ARTISTIC-2.0',
  'NCSA',
  'UPL-1.0',
  'POSTGRESQL',
  'MULAN-PSL-2.0',
  'MULANPSL-2.0',
]);

/** Copyleft licences, matched by prefix (`GPL-3.0-only`, `LGPL-2.1-or-later`, `MPL-2.0` …). */
const SAME_LICENCE_PREFIXES = [
  'GPL-',
  'LGPL-',
  'AGPL-',
  'MPL-',
  'EPL-',
  'EUPL-',
  'OSL-',
  'CDDL-',
  'CECILL-',
  'MS-RL',
  'OFL-',
];

/** The family of one SPDX id (no operators), upper-cased. */
function familyOfId(raw: string): LicenceFamily {
  // `+` (or later) and a `WITH` exception change nothing about the family.
  const id = raw.replace(/\+$/, '').toUpperCase();
  if (id === '' || id === 'NOASSERTION' || id === 'NONE') return 'none';
  if (id.startsWith('LICENSEREF-')) {
    const ref = id.slice('LICENSEREF-'.length);
    if (ref === 'ALL-RIGHTS-RESERVED' || ref === 'ARR') return 'all-rights-reserved';
    if (ref === 'UNKNOWN' || ref === 'NONE') return 'none';
    return 'own-terms';
  }
  if (id === 'ARR' || id === 'ALL-RIGHTS-RESERVED') return 'all-rights-reserved';
  if (PUBLIC_DOMAIN.has(id)) return 'public-domain';
  if (OPEN.has(id)) return 'open';
  if (id.startsWith('CC-BY')) {
    if (id.includes('-ND')) return 'no-derivatives';
    if (id.includes('-NC')) return 'non-commercial';
    if (id.includes('-SA')) return 'open-same-licence';
    return 'credit';
  }
  if (SAME_LICENCE_PREFIXES.some((prefix) => id.startsWith(prefix))) return 'open-same-licence';
  return 'own-terms';
}

/**
 * The family the user may do the most with (for `OR`), or the least (for `AND`). Under `AND` the
 * author's own terms bind as well, so they win: the user has to read them.
 */
function pick(families: readonly LicenceFamily[], most: boolean): LicenceFamily {
  if (!most && families.includes('own-terms')) return 'own-terms';
  const order = families.map((family) => RANK.indexOf(family)).filter((rank) => rank >= 0);
  if (order.length === 0) return families.includes('own-terms') ? 'own-terms' : 'none';
  return RANK[most ? Math.min(...order) : Math.max(...order)] as LicenceFamily;
}

/** Reads `A OR B`, `A AND B`, brackets and `WITH` exceptions; anything unreadable is `own-terms`. */
function familyOfExpression(tokens: string[]): LicenceFamily {
  let at = 0;
  const orExpr = (): LicenceFamily => {
    const parts = [andExpr()];
    while (tokens[at]?.toUpperCase() === 'OR') {
      at += 1;
      parts.push(andExpr());
    }
    return parts.length === 1 ? (parts[0] as LicenceFamily) : pick(parts, true);
  };
  const andExpr = (): LicenceFamily => {
    const parts = [term()];
    while (tokens[at]?.toUpperCase() === 'AND') {
      at += 1;
      parts.push(term());
    }
    return parts.length === 1 ? (parts[0] as LicenceFamily) : pick(parts, false);
  };
  const term = (): LicenceFamily => {
    const token = tokens[at];
    if (token === undefined) throw new Error('end');
    at += 1;
    let family: LicenceFamily;
    if (token === '(') {
      family = orExpr();
      if (tokens[at] !== ')') throw new Error('bracket');
      at += 1;
    } else if (token === ')' || /^(AND|OR|WITH)$/i.test(token)) {
      throw new Error('operator');
    } else {
      family = familyOfId(token);
    }
    if (tokens[at]?.toUpperCase() === 'WITH') {
      at += 2;
      if (at > tokens.length) throw new Error('with');
    }
    return family;
  };
  try {
    const family = orExpr();
    return at === tokens.length ? family : 'own-terms';
  } catch {
    return 'own-terms';
  }
}

/**
 * The family of a licence id or SPDX expression as Modrinth gives it: `MIT`, `GPL-3.0-only`,
 * `MIT OR Apache-2.0`, `LicenseRef-All-Rights-Reserved`, `LicenseRef-Custom`, `''` …
 */
export function licenceFamily(id: string | null | undefined): LicenceFamily {
  const text = (id ?? '').trim();
  if (text === '') return 'none';
  const tokens = text.match(/\(|\)|[^\s()]+/g) ?? [];
  return familyOfExpression(tokens);
}
