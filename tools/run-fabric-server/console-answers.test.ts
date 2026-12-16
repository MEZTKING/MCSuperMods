import { describe, expect, it } from 'vitest';
import {
  answerForm,
  answersBetween,
  consoleAnswers,
  detectAnswers,
  ENABLED,
  SYSTEM_CHAT,
} from './console-answers.ts';
import type { Console } from './vanilla-datapack.ts';

const ZIP = 'msm-sample-data-pack-x.zip';
const AT = '[12:21:42] [Server thread/INFO]: ';
/** The answer to `datapack list enabled` on 26.4 and on 1.21.11 (both measured 2026-12-16). */
const ENABLED_26 = `${AT}System chat: There are 2 data pack(s) enabled: [vanilla (built-in)], [file/${ZIP} (world)]`;
const ENABLED_1_21 = `${AT}There are 2 data pack(s) enabled: [vanilla (built-in)], [file/${ZIP} (world)]`;

/**
 * A console that answers like a server of either form: each command's answers (by the
 * function), with `say` echoed as `[Not Secure] [Server] <text>` and lines of the server's own
 * put in where asked.
 */
function fakeServer(
  form: 'system-chat' | 'plain',
  answer: (command: string) => string[],
  between: (command: string) => string[] = () => [],
): Console & { sent: string[] } {
  const lines: string[] = [];
  const sent: string[] = [];
  return {
    lines,
    sent,
    exited: Promise.resolve(0),
    send(text) {
      for (const command of text.split('\n')) {
        sent.push(command);
        lines.push(...between(command));
        if (command.startsWith('say ')) {
          lines.push(`${AT}[Not Secure] [Server] ${command.slice(4)}`);
          continue;
        }
        for (const line of answer(command)) {
          lines.push(form === 'system-chat' ? `${AT}System chat: ${line}` : `${AT}${line}`);
        }
      }
    },
    async waitFor(pattern, from) {
      return lines.slice(from).find((line) => pattern.test(line));
    },
  };
}

const ANSWERS: Record<string, string[]> = {
  'datapack list enabled': [
    `There are 2 data pack(s) enabled: [vanilla (built-in)], [file/${ZIP} (world)]`,
  ],
  'difficulty hard': ['The difficulty has been set to Hard'],
  'summon minecraft:wolf 0 0 0': ['Summoned new Wolf'],
  'execute if entity @e[type=minecraft:wolf]': ['Test passed, count: 1'],
  'save-all flush': ['Saving the game (this may take a moment!)', 'Saved the game'],
  'foo bar': ['Unknown or incomplete command. See below for error', 'foo bar<--[HERE]'],
};
const answer = (command: string) => ANSWERS[command] ?? [];

describe('answerForm', () => {
  it('reads the form from the answer to datapack list enabled', () => {
    expect(ENABLED.test(ENABLED_26) && ENABLED.test(ENABLED_1_21)).toBe(true);
    expect(answerForm(ENABLED_26)).toBe('system-chat');
    expect(answerForm(ENABLED_1_21)).toBe('plain');
    // The sample's own load message names a data pack but is no answer to the list.
    expect(ENABLED.test(`${AT}[Not Secure] [Server] MCSuperMods sample data pack loaded`)).toBe(
      false,
    );
  });
});

describe('the System chat: form', () => {
  it('sends each command alone and takes only a System chat: line for an answer', async () => {
    const server = fakeServer('system-chat', answer, (command) =>
      command === 'difficulty hard'
        ? [
            "[12:21:43] [Server thread/WARN]: Can't keep up! Is the server overloaded? Running 2000ms or 40 ticks behind",
            `${AT}Server empty for 60 seconds, pausing`,
          ]
        : [],
    );
    const detected = await detectAnswers(server);
    expect(detected?.answers.form).toBe('system-chat');
    expect(detected?.enabled).toBe(ENABLED_26);
    const answers = detected?.answers ?? consoleAnswers(server, 'system-chat');
    expect(await answers.ask('difficulty hard')).toBe(
      `${AT}System chat: The difficulty has been set to Hard`,
    );
    expect(await answers.ask('execute if entity @e[type=minecraft:wolf]', /Test passed/)).toBe(
      `${AT}System chat: Test passed, count: 1`,
    );
    expect(server.sent).toEqual([
      'datapack list enabled',
      'difficulty hard',
      'execute if entity @e[type=minecraft:wolf]',
    ]);
    expect(SYSTEM_CHAT.test(`${AT}Server empty for 60 seconds, pausing`)).toBe(false);
  });
});

describe('the plain form', () => {
  it('reads the answers between two markers and gives them in the System chat: form', async () => {
    const server = fakeServer('plain', answer);
    const detected = await detectAnswers(server);
    expect(detected?.answers.form).toBe('plain');
    const answers = detected?.answers ?? consoleAnswers(server, 'plain');
    expect(await answers.ask('difficulty hard')).toBe(
      `${AT}System chat: The difficulty has been set to Hard`,
    );
    expect(await answers.ask('summon minecraft:wolf 0 0 0')).toBe(
      `${AT}System chat: Summoned new Wolf`,
    );
    expect(await answers.ask('execute if entity @e[type=minecraft:wolf]', /Test passed/)).toBe(
      `${AT}System chat: Test passed, count: 1`,
    );
    expect(await answers.ask('save-all flush', /Saved the game/)).toBe(
      `${AT}System chat: Saved the game`,
    );
    // An error is an answer too, as on 26.x.
    expect(await answers.ask('foo bar')).toBe(
      `${AT}System chat: Unknown or incomplete command. See below for error`,
    );
    expect(server.sent.slice(1, 4)).toEqual([
      'say ~msm-answer-1a~',
      'difficulty hard',
      'say ~msm-answer-1b~',
    ]);
  });

  it("never takes a line of the server's own for an answer", async () => {
    const own = [
      `${AT}Server empty for 60 seconds, pausing`,
      "[12:21:43] [Server thread/WARN]: Can't keep up! Is the server overloaded? Running 2000ms or 40 ticks behind",
      `${AT}Saving chunks for level 'ServerLevel[world]'/minecraft:overworld`,
      `${AT}ThreadedAnvilChunkStorage (world): All chunks are saved`,
      '[12:21:43] [Worker-Main-2/INFO]: Preparing spawn area: 100%',
    ];
    // A command with no answer of its own, the server's lines around it and between its markers.
    const server = fakeServer('plain', answer, () => own);
    const answers = consoleAnswers(server, 'plain');
    expect(await answers.ask('setblock 0 0 0 minecraft:stone')).toBeUndefined();
    // The answer comes after the server's own lines.
    expect(await answers.ask('difficulty hard')).toBe(
      `${AT}System chat: The difficulty has been set to Hard`,
    );
    // A line before the first marker is never read, whatever it says.
    const lines = [
      `${AT}Test passed, count: 9`,
      `${AT}[Not Secure] [Server] ~m1a~`,
      `${AT}Test failed`,
      `${AT}[Not Secure] [Server] ~m1b~`,
      `${AT}Test passed, count: 7`,
    ];
    expect(answersBetween(lines, 0, '~m1a~', '~m1b~')).toEqual([`${AT}System chat: Test failed`]);
    expect(answersBetween(lines, 0, '~m1a~', '~m2b~')).toBeUndefined();
  });

  it('gives no answer when the second marker never came back', async () => {
    const server = fakeServer('plain', answer);
    server.send = (text) => {
      server.sent.push(...text.split('\n'));
    };
    expect(await consoleAnswers(server, 'plain').ask('difficulty hard')).toBeUndefined();
  });
});
