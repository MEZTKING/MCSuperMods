/**
 * **Give me this block** (B743; K29, GL22): the exact `/give` of one filled command block, with
 * **Copy** and the sentence that only an operator in creative can place it. It shows the line;
 * it never puts the block into the test world's chests.
 *
 * Test ids (`<id>` is the `testId` prop): `<id>` (the panel), `<id>-line`, `<id>-copy`,
 * `<id>-note`, `<id>-copied`.
 *
 * @packageDocumentation
 */

import { Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../ui/Button';

/** Who can place a filled command block (GL22), in one sentence. */
export const GIVE_NOTE = 'Only an operator in creative can place it.';

/** Props of {@link GiveLine}. */
export interface GiveLineProps {
  /** The `/give` line, or `null` when this Minecraft version cannot make one. */
  readonly line: string | null;
  readonly testId: string;
  /** Copies text; the clipboard by default. */
  readonly copy?: (text: string) => Promise<void>;
}

const clipboardCopy = (text: string): Promise<void> => navigator.clipboard.writeText(text);

/** The give line panel; see the module comment. */
export function GiveLine({ line, testId, copy = clipboardCopy }: GiveLineProps) {
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  if (line === null) {
    return (
      <p className="text-muted text-xs" data-testid={testId}>
        This Minecraft version cannot give a filled command block from MSM.
      </p>
    );
  }
  return (
    <div
      className="flex flex-col gap-1 rounded border border-border p-2 text-xs"
      data-testid={testId}
    >
      <span className="text-muted">Type this in the chat in Minecraft:</span>
      <code
        className="break-all rounded bg-bg px-1 py-0.5 font-mono"
        data-testid={`${testId}-line`}
      >
        {line}
      </code>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className="text-xs"
          data-testid={`${testId}-copy`}
          onClick={() => {
            copy(line).then(
              () => setCopied('yes'),
              () => setCopied('failed'),
            );
          }}
        >
          <Copy size={12} aria-hidden />
          Copy
        </Button>
        {copied !== null && (
          <span className="text-muted" data-testid={`${testId}-copied`} aria-live="polite">
            {copied === 'yes' ? 'Copied.' : 'It could not be copied: select the line and copy it.'}
          </span>
        )}
      </div>
      <p className="text-muted" data-testid={`${testId}-note`}>
        {GIVE_NOTE}
      </p>
    </div>
  );
}
