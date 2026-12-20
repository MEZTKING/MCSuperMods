/**
 * Working together's facts in main (ADR 0162 D2, D-i; B1475): the default STUN address, the
 * files under `<msmHome>/` and the limits main enforces.
 *
 * @packageDocumentation
 */

import {
  TOGETHER_ASSET_FILE_MAX_BYTES,
  TOGETHER_FILE_WRITE_MAX_BYTES,
  TOGETHER_IPC_CHUNK_MAX_BYTES,
} from '../../shared/together';

/**
 * The default STUN server (ADR 0162 D2 as found, vetoable default 10): Cloudflare's free STUN
 * service, which tells each computer its public address and port and sees nothing of the mod.
 * Cloudflare documents it for its realtime product: read on 2026-12-20, the FAQ of
 * developers.cloudflare.com/realtime/turn/faq/ says "Cloudflare's STUN service at
 * `stun.cloudflare.com` is free and unlimited", and developers.cloudflare.com/realtime/turn/ lists
 * it as STUN over UDP on port 3478. Neither page names an account, a key, STUN-only terms or a rule
 * against an application using it by default; the FAQ's data sentence (client addresses, ports and
 * session times) is written for TURN. The user kept it as the default on 2026-12-20 ("do all the
 * recommended", ADR 0162 question 10). Used only when the user invites or joins with **STUN** on
 * the default; never in a test, a spec or a seam (E11). Should the user say no later, this becomes
 * **None** or another provider they name.
 */
export const TOGETHER_STUN_DEFAULT = 'stun:stun.cloudflare.com:3478';

/** Settings > **Working together**, below the MSM home directory (sorted keys, 2-space). */
export const TOGETHER_SETTINGS_FILE = 'together.json';

/** The relay's password, encrypted with `safeStorage`, below the MSM home directory. */
export const TOGETHER_RELAY_PASSWORD_FILE = 'together-relay.bin';

/** Names the feature in the password store's log lines (which never hold the password). */
export const TOGETHER_LOG_LABEL = 'MSM working together';

/** The folder of the guests' sessions below the MSM home directory: `together/<session id>/`. */
export const TOGETHER_DIR = 'together';

/** A session's working folder, the guest's copy of the mod (`together/<id>/project/`). */
export const TOGETHER_PROJECT_DIR = 'project';

/** Where a session's bytes wait until their SHA-256 is checked (`together/<id>/incoming/`). */
export const TOGETHER_INCOMING_DIR = 'incoming';

/** Which process made a session's folder (`together/<id>/owner.json`), for the start sweep. */
export const TOGETHER_OWNER_FILE = 'owner.json';

/** Where the host's received bytes wait in the open mod: `.msm/undo/together-<n>/`. */
export const TOGETHER_UNDO_PREFIX = '.msm/undo/together-';

/** One file written into a working folder: the protocol's largest message (2 MiB). */
export const TOGETHER_MESSAGE_MAX_BYTES = TOGETHER_FILE_WRITE_MAX_BYTES;

/** One asset file (16 MiB). */
export const TOGETHER_ASSET_MAX_BYTES = TOGETHER_ASSET_FILE_MAX_BYTES;

/** Every byte a guest's working folder takes in while joining and after (256 MiB). */
export const TOGETHER_JOIN_MAX_BYTES = 256 * 1024 * 1024;

/** One chunk across the window's channel (1 MiB; the link's frames are 64 KiB). */
export const TOGETHER_CHUNK_MAX_BYTES = TOGETHER_IPC_CHUNK_MAX_BYTES;

/** The receives one session may have open at once. */
export const TOGETHER_OPEN_RECEIVES_MAX = 32;

/** The sessions one run may have at once (a host and a guest of another mod at most, in practice). */
export const TOGETHER_SESSIONS_MAX = 8;
