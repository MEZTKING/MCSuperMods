/**
 * **Keep a copy…** (ADR 0162 D7; brief B1481): a guest whose session ended may keep the mod as a
 * new mod of their own, with the person who shared it credited in Pack settings. Main asks for
 * an empty folder and copies the working folder there, after the copy in memory is saved into
 * it (the working folder lacks the changes made since joining); the copy then opens.
 *
 * @packageDocumentation
 */

import { primaryButtonClass } from '../ui/Button';
import { TOGETHER_WORDS } from './words';

/** The part of the ended notice that keeps a copy. */
export function KeepCopyDialog(props: {
  host: string;
  busy: boolean;
  error: string | null;
  onKeep(): void;
}) {
  return (
    <section className="flex flex-col gap-2" aria-label={TOGETHER_WORDS.keepTitle}>
      <p className="m-0 text-sm">{TOGETHER_WORDS.keepIntro(props.host)}</p>
      <button
        type="button"
        className={`${primaryButtonClass} self-start`}
        disabled={props.busy}
        data-testid="together-keep-copy"
        onClick={props.onKeep}
      >
        {props.busy ? TOGETHER_WORDS.keeping : TOGETHER_WORDS.keepCopy}
      </button>
      {props.error !== null && (
        <p className="m-0 text-error text-sm" role="alert" data-testid="together-keep-error">
          {props.error}
        </p>
      )}
    </section>
  );
}
