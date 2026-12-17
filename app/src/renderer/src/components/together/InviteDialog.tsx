/**
 * **Invite someone** (ADR 0162 D3; brief B1481): the host's name, the invite code with **Copy**
 * to send to a friend however they already talk, and the field for the answer code the friend
 * sends back. The code is about 300 characters and works once and for 30 minutes (D3 as found).
 *
 * @packageDocumentation
 */

import { useId, useState } from 'react';
import { Button, primaryButtonClass } from '../ui/Button';
import { TOGETHER_WORDS } from './words';

/** A code to send, read-only and selectable, with **Copy**. */
export function CodeBox(props: {
  label: string;
  code: string;
  hint: string;
  testId: string;
  /** Copies text; the clipboard by default. */
  copy?: (text: string) => Promise<void>;
}) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  const copy = props.copy ?? ((text: string) => navigator.clipboard.writeText(text));
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium text-sm">
        {props.label}
      </label>
      <textarea
        id={id}
        readOnly
        rows={3}
        value={props.code}
        className="w-full resize-none break-all rounded border border-border bg-surface px-2 py-1 font-mono text-xs"
        data-testid={props.testId}
        onFocus={(event) => event.currentTarget.select()}
      />
      <p className="m-0 text-muted text-xs">{props.hint}</p>
      <Button
        className="self-start"
        data-testid={`${props.testId}-copy`}
        onClick={() => {
          copy(props.code).then(
            () => setCopied(true),
            () => setCopied(false),
          );
        }}
      >
        {copied ? TOGETHER_WORDS.copied : TOGETHER_WORDS.copy}
      </Button>
    </div>
  );
}

/** A field to paste a code into, with its button. */
export function PasteBox(props: {
  label: string;
  hint?: string;
  action: string;
  busy: boolean;
  testId: string;
  onSubmit(code: string): void;
}) {
  const id = useId();
  const [code, setCode] = useState('');
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (code.trim() !== '') props.onSubmit(code);
      }}
    >
      <label htmlFor={id} className="font-medium text-sm">
        {props.label}
      </label>
      <textarea
        id={id}
        rows={3}
        value={code}
        spellCheck={false}
        className="w-full resize-none break-all rounded border border-border-strong bg-surface px-2 py-1 font-mono text-xs"
        data-testid={props.testId}
        onChange={(event) => setCode(event.target.value)}
      />
      {props.hint !== undefined && <p className="m-0 text-muted text-xs">{props.hint}</p>}
      <button
        type="submit"
        className={`${primaryButtonClass} self-start`}
        disabled={props.busy || code.trim() === ''}
        data-testid={`${props.testId}-submit`}
      >
        {props.busy ? TOGETHER_WORDS.connecting : props.action}
      </button>
    </form>
  );
}

/** The name shown to others, typed once and kept in Settings. */
export function NameField(props: { name: string; onName(name: string): void; testId: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium text-sm">
        {TOGETHER_WORDS.yourName}
      </label>
      <input
        id={id}
        type="text"
        maxLength={40}
        value={props.name}
        className="rounded border border-border-strong bg-surface px-2 py-1 text-sm"
        data-testid={props.testId}
        onChange={(event) => props.onName(event.target.value)}
      />
      <p className="m-0 text-muted text-xs">{TOGETHER_WORDS.yourNameHint}</p>
    </div>
  );
}

/** The host's invite: before a code, the name and **Invite someone**; then the code and answer. */
export function InviteDialog(props: {
  name: string;
  invite: string | null;
  busy: boolean;
  /** Whether a mod is open to share. */
  hasMod: boolean;
  onName(name: string): void;
  onInvite(): void;
  onAnswer(code: string): void;
  copy?: (text: string) => Promise<void>;
}) {
  if (props.invite === null) {
    return (
      <section className="flex flex-col gap-2" aria-label={TOGETHER_WORDS.invite}>
        <NameField name={props.name} onName={props.onName} testId="together-name" />
        <button
          type="button"
          className={`${primaryButtonClass} self-start`}
          disabled={props.busy || !props.hasMod}
          data-testid="together-invite"
          onClick={props.onInvite}
        >
          {TOGETHER_WORDS.invite}
        </button>
        {!props.hasMod && <p className="m-0 text-muted text-xs">{TOGETHER_WORDS.needMod}</p>}
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-3" aria-label={TOGETHER_WORDS.invite}>
      <CodeBox
        label={TOGETHER_WORDS.inviteCode}
        code={props.invite}
        hint={TOGETHER_WORDS.inviteHint}
        testId="together-invite-code"
        {...(props.copy === undefined ? {} : { copy: props.copy })}
      />
      <PasteBox
        label={TOGETHER_WORDS.answerLabel}
        hint={TOGETHER_WORDS.answerHint}
        action={TOGETHER_WORDS.connect}
        busy={props.busy}
        testId="together-answer"
        onSubmit={props.onAnswer}
      />
    </section>
  );
}
