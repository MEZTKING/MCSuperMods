/**
 * The system prompt and the volatile project context block (ADR 0041 D3, D6).
 *
 * `systemPrompt()` is pure: no dates, no project content, no settings values, so the text is
 * byte-identical across runs and the cached prefix (tools, then system) holds. Everything that
 * changes goes into `projectContextBlock`, which the loop sends at the start of the run's user
 * message, after the cache breakpoint.
 */

import { assemblePrompt } from './prompt';
import type { AiMode } from './protocol';

// Every name this file exported before B681 still comes from here; the text lives in `prompt/`.
export * from './prompt';

/**
 * The system prompt; identical text on every call and for both run sizes (ADR 0125 D2): the
 * size of a run chooses only its effort and limits, so the cached prefix holds when it changes.
 */
export function systemPrompt(_size?: AiMode): string {
  return assemblePrompt();
}

/** The volatile facts about the project sent with each run. */
export interface AiProjectContext {
  targetId: string;
  mcVersion: string;
  namespaces: string[];
  kindCounts: Record<string, number>;
  hasModElement: boolean;
  /** A one-paragraph summary of the pending changeset, or an empty string. */
  pendingSummary: string;
  /** The mod's display name, when known. */
  modName?: string;
  /** The element open in the editor, when there is one. */
  open?: { id: string; kind: string; name: string };
  /**
   * Which Minecraft the mod is made for (ADR 0160 D1, D9), when not Java: `bedrock` or `both`.
   * Absent (or `java`) for a Java mod, whose context is unchanged.
   */
  edition?: 'java' | 'bedrock' | 'both';
  /**
   * Working together (ADR 0162 D12; B1484), while the mod is shared: whether the user shares it
   * (`host`) or joined someone's (`guest`), the host's shown name for a guest, and the others' names.
   * Absent while the mod is not shared, whose context is unchanged.
   */
  together?: { role: 'host' | 'guest'; host?: string | undefined; others: string[] };
}

/** The context's line while the mod is shared: "Working together: …" (ADR 0162 D12). */
function togetherLine({ role, host, others }: NonNullable<AiProjectContext['together']>): string {
  const whose = role === 'host' ? "the user's" : `${host ?? 'the host'}'s`;
  return `Working together: ${whose} mod; others here: ${others.join(', ') || 'none'}`;
}

/** Renders the project context as the text block that opens a run's user message. */
export function projectContextBlock(context: AiProjectContext): string {
  const kinds = Object.keys(context.kindCounts)
    .sort()
    .map((k) => `${k}: ${context.kindCounts[k]}`);
  const lines = [
    '<project_context>',
    `Target: ${context.targetId} (Minecraft ${context.mcVersion})`,
    ...(context.edition && context.edition !== 'java' ? [`Made for: ${context.edition}`] : []),
    ...(context.modName === undefined ? [] : [`Mod: ${context.modName}`]),
    ...(context.together === undefined ? [] : [togetherLine(context.together)]),
    ...(context.open === undefined
      ? []
      : [`Open: ${context.open.name} (${context.open.id}, ${context.open.kind})`]),
    `Namespaces: ${context.namespaces.length > 0 ? [...context.namespaces].sort().join(', ') : '(none)'}`,
    `Elements per kind: ${kinds.length > 0 ? kinds.join(', ') : '(none)'}`,
    `msm:mod element: ${context.hasModElement ? 'present' : 'absent'}`,
    `Pending changes: ${context.pendingSummary.trim() === '' ? '(none)' : context.pendingSummary.trim()}`,
    '</project_context>',
  ];
  return lines.join('\n');
}
