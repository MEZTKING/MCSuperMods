/**
 * Coming back after a dropped link (ADR 0162 D7 as found, B1471's TQ5; B1476): an ICE restart
 * on the **same** connections with no message at all. Neither side closes its connection on
 * `disconnected` or `failed`; both derive the next ICE user fragment and password from the
 * invite's one-time secret by HMAC, the guest sets them as a new offer and the host's answer
 * rebuilt from the host's kept candidates and fingerprint, the host sets the guest's offer
 * rebuilt with no candidates (it learns them from the guest's checks) and its own answer.
 *
 * Both sides must use the same credentials at the same time without telling each other. Each
 * attempt is named by its five-second slot on the host's clock (the guest learns how far its
 * clock is from the host's when the link opens), so a side that noticed the drop a little
 * later still lands on the same slot. Attempts run at each slot's start, every 5 s, for five
 * minutes from the drop; after that, or after a quit or a reload, new codes are needed.
 *
 * @packageDocumentation
 */

import { hmac, type ReducedDescription, rebuildSdp } from './codes';
import type { PeerLike } from './link';

/** Every 5 s for five minutes (B1471's TQ5). */
export const RESTART_TIMES = { every: 5000, forAtMost: 5 * 60 * 1000 } as const;

/** ICE credentials. */
export interface IceCredentials {
  readonly u: string;
  readonly p: string;
}

const enc = new TextEncoder();

/** The credentials of `side` for the attempt in `slot`, derived from the invite's secret. */
export async function derivedCredentials(
  secret: Uint8Array,
  side: 'host' | 'guest',
  slot: number,
): Promise<IceCredentials> {
  const mac = await hmac(secret, enc.encode(`msm-together-restart-1:${side}:${slot}`));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { u: `r${hex.slice(0, 7)}`, p: hex.slice(8, 40) };
}

/** `sdp` with its ICE user fragment and password replaced. */
export function withCredentials(sdp: string, credentials: IceCredentials): string {
  return sdp
    .replace(/a=ice-ufrag:\S+/g, `a=ice-ufrag:${credentials.u}`)
    .replace(/a=ice-pwd:\S+/g, `a=ice-pwd:${credentials.p}`);
}

/** The slot of `hostTime` (ms on the host's clock). */
export function slotAt(hostTime: number): number {
  return Math.floor(hostTime / RESTART_TIMES.every);
}

/** Milliseconds from `hostTime` to the start of the next slot. */
export function untilNextSlot(hostTime: number): number {
  return RESTART_TIMES.every - (hostTime % RESTART_TIMES.every);
}

/** What each side kept from the join for restarting. */
export interface RestartFacts {
  readonly secret: Uint8Array;
  readonly hostFingerprint: Uint8Array;
  readonly guestFingerprint: Uint8Array;
  /** The host's candidates from the invite (the same connection keeps its ports). */
  readonly hostCandidates: readonly string[];
}

/**
 * One restart attempt for `slot` on `peer`, as `side`. The guest offers; the host answers. No
 * message is sent: the other side does the same for the same slot.
 */
export async function restartOnce(
  peer: PeerLike,
  side: 'host' | 'guest',
  slot: number,
  facts: RestartFacts,
): Promise<void> {
  const host = await derivedCredentials(facts.secret, 'host', slot);
  const guest = await derivedCredentials(facts.secret, 'guest', slot);
  if (side === 'guest') {
    peer.restartIce();
    const offer = await peer.createOffer();
    await peer.setLocalDescription({ type: 'offer', sdp: withCredentials(offer.sdp ?? '', guest) });
    const answer: ReducedDescription = {
      ...host,
      f: facts.hostFingerprint,
      s: 'passive',
      c: facts.hostCandidates,
    };
    await peer.setRemoteDescription(rebuildSdp(answer, 'answer'));
  } else {
    const offer: ReducedDescription = { ...guest, f: facts.guestFingerprint, s: 'actpass', c: [] };
    await peer.setRemoteDescription(rebuildSdp(offer, 'offer'));
    const answer = await peer.createAnswer();
    await peer.setLocalDescription({
      type: 'answer',
      sdp: withCredentials(answer.sdp ?? '', host),
    });
  }
}
