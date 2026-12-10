/**
 * Commit and annotated tag objects: header lines (`tree`, `parent`, `author`, `committer`,
 * `encoding`, and multi-line ones such as `gpgsig` continued by lines starting with a space),
 * a blank line, then the message.
 *
 * @packageDocumentation
 */

import { GitReadError } from './errors';
import { isObjectId } from './objects';

/** An author or committer: name, e-mail, time and the time zone it was written in. */
export interface GitPerson {
  name: string;
  email: string;
  /** Milliseconds since 1970 (UTC). */
  time: number;
  /** The writer's time zone as minutes east of UTC (`+0100` is 60). */
  timezoneMinutes: number;
}

/** A commit read. */
export interface GitCommit {
  id: string;
  tree: string;
  /** First parent first. */
  parents: string[];
  author: GitPerson;
  committer: GitPerson;
  /** The whole message as written (UTF-8; other encodings are read as UTF-8 too). */
  message: string;
  /** The message's first line. */
  subject: string;
  /** The `encoding` header when there is one. */
  encoding?: string;
}

const decoder = new TextDecoder();

/** Splits an object's header lines from its message; continuation lines join their header. */
function splitHeaders(text: string, id: string): { headers: [string, string][]; message: string } {
  const headers: [string, string][] = [];
  let at = 0;
  for (;;) {
    const nl = text.indexOf('\n', at);
    const line = nl < 0 ? text.slice(at) : text.slice(at, nl);
    if (line.length === 0) {
      return { headers, message: nl < 0 ? '' : text.slice(nl + 1) };
    }
    if (line.startsWith(' ')) {
      const last = headers[headers.length - 1];
      if (last === undefined)
        throw new GitReadError('damaged', `${id} starts with a continuation.`);
      last[1] += `\n${line.slice(1)}`;
    } else {
      const space = line.indexOf(' ');
      if (space <= 0)
        throw new GitReadError('damaged', `${id} has the header ${JSON.stringify(line)}.`);
      headers.push([line.slice(0, space), line.slice(space + 1)]);
    }
    if (nl < 0) return { headers, message: '' };
    at = nl + 1;
  }
}

/** Parses `Name <email> 1700000000 +0100`. */
export function parsePerson(value: string, id: string): GitPerson {
  const match = /^(.*?) ?<([^<>]*)> (-?[0-9]+) ([+-])([0-9]{2})([0-9]{2})$/.exec(value);
  if (match === null) {
    // A person line without a time is damaged, but its name is still worth showing.
    const loose = /^(.*?) ?<([^<>]*)>/.exec(value);
    if (loose === null)
      throw new GitReadError('damaged', `${id} has the person ${JSON.stringify(value)}.`);
    return { name: loose[1] as string, email: loose[2] as string, time: 0, timezoneMinutes: 0 };
  }
  const sign = match[4] === '-' ? -1 : 1;
  return {
    name: match[1] as string,
    email: match[2] as string,
    time: Number(match[3]) * 1000,
    timezoneMinutes: sign * (Number(match[5]) * 60 + Number(match[6])),
  };
}

/** Parses a commit object's bytes. */
export function parseCommit(id: string, bytes: Uint8Array): GitCommit {
  const { headers, message } = splitHeaders(decoder.decode(bytes), id);
  let tree: string | undefined;
  const parents: string[] = [];
  let author: GitPerson | undefined;
  let committer: GitPerson | undefined;
  let encoding: string | undefined;
  for (const [key, value] of headers) {
    if (key === 'tree' && tree === undefined) tree = value;
    else if (key === 'parent') parents.push(value);
    else if (key === 'author' && author === undefined) author = parsePerson(value, id);
    else if (key === 'committer' && committer === undefined) committer = parsePerson(value, id);
    else if (key === 'encoding' && encoding === undefined) encoding = value;
  }
  if (tree === undefined || !isObjectId(tree))
    throw new GitReadError('damaged', `${id} has no tree.`);
  for (const parent of parents) {
    if (!isObjectId(parent)) throw new GitReadError('damaged', `${id} has the parent ${parent}.`);
  }
  if (author === undefined || committer === undefined) {
    throw new GitReadError('damaged', `${id} has no author or committer.`);
  }
  const nl = message.indexOf('\n');
  const commit: GitCommit = {
    id,
    tree,
    parents,
    author,
    committer,
    message,
    subject: (nl < 0 ? message : message.slice(0, nl)).trim(),
  };
  if (encoding !== undefined) commit.encoding = encoding;
  return commit;
}

/** An annotated tag: the object it names and that object's type. */
export interface GitTag {
  object: string;
  type: string;
}

/** Parses an annotated tag object's bytes (enough to peel it). */
export function parseTag(id: string, bytes: Uint8Array): GitTag {
  const { headers } = splitHeaders(decoder.decode(bytes), id);
  const object = headers.find(([k]) => k === 'object')?.[1];
  const type = headers.find(([k]) => k === 'type')?.[1];
  if (object === undefined || !isObjectId(object) || type === undefined) {
    throw new GitReadError('damaged', `${id} is not a tag.`);
  }
  return { object, type };
}
