/**
 * A command line in plain words (B743): what the command builder, the Command blocks section and
 * the Command blocks tab show beside each command. It knows the commands a game or a chain uses
 * most (say, tellraw, give, clear, tp, kill, effect, scoreboard, setblock, fill, summon, time,
 * weather, gamemode, function, title, experience, tag, team, playsound, particle and `execute ...
 * run`); any other command reads "Runs the <name> command." Ids are said as words, never shown.
 *
 * Pure: no React.
 *
 * @packageDocumentation
 */

import { wordsOfId } from '../../session/plain-problems';

/** The balanced words of a line: brackets and quotes may hold spaces. */
export function commandWords(line: string): string[] {
  const text = line.trim().replace(/^\/+/, '');
  const out: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] as string;
    if (quote !== null) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if ('[{('.includes(ch)) depth += 1;
    else if (']})'.includes(ch)) depth = Math.max(0, depth - 1);
    else if (ch === ' ' && depth === 0) {
      if (i > start) out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  if (start < text.length) out.push(text.slice(start));
  return out;
}

const SELECTORS: Readonly<Record<string, string>> = Object.freeze({
  '@p': 'the nearest player',
  '@a': 'every player',
  '@s': 'whoever runs it',
  '@r': 'a random player',
  '@e': 'every mob and thing',
  '@n': 'the nearest mob or thing',
});

/** Who a selector or a name is, in words. */
export function whoWords(word: string | undefined): string {
  if (word === undefined || word === '') return 'whoever runs it';
  const plain = SELECTORS[word];
  if (plain !== undefined) return plain;
  const base = word.slice(0, 2);
  if (word.startsWith('@') && word.includes('[')) {
    if (base === '@a' || base === '@p' || base === '@r') return 'the chosen players';
    if (base === '@s') return 'whoever runs it, if it fits';
    return 'the chosen mobs and things';
  }
  if (word === '*') return 'everyone with a score';
  return `the player ${word}`;
}

/** A thing (an item, block, mob or effect) in words: its name without its data. */
export function thingWords(word: string | undefined): string {
  if (word === undefined || word === '') return 'something';
  const name = word.replace(/^#/, '').replace(/[[{].*$/s, '');
  const said = wordsOfId(name);
  // Said inside a sentence: "1 bread", "the speed effect".
  const words = said.charAt(0).toLowerCase() + said.slice(1);
  return word.startsWith('#') ? `any of ${words}` : words;
}

/** A place (three words of a position) in words. */
export function placeWords(parts: readonly (string | undefined)[]): string {
  const all = parts.filter((part): part is string => part !== undefined);
  if (all.length === 0 || all.every((part) => part === '~')) return 'where it runs';
  if (all.some((part) => part.startsWith('^'))) return 'in front of whoever runs it';
  if (all.some((part) => part.startsWith('~'))) return 'near where it runs';
  const axes = ['x', 'y', 'z'];
  return all.map((part, at) => `${axes[at] ?? ''} ${part}`.trim()).join(', ');
}

/** A text component's words: a quoted string or `{"text": ...}`, else "a message". */
export function textWords(word: string | undefined): string {
  if (word === undefined) return 'a message';
  try {
    const parsed = JSON.parse(word) as unknown;
    if (typeof parsed === 'string') return `“${parsed}”`;
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      const text = (parsed as { text?: unknown }).text;
      if (typeof text === 'string') return `“${text}”`;
    }
  } catch {
    // SNBT text or anything else: said as a message.
  }
  return 'a message';
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
const isPos = (word: string | undefined): boolean =>
  word !== undefined && /^[~^]?-?\d*\.?\d*$/.test(word);
const plural = (count: string | undefined, word: string): string =>
  count === '1' || count === undefined ? word : `${word}s`;

/** Item words said without a plural ("2 bread", "5 dirt"). */
const SAME_IN_PLURAL: ReadonlySet<string> = new Set([
  'bamboo',
  'bread',
  'clay',
  'coal',
  'cobblestone',
  'dirt',
  'glass',
  'gravel',
  'gunpowder',
  'kelp',
  'leather',
  'redstone',
  'sand',
  'snow',
  'stone',
  'string',
  'sugar',
  'wheat',
  'wool',
]);

/** A count of things in words: "3 diamonds", "2 bread", "1 diamond". */
function countedThings(count: string, word: string | undefined): string {
  const words = thingWords(word);
  const last = words.split(' ').at(-1) ?? '';
  if (count === '1' || words.startsWith('any of ') || words === 'something') {
    return `${count} ${words}`;
  }
  if (SAME_IN_PLURAL.has(last) || last.endsWith('s')) return `${count} ${words}`;
  if (/(?:ch|sh|x)$/.test(last)) return `${count} ${words}es`;
  if (/[^aeiou]y$/.test(last)) return `${count} ${words.slice(0, -1)}ies`;
  return `${count} ${words}s`;
}

/** The sentence of a teleport's arguments (`tp` and `teleport`). */
function teleportWords(args: readonly string[]): string {
  if (args.length === 1) return `Moves whoever runs it to ${whoWords(args[0])}.`;
  if (args.length === 3 && args.every(isPos))
    return `Moves whoever runs it to ${placeWords(args)}.`;
  if (args.length >= 4 && args.slice(1, 4).every(isPos)) {
    return `Moves ${whoWords(args[0])} to ${placeWords(args.slice(1, 4))}.`;
  }
  if (args.length === 2) return `Moves ${whoWords(args[0])} to ${whoWords(args[1])}.`;
  return 'Moves players or mobs somewhere.';
}

/** The words of one `execute` subcommand, and how many words it took; `null` to stop. */
function executePart(
  words: readonly string[],
  at: number,
): { text: string | null; next: number } | null {
  const word = words[at];
  switch (word) {
    case 'as':
      return { text: `as ${whoWords(words[at + 1])}`, next: at + 2 };
    case 'at':
      return { text: 'at where they are', next: at + 2 };
    case 'positioned':
      if (words[at + 1] === 'as') return { text: 'at where they are', next: at + 3 };
      return { text: `from ${placeWords(words.slice(at + 1, at + 4))}`, next: at + 4 };
    case 'in':
      return { text: `in ${thingWords(words[at + 1])}`, next: at + 2 };
    case 'if':
    case 'unless': {
      const kind = words[at + 1];
      const not = word === 'unless';
      if (kind === 'entity') {
        return {
          text: `${not ? 'unless' : 'if'} there is ${whoWords(words[at + 2])}`,
          next: at + 3,
        };
      }
      if (kind === 'block') {
        return {
          text: `${not ? 'unless' : 'if'} the block at ${placeWords(words.slice(at + 2, at + 5))} is ${thingWords(words[at + 5])}`,
          next: at + 6,
        };
      }
      if (kind === 'score') {
        const ops = words[at + 4];
        const span = ops === 'matches' ? 6 : 7;
        return { text: `${not ? 'unless' : 'if'} a score fits`, next: at + span };
      }
      return { text: `${not ? 'unless' : 'if'} a test passes`, next: at + 3 };
    }
    default:
      return null;
  }
}

/** The sentence of a command line, in plain words. */
export function commandSentence(line: string): string {
  const words = commandWords(line);
  const [name, ...args] = words;
  if (name === undefined) return 'Does nothing yet: pick a command.';
  switch (name) {
    case 'say':
      return args.length === 0
        ? 'Says something in the chat.'
        : `Says “${args.join(' ')}” in the chat.`;
    case 'tellraw':
      return `Shows ${textWords(args[1])} to ${whoWords(args[0])}.`;
    case 'msg':
    case 'tell':
    case 'w':
      return `Sends ${whoWords(args[0])} a private message.`;
    case 'give':
      return `Gives ${whoWords(args[0])} ${countedThings(args[2] ?? '1', args[1])}.`;
    case 'clear':
      return args[1] === undefined
        ? `Empties the inventory of ${whoWords(args[0])}.`
        : `Takes ${thingWords(args[1])} from ${whoWords(args[0])}.`;
    case 'tp':
    case 'teleport':
      return teleportWords(args);
    case 'kill':
      return `Removes ${whoWords(args[0])}.`;
    case 'effect':
      if (args[0] === 'give') {
        const time = args[3] === undefined ? '' : ` for ${args[3]} ${plural(args[3], 'second')}`;
        return `Gives ${whoWords(args[1])} the ${thingWords(args[2])} effect${time}.`;
      }
      return `Takes effects away from ${whoWords(args[1])}.`;
    case 'scoreboard': {
      if (args[0] === 'objectives') {
        if (args[1] === 'add') return `Makes a score called “${args[2] ?? ''}”.`;
        if (args[1] === 'remove') return `Removes the score “${args[2] ?? ''}”.`;
        if (args[1] === 'setdisplay') return `Shows the score “${args[3] ?? ''}” on screen.`;
        return 'Changes a score.';
      }
      const who = whoWords(args[2]);
      const score = `“${args[3] ?? ''}”`;
      switch (args[1]) {
        case 'set':
          return `Sets the ${score} score of ${who} to ${args[4] ?? '0'}.`;
        case 'add':
          return `Adds ${args[4] ?? '0'} to the ${score} score of ${who}.`;
        case 'remove':
          return `Takes ${args[4] ?? '0'} from the ${score} score of ${who}.`;
        case 'reset':
          return `Clears the scores of ${who}.`;
        default:
          return 'Changes a score.';
      }
    }
    case 'setblock':
      return `Places ${thingWords(args[3])} at ${placeWords(args.slice(0, 3))}.`;
    case 'fill':
      return `Fills the box from ${placeWords(args.slice(0, 3))} to ${placeWords(args.slice(3, 6))} with ${thingWords(args[6])}.`;
    case 'summon':
      return `Makes ${thingWords(args[0])} appear ${args.length >= 4 ? `at ${placeWords(args.slice(1, 4))}` : 'where it runs'}.`;
    case 'time':
      if (args[0] === 'set') return `Sets the time of day to ${args[1] ?? 'day'}.`;
      if (args[0] === 'add') return `Moves the time on by ${args[1] ?? '0'}.`;
      return 'Tells the time.';
    case 'weather':
      return `Makes the weather ${args[0] === 'thunder' ? 'stormy' : (args[0] ?? 'clear')}.`;
    case 'gamemode':
      return `Puts ${whoWords(args[1])} in ${capital(args[0] ?? 'survival')} mode.`;
    case 'function':
      return `Runs the function ${thingWords(args[0])}.`;
    case 'title':
      if (args[1] === 'title' || args[1] === 'subtitle' || args[1] === 'actionbar') {
        const where = args[1] === 'actionbar' ? 'above the hotbar' : `as a ${args[1]}`;
        return `Shows ${textWords(args[2])} ${where} to ${whoWords(args[0])}.`;
      }
      return `Clears the titles of ${whoWords(args[0])}.`;
    case 'xp':
    case 'experience':
      if (args[0] === 'add') {
        const unit = args[3] === 'levels' ? 'level' : 'experience point';
        return `Gives ${whoWords(args[1])} ${args[2] ?? '0'} ${plural(args[2], unit)}.`;
      }
      return 'Changes experience.';
    case 'tag':
      if (args[1] === 'add') return `Tags ${whoWords(args[0])} with “${args[2] ?? ''}”.`;
      if (args[1] === 'remove')
        return `Takes the tag “${args[2] ?? ''}” from ${whoWords(args[0])}.`;
      return 'Changes tags.';
    case 'team':
      if (args[0] === 'join') return `Puts ${whoWords(args[2])} on the team “${args[1] ?? ''}”.`;
      if (args[0] === 'leave') return `Takes ${whoWords(args[1])} off their team.`;
      return 'Changes a team.';
    case 'playsound':
      return `Plays the sound ${thingWords(args[0])}.`;
    case 'particle':
      return `Shows ${thingWords(args[0])} particles.`;
    case 'execute': {
      const parts: string[] = [];
      let at = 0;
      while (at < args.length && args[at] !== 'run') {
        const part = executePart(args, at);
        if (part === null) {
          at += 1;
          continue;
        }
        if (part.text !== null) parts.push(part.text);
        at = part.next;
      }
      const rest = args[at] === 'run' ? args.slice(at + 1).join(' ') : '';
      const inner = rest === '' ? 'does nothing yet.' : lower(commandSentence(rest));
      return parts.length === 0 ? capital(inner) : `${capital(parts.join(', '))}: ${inner}`;
    }
    default:
      return `Runs the ${name} command.`;
  }
}
