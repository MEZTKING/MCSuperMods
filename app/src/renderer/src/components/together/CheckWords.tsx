/**
 * The three check words (ADR 0162 D3 as found): shown on both screens once the link is open and
 * the commitment done, so the two people can read them to each other before **Let them in**.
 *
 * @packageDocumentation
 */

/** The words in large type, with commas between them so a screen reader reads one line. */
export function CheckWords(props: { words: readonly string[]; testId: string }) {
  return (
    <p
      className="m-0 rounded-md border border-border-strong bg-surface-raised px-3 py-2 text-center font-semibold text-lg"
      data-testid={props.testId}
    >
      {props.words.map((word, index) => (
        <span key={word}>
          {index > 0 && <span className="text-muted">, </span>}
          {word}
        </span>
      ))}
    </p>
  );
}
