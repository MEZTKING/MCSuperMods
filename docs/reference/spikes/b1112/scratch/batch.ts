// Throwaway (B1112): send many console commands at once and collect one answer line for each.
import type { Server } from './server.ts';

/** Every command must answer with exactly one line matching `answer` (in order). */
export async function batch(s: Server, commands: string[], answer: RegExp, seconds = 120): Promise<(string | undefined)[]> {
  const from = s.lines.length;
  for (const c of commands) s.send(c);
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const got = s.lines.slice(from).filter((l) => answer.test(l));
    if (got.length >= commands.length || Date.now() > deadline) {
      return commands.map((_, i) => got[i]);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}
