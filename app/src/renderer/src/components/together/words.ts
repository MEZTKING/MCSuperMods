/**
 * The words of working together's screens (ADR 0162 D1, D3, D7; brief B1481): the panel, the
 * invite and join steps, the check words, each guest's row, the ended notice and **Keep a
 * copy…**. One place, so the search's words (B1484) and the tests read the same sentences.
 * The runners' own sentences (a refusal, "Ann has stopped sharing") stay beside them.
 *
 * @packageDocumentation
 */

/** Every label and sentence the screens show (new user-facing words, B1481). */
export const TOGETHER_WORDS = {
  title: 'Working together',
  intro:
    'Work on one mod with friends, each on their own computer. The mod stays on the computer of the person who shares it.',
  invite: 'Invite someone',
  join: 'Join a mod…',
  joinTitle: 'Join a mod',
  yourName: 'Your name',
  yourNameHint: 'Shown to the people you work with.',
  needName: 'Type the name to show to the others first.',
  needMod: 'Open a mod first to share it.',
  inviteCode: 'Invite code',
  inviteHint:
    'Send this code to your friend however you already talk. It works once and for 30 minutes.',
  copy: 'Copy',
  copied: 'Copied',
  answerLabel: 'Their answer code',
  answerHint: 'Paste the answer code your friend sends back.',
  connect: 'Connect',
  connecting: 'Connecting…',
  pasteInvite: 'Paste the invite code',
  makeAnswer: 'Make my answer code',
  answerCode: 'Your answer code',
  answerBack: (host: string) => `Send this answer code back to ${host}.`,
  checkThese: (host: string) => `Check that ${host} sees these words too, then wait to be let in:`,
  joining: (host: string) => `Bringing ${host}'s mod to this computer…`,
  letIn: 'Let them in',
  no: 'No',
  canChange: 'Can change things',
  canLook: 'Can only look',
  sendOut: 'Send them out',
  stop: 'Stop sharing',
  leave: 'Leave',
  tryAgain: 'Try again',
  allow: 'Allow',
  dropped: (name: string) => `The link to ${name} dropped. It is being tried again.`,
  keepCopy: 'Keep a copy…',
  close: 'Close',
  guests: 'People joined',
  noGuests: 'Nobody has joined yet.',
  missing: (plugins: string) => `They lack ${plugins}: those things are read-only for them.`,
  onlyLook: 'You can only look at this mod.',
  bigAsk: (name: string, label: string) => `${name} wants to make a big change: ${label}`,
  keepTitle: 'Keep a copy',
  keepIntro: (host: string) =>
    `Save this copy of ${host}'s mod as a new mod of your own, with ${host} credited in Pack settings.`,
  keeping: 'Making your copy…',
  kept: 'Your copy is open as a mod of your own.',
  closePanel: 'Close',
} as const;

/** "Ann wants to join with these words:" (D3). */
export function wantsToJoinWords(name: string): string {
  return `${name} wants to join with these words:`;
}

/** "Ann", "Ann and Ben", "Ann, Ben and Cy". */
export function namesInWords(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The status bar's line: "Working together with Ann and Ben". */
export function workingWithWords(names: readonly string[]): string {
  return names.length === 0
    ? 'Working together: nobody has joined yet'
    : `Working together with ${namesInWords(names)}`;
}

/** Whether a runner's words are a guest's save on the host: "Saved on Ann's computer at 14:02". */
export const isSavedWords = (words: string): boolean =>
  /^Saved on .+'s computer at \d\d:\d\d$/.test(words);
