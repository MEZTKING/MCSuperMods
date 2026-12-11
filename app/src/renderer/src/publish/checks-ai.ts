/**
 * The AI question before a publish (ADR 0152 D12; B1267). Modrinth's rules (section 6) ask a
 * project to disclose substantial use of generative AI, do not let a project made mostly by AI
 * be listed publicly, and allow no AI-made picture on a project's page. So:
 *
 * - every publish asks "Did AI make a large part of this mod?" (a blocking check until it is
 *   answered), with what MCSuperMods knows as hints: the AI helper's applied changes (history's
 *   points made before them, ADR 0153 D3) and the mod's pictures made with **Make with AI**
 *   (their `msm-ai` PNG note, `components/ai-pictures/ai-note.ts`);
 * - a picture with that note is refused for the icon and the gallery, quoting Modrinth's rule;
 * - Modrinth's API has no field for the disclosure (B1261's M7), so after a "Yes" the done step
 *   says where to set it on Modrinth.
 *
 * Blockloom's drawings are MCSuperMods' own procedural pictures, not generative AI: their
 * `blockloom` note is not an AI note. Pure but for the reads it is given.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { HistoryPointView } from '../../../shared/history';
import { readAiNote } from '../components/ai-pictures/ai-note';
import type { PublishCheck } from './checks';

/** The AI question's check id. */
export const AI_QUESTION_ID = 'ai.question';

/** The question (D12). */
export const AI_QUESTION = 'Did AI make a large part of this mod?';

/** The answers' words. */
export const AI_ANSWER_WORDS = Object.freeze({
  yes: 'Yes, AI made a large part of it',
  no: 'No',
});

/**
 * The label of the history point made before the AI helper's changes are applied: the same
 * words as `AI_BEFORE_LABEL` in `components/ai/ai-controller.ts` (a test pins them), kept here
 * so the Publish dialog's chunk does not load the helper.
 */
export const AI_HELPER_POINT_LABEL = "Before the AI helper's changes";

/** Modrinth's rule on pictures, as its content rules (section 6.2) word it. */
export const MODRINTH_AI_PICTURE_RULE =
  'No images uploaded to a gallery, icon, description, or any other part of a project page may be created or derived from generative AI output.';

/** What MCSuperMods knows of AI in the mod. */
export interface AiHints {
  /** How many times the AI helper's changes were applied (history's points). */
  readonly helperChanges: number;
  /** The mod's pictures made with **Make with AI**, as `<namespace>:<path>`. */
  readonly pictures: readonly string[];
}

/** The most pictures read for their notes; past it the rest are not looked at. */
export const MAX_PICTURES_READ = 2000;

/** How many of history's points came before an AI helper's Apply. */
export function helperChangesIn(
  points: readonly Pick<HistoryPointView, 'kind' | 'label'>[],
): number {
  return points.filter((point) => point.kind === 'before' && point.label === AI_HELPER_POINT_LABEL)
    .length;
}

/** History's points through main (`window.msm.history`), or none when no history is kept. */
export async function historyPoints(
  history: { list(): Promise<{ ok: boolean; points?: HistoryPointView[] }> } | undefined,
): Promise<HistoryPointView[]> {
  if (history === undefined) return [];
  try {
    const answer = await history.list();
    return answer.ok ? (answer.points ?? []) : [];
  } catch {
    return [];
  }
}

/** The mod's PNG pictures that carry the `msm-ai` note. */
export async function notedPictures(
  project: Pick<Project, 'namespaces'>,
  readAsset: (namespace: string, path: string) => Promise<Uint8Array>,
): Promise<string[]> {
  const out: string[] = [];
  let read = 0;
  for (const namespace of project.namespaces) {
    for (const asset of namespace.assets) {
      if (!asset.path.toLowerCase().endsWith('.png')) continue;
      if (read >= MAX_PICTURES_READ) return out;
      read += 1;
      try {
        if (readAiNote(await readAsset(namespace.name, asset.path)) !== null) {
          out.push(`${namespace.name}:${asset.path}`);
        }
      } catch {
        // A picture that cannot be read gives no hint.
      }
    }
  }
  return out;
}

/** The hints as lines under the question. */
export function aiHintLines(hints: AiHints): string[] {
  const out: string[] = [];
  if (hints.helperChanges > 0) {
    out.push(
      hints.helperChanges === 1
        ? 'The AI helper changed this mod once (from its history).'
        : `The AI helper changed this mod ${hints.helperChanges} times (from its history).`,
    );
  }
  if (hints.pictures.length > 0) {
    out.push(
      hints.pictures.length === 1
        ? '1 picture in this mod was made with Make with AI.'
        : `${hints.pictures.length} pictures in this mod were made with Make with AI.`,
    );
  }
  if (out.length === 0)
    out.push('MCSuperMods knows of no AI-made changes or pictures in this mod.');
  return out;
}

/** The AI question as a check: it keeps **Publish** off until it is answered. */
export function aiQuestionCheck(): PublishCheck {
  return {
    id: AI_QUESTION_ID,
    level: 'blocks',
    sentence: `${AI_QUESTION} Modrinth asks every project to say so.`,
    confirm: AI_QUESTION,
  };
}

/** What is said after the answer "Yes". */
export const AI_YES_LINES: readonly string[] = Object.freeze([
  'Modrinth does not let a project made mostly by AI be listed publicly.',
  'Modrinth cannot be told this from MCSuperMods: after publishing, open your project on Modrinth and add the content disclosure “Contains AI-generated content”.',
]);

/** The done step's sentence after the answer "Yes" (M7: no field in Modrinth's API). */
export const AI_DISCLOSURE_DONE =
  'You said AI made a large part of this mod: on your project’s page on Modrinth, add the content disclosure “Contains AI-generated content”.';

/**
 * The blocking check of a picked icon or gallery picture whose bytes carry the AI note, or
 * `null` when they do not.
 */
export function aiPictureCheck(
  key: string,
  title: string,
  bytes: Uint8Array,
  icon: boolean,
): PublishCheck | null {
  if (readAiNote(bytes) === null) return null;
  const where = icon ? 'be the icon' : 'go in the gallery';
  return {
    id: `picture.${icon ? 'icon' : 'gallery'}.${key}.ai`,
    level: 'blocks',
    sentence: `${title} was made with Make with AI, so it cannot ${where}. Modrinth’s rules say: “${MODRINTH_AI_PICTURE_RULE}”`,
  };
}
