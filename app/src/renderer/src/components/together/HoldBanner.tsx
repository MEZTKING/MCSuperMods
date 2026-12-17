/**
 * Above a long text someone else is writing (ADR 0162 D5, brief B1482): "Ann is writing here";
 * the text reads live and cannot be typed in until they stop. Its own chunk, loaded only while
 * the mod is shared and someone else holds the text.
 *
 * @packageDocumentation
 */

/** "Ann is writing here". */
export const writingWords = (name: string): string => `${name} is writing here`;

/** "Ann is writing here". */
export default function HoldBanner({ by }: { by: string }) {
  return (
    <p
      role="status"
      data-testid="hold-banner"
      className="rounded border border-border-strong bg-panel px-2 py-1 text-xs"
    >
      {writingWords(by)}
    </p>
  );
}
