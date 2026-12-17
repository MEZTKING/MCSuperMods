/**
 * Why a link or a code failed, in words (ADR 0162 D2 and D3, the plan's E3; B1476). Which path
 * failed is said from what the configuration held: no address check, the address check, or a
 * relay (only through it or as well).
 *
 * @packageDocumentation
 */

import type { CodeProblem } from './codes';

/** Every way a code or a link can fail. */
export type LinkFailure =
  | CodeProblem
  /** An answer pasted after its invite was answered, closed or 30 minutes old. */
  | 'code-used-or-old'
  /** An answer whose HMAC does not match this invite's secret. */
  | 'code-other-invite'
  /** A relay without a user name or a password. */
  | 'relay-needs-login'
  /** No address gathered at all (no network). */
  | 'no-addresses'
  /** Only through a relay, and the relay gave no address within 20 s. */
  | 'relay-no-addresses'
  /** The host's link did not open within 30 s of the answer. */
  | 'unreachable'
  /** The guest's link did not open within the invite's 30 minutes. */
  | 'not-answered'
  /** The other side's reveal did not match its commitment. */
  | 'words-mismatch'
  /** Frames out of order or unreadable. */
  | 'broken'
  /** Five minutes of tries after a drop. */
  | 'gave-up'
  /** The other side closed the link. */
  | 'closed-by-other';

/** What the configuration held, for the path's words. */
export interface PathFacts {
  readonly stun: boolean;
  readonly relay: boolean;
  readonly relayOnly: boolean;
}

/**
 * The sentence for `failure`, with `other` the other person's name ("Ann").
 *
 * @param failure - What failed.
 * @param other - The other person's name, or a plain stand-in when it is not known yet.
 * @param path - What the configuration held.
 */
export function linkFailureWords(failure: LinkFailure, other: string, path?: PathFacts): string {
  const person = other.trim() === '' ? 'The other person' : other.trim();
  const name = other.trim() === '' ? 'the other computer' : `${person}'s computer`;
  switch (failure) {
    case 'code-damaged':
      return 'This code is not complete or has been changed. Copy all of it again.';
    case 'code-is-invite':
      return 'This is an invite code. Paste the answer code your friend sent back.';
    case 'code-is-answer':
      return 'This is an answer code. Paste the invite code your friend sent you.';
    case 'code-other-version':
      return 'This code was made by another version of MCSuperMods. You both need the same version.';
    case 'code-used-or-old':
      return 'This code has been used or is more than 30 minutes old. Ask for a new one.';
    case 'code-other-invite':
      return 'This answer code is for another invite. Ask for the answer to this one.';
    case 'relay-needs-login':
      return 'A relay needs a user name and a password.';
    case 'no-addresses':
      return 'This computer found no network to link through. Check that it is online.';
    case 'relay-no-addresses':
      return 'Your relay did not answer within 20 seconds. Check its address, user name and password.';
    case 'unreachable':
      if (path?.relayOnly === true)
        return `Could not reach ${name} through your relay within 30 seconds.`;
      if (path?.relay === true) {
        return `Could not reach ${name}, even through your relay. Check its address, user name and password.`;
      }
      return `Could not reach ${name}. Try the same network, a VPN you both use, or a relay of your own.`;
    case 'not-answered':
      return `${person} did not use your answer code within 30 minutes. Ask for a new invite code.`;
    case 'words-mismatch':
      return 'The link could not be checked, so it was closed. Someone may have changed a code on the way. Start again with new codes.';
    case 'broken':
      return `The link to ${name} sent something that could not be read, so it was closed.`;
    case 'gave-up':
      return `Could not reach ${name} again for five minutes. Start again with new codes.`;
    case 'closed-by-other':
      return `${person} closed the link.`;
  }
}
