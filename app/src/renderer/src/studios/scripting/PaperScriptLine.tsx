/**
 * The Script Studio's line **On a Paper server** (ADR 0144 A8, B1109), under More options:
 * "runs." for a script that names only what the Paper runtime's script host has, or the
 * sentence the Paper export refuses it with, naming the first thing it uses beyond that ("The
 * script <id> uses <member>, which needs MSM’s Fabric mod."). It follows edits: the text in the
 * editor is checked again a moment after each change, and the last answer stays until the next
 * one is there.
 *
 * Loaded by `import()` from the Script Studio, with `session/paper-script` behind it, so the
 * check stays out of first paint. Without a TypeScript service nothing is shown.
 *
 * @packageDocumentation
 */

import type { Project, ResourceLocation } from '@msm/core';
import { useEffect, useState } from 'react';
import { PAPER_SCRIPT_RUNS, paperScriptLine } from '../../session/paper-script';
import type { ScriptingChecker } from '../../session/scripting-problems';

/** The line's lead. */
export const PAPER_SCRIPT_LABEL = 'On a Paper server:';

/** Shown until the first answer. */
export const PAPER_SCRIPT_CHECKING = 'checking…';

/** Pause after the last change before the script is checked again. */
export const PAPER_SCRIPT_DELAY_MS = 250;

/** Props of {@link PaperScriptLine}. */
export interface PaperScriptLineProps {
  /** The open project: the scripts this one may `require`. */
  project: Project;
  /** The script shown. */
  id: ResourceLocation;
  /** Its text as the editor has it now. */
  source: string;
  /** `msm-runtime.d.ts`. */
  typings: string;
  /** The TypeScript service; the preload's `window.msm.scripting` by default, `null` for none. */
  checker?: ScriptingChecker | null;
  /** The pause before a check; {@link PAPER_SCRIPT_DELAY_MS} by default. */
  delayMs?: number;
}

function windowChecker(): ScriptingChecker | null {
  return typeof window === 'undefined' ? null : (window.msm?.scripting ?? null);
}

/** The line; test id `script-paper-line`, `data-runs` once an answer is there. */
export default function PaperScriptLine(props: PaperScriptLineProps) {
  const { project, id, source, typings, delayMs = PAPER_SCRIPT_DELAY_MS } = props;
  const checker = props.checker === undefined ? windowChecker() : props.checker;
  const [words, setWords] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (checker === null) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      paperScriptLine({ checker, typings, project, id, source }).then(
        (text) => {
          if (!live) return;
          setWords(text);
          setFailed(false);
        },
        () => {
          if (live) setFailed(true);
        },
      );
    }, delayMs);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [checker, typings, project, id, source, delayMs]);
  // Nothing can be said without the service, or while it fails.
  if (checker === null || failed) return null;
  return (
    <p
      className="text-muted text-xs"
      data-testid="script-paper-line"
      {...(words === null ? {} : { 'data-runs': String(words === PAPER_SCRIPT_RUNS) })}
    >
      {PAPER_SCRIPT_LABEL} {words ?? PAPER_SCRIPT_CHECKING}
    </p>
  );
}
