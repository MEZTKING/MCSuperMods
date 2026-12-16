import { notesOf, noteFor, type Left } from './notes';
export function FieldNote(props: { pointer: string; id: string; kind: string; data: unknown; leftOut: readonly Left[] }) {
  const words = noteFor(notesOf(props.id, props.kind, props.leftOut, props.data, () => undefined), props.pointer);
  if (words === undefined) return null;
  return <p className="msm-field-note" role="note" aria-live="polite"><span aria-hidden="true">B</span> {words}</p>;
}
export function SectionHead(props: { count: number }) {
  return props.count === 0 ? null : <p className="msm-section-note">Bedrock leaves out {props.count === 1 ? 'one thing' : `${props.count} things`} in this section.</p>;
}
