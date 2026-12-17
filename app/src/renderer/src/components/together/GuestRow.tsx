/**
 * One guest in the host's panel (ADR 0162 D1, D3): "Connecting…" while the link opens, then
 * "Ben wants to join with these words:" with **Let them in** and **No**, then the guest's row
 * with **Can change things** or **Can only look** and **Send them out**.
 *
 * @packageDocumentation
 */

import { useState } from 'react';
import type { HostGuestView } from '../../session/together/host';
import { Button } from '../ui/Button';
import { CheckWords } from './CheckWords';
import { namesInWords, TOGETHER_WORDS, wantsToJoinWords } from './words';

/** What the row can do. */
export interface GuestRowActions {
  letIn(id: string, can: 'change' | 'look'): void;
  turnAway(id: string): void;
  setCan(id: string, can: 'change' | 'look'): void;
  sendOut(id: string): void;
}

/** One guest, by their stage. */
export function GuestRow({ guest, actions }: { guest: HostGuestView; actions: GuestRowActions }) {
  const testId = `together-guest-${guest.id}`;
  const [asked, setAsked] = useState<'change' | 'look'>('change');
  if (guest.stage === 'checking') {
    return (
      <li className="flex items-center gap-2 text-sm" data-testid={testId}>
        <span className="font-medium">{guest.name}</span>
        <span className="text-muted" data-testid={`${testId}-connecting`}>
          {TOGETHER_WORDS.connecting}
        </span>
      </li>
    );
  }
  if (guest.stage === 'asking' && guest.words !== undefined) {
    return (
      <li className="flex flex-col gap-2" data-testid={testId}>
        <p className="m-0 text-sm" data-testid={`${testId}-asking`}>
          {wantsToJoinWords(guest.name)}
        </p>
        <CheckWords words={guest.words} testId={`${testId}-words`} />
        {guest.missingPlugins.length > 0 && (
          <p className="m-0 text-muted text-xs">
            {TOGETHER_WORDS.missing(namesInWords(guest.missingPlugins))}
          </p>
        )}
        <CanChoice
          name={`together-ask-${guest.id}`}
          who={guest.name}
          can={asked}
          testId={testId}
          onChange={setAsked}
        />
        <div className="flex flex-wrap gap-1.5">
          <Button data-testid={`${testId}-let-in`} onClick={() => actions.letIn(guest.id, asked)}>
            {TOGETHER_WORDS.letIn}
          </Button>
          <Button data-testid={`${testId}-no`} onClick={() => actions.turnAway(guest.id)}>
            {TOGETHER_WORDS.no}
          </Button>
        </div>
      </li>
    );
  }
  return (
    <li className="flex flex-col gap-1.5" data-testid={testId}>
      <span className="text-sm">
        <span className="font-medium">{guest.name}</span>
        {guest.stage === 'dropped' && (
          <span className="text-muted"> {TOGETHER_WORDS.dropped(guest.name)}</span>
        )}
      </span>
      <CanChoice
        name={`together-can-${guest.id}`}
        who={guest.name}
        can={guest.can}
        testId={testId}
        onChange={(can) => actions.setCan(guest.id, can)}
      />
      <Button
        className="self-start"
        data-testid={`${testId}-send-out`}
        onClick={() => actions.sendOut(guest.id)}
      >
        {TOGETHER_WORDS.sendOut}
      </Button>
    </li>
  );
}

/** **Can change things** or **Can only look**, as two radio buttons. */
function CanChoice(props: {
  name: string;
  who: string;
  can: 'change' | 'look';
  testId: string;
  onChange(can: 'change' | 'look'): void;
}) {
  return (
    <fieldset className="m-0 flex flex-wrap gap-3 border-0 p-0 text-sm">
      <legend className="sr-only">What {props.who} may do</legend>
      {(['change', 'look'] as const).map((can) => (
        <label key={can} className="flex items-center gap-1">
          <input
            type="radio"
            name={props.name}
            checked={props.can === can}
            data-testid={`${props.testId}-${can}`}
            onChange={() => props.onChange(can)}
          />
          {can === 'change' ? TOGETHER_WORDS.canChange : TOGETHER_WORDS.canLook}
        </label>
      ))}
    </fieldset>
  );
}
