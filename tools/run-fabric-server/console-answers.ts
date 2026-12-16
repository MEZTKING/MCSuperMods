/**
 * A vanilla dedicated server's answers to console commands, in either form a version prints them.
 *
 * Only erasable TypeScript syntax and `node:` imports are allowed here (the tools run under
 * Node's type stripping).
 *
 * The 26.x servers log a console command's feedback, its errors included, as
 * `[Server thread/INFO]: System chat: <text>`, so a check waits for a `System chat:` line and an
 * unrelated line (`Can't keep up!`, a save, `Server empty for 60 seconds, pausing`) is never
 * taken for an answer. Older servers (1.21.11, measured 2026-12-16) log the same text with no
 * prefix (`[Server thread/INFO]: <text>`), which looks like any other line of the server's own.
 *
 * The form is read once from the answer to `datapack list enabled`, whose wording
 * (`There are <n> data pack(s) enabled`) both forms share. In the `System chat:` form a command's
 * answer is waited for exactly as before. In the plain form a command is sent between two `say`
 * markers in one write; the console runs its commands in order, so the server thread's INFO
 * lines between the two markers' echoes are that command's answers, and nothing else is read.
 * Those lines are handed back in the `System chat:` form, so a check's patterns and its reading
 * of an answer are the same on every version.
 */
import type { Console } from './vanilla-datapack.ts';

/** How a server prints a console command's feedback. */
export type AnswerForm = 'system-chat' | 'plain';

/** The 26.x form's prefix: any line holding it is a command's answer. */
export const SYSTEM_CHAT = /System chat: /;

/** The answer to `datapack list enabled`, in either form. */
export const ENABLED = /There are \d+ data pack\(s\) enabled/;

/** The form of a server, from its answer to `datapack list enabled`. */
export function answerForm(enabledAnswer: string): AnswerForm {
  return SYSTEM_CHAT.test(enabledAnswer) ? 'system-chat' : 'plain';
}

/**
 * Lines the server thread logs of its own at INFO, which a split between the markers could
 * bring in; never an answer.
 */
export const SERVER_OWN =
  /\]: (?:Server empty for \d+ seconds, pausing|Saving chunks for level |ThreadedAnvilChunkStorage|Can't keep up!)/;

/** A plain-form answer line: one the server thread logged at INFO. */
const SERVER_INFO = /\[Server thread\/INFO\]: /;

/** The echo of a `say` marker (`[Not Secure] [Server] <mark>` on 1.21.11). */
export function markerLine(mark: string): RegExp {
  return new RegExp(`\\[Server\\] ${mark}$`);
}

/**
 * The answers between two markers' echoes, in the `System chat:` form.
 *
 * @param lines - The server's output.
 * @param from - The first line to look at.
 * @param first - The first marker.
 * @param last - The second marker.
 */
export function answersBetween(
  lines: readonly string[],
  from: number,
  first: string,
  last: string,
): string[] | undefined {
  const start = lines.findIndex((line, index) => index >= from && markerLine(first).test(line));
  if (start < 0) return undefined;
  const end = lines.findIndex((line, index) => index > start && markerLine(last).test(line));
  if (end < 0) return undefined;
  return lines
    .slice(start + 1, end)
    .filter((line) => SERVER_INFO.test(line) && !SERVER_OWN.test(line))
    .map((line) => line.replace(SERVER_INFO, (prefix) => `${prefix}System chat: `));
}

/** A server's console with its answer form known. */
export interface Answers {
  readonly form: AnswerForm;
  /**
   * Sends `command` and gives its first answer matching `pattern` (any answer by default), or
   * `undefined` when none came within `seconds`. Answers are in the `System chat:` form.
   */
  ask(command: string, pattern?: RegExp, seconds?: number): Promise<string | undefined>;
}

/** Answers of a server whose form is known. */
export function consoleAnswers(server: Console, form: AnswerForm): Answers {
  let marks = 0;
  return {
    form,
    async ask(command, pattern = SYSTEM_CHAT, seconds = 30) {
      const from = server.lines.length;
      if (form === 'system-chat') {
        server.send(command);
        return server.waitFor(pattern, from, seconds);
      }
      marks++;
      const first = `~msm-answer-${marks}a~`;
      const last = `~msm-answer-${marks}b~`;
      // One write, so the three commands reach the console together.
      server.send(`say ${first}\n${command}\nsay ${last}`);
      if ((await server.waitFor(markerLine(last), from, seconds)) === undefined) return undefined;
      return answersBetween(server.lines, from, first, last)?.find((line) => pattern.test(line));
    },
  };
}

/**
 * Runs `datapack list enabled` and reads the server's answer form from its answer.
 *
 * @returns The answer line (in the server's own form) and the console's answers, or
 *   `undefined` when the command got no answer within `seconds`.
 */
export async function detectAnswers(
  server: Console,
  seconds = 30,
): Promise<{ enabled: string; answers: Answers } | undefined> {
  const from = server.lines.length;
  server.send('datapack list enabled');
  const enabled = await server.waitFor(ENABLED, from, seconds);
  if (enabled === undefined) return undefined;
  return { enabled, answers: consoleAnswers(server, answerForm(enabled)) };
}
