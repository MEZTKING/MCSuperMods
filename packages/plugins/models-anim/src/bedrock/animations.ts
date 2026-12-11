/**
 * `msm:animation` to a Bedrock animation file, as stored (ADR 0155 D6, A2): MSM keeps animation
 * documents in format 1.8.0, a format Microsoft's examples use, so each animation goes as it is,
 * the `format_version` a string, and only its key changed to a name unique in the add-on
 * (`animation.<ns>.<set>.<key>`, `names.ts`), which a mob's client entity names. The file goes in
 * the resource pack's animations folder.
 */
import type { BedrockLowerContext, BedrockLowering, Element, JsonObject } from '@msm/plugin-api';
import { isRecord } from '../lowering/paths';
import { animationName, splitId } from './names';

/** The animation set left out whole, with its reason. */
function leftOut(element: Element, words: string): BedrockLowering {
  return {
    files: [],
    entries: [],
    leftOut: [{ element: { id: element.id, kind: element.kind }, reason: 'missing-name', words }],
  };
}

/** The animation set's part of the add-on. */
export function lowerAnimation(element: Element, context: BedrockLowerContext): BedrockLowering {
  if (!isRecord(element.data)) return leftOut(element, 'Its animations could not be read.');
  const document = structuredClone(element.data);
  const stored = document.animations;
  if (!isRecord(stored) || Object.keys(stored).length === 0) {
    return leftOut(element, 'It holds no animations to export.');
  }
  const { bedrockId, facts } = context;
  const animations: JsonObject = {};
  for (const key of Object.keys(stored).sort()) {
    animations[animationName(bedrockId, key)] = stored[key] ?? null;
  }
  document.animations = animations;
  if (typeof document.format_version === 'number') {
    document.format_version = String(document.format_version);
  } else if (typeof document.format_version !== 'string') {
    document.format_version = facts.formatVersions.animation;
  }
  const { namespace, path } = splitId(bedrockId);
  return {
    files: [
      {
        pack: 'resources',
        path: `${facts.paths.resources.animations}/${namespace}/${path}.animation.json`,
        contents: { json: document },
      },
    ],
    entries: [],
    leftOut: [],
  };
}
