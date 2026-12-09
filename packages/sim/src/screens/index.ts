/**
 * Screens that work (ADR 0147 D3). B1160's scaffold: the source opens and closes the screen of a
 * container or machine through {@link ScreenInventories}, routes the `screen` action's clicks to
 * {@link ScreenInventories.act} and ticks it once a tick. B1165 fills it (items moving, furnaces
 * and machines running their recipes, crafting); until then screens stay the mock-ups they are
 * today and a click is said once.
 */
import type { BlockPos, ScreenClick, SimLog } from '../types.js';

/** The screen a block opened. */
export interface ScreenBlock {
  readonly pos: BlockPos;
  readonly block: string;
}

/** What the screens work on. */
export interface ScreenHost {
  readonly log: SimLog;
  /** The current tick. */
  now(): number;
}

/** The working screens of the area. */
export class ScreenInventories {
  private readonly host: ScreenHost;
  private openNow: ScreenBlock | null = null;

  constructor(host: ScreenHost) {
    this.host = host;
  }

  /** The block whose screen is open, or `null`. */
  get open(): ScreenBlock | null {
    return this.openNow;
  }

  /** A screen opened on a block. */
  opened(screen: ScreenBlock): void {
    this.openNow = screen;
  }

  /** The open screen closed. */
  closed(): void {
    this.openNow = null;
  }

  /** A click in the open screen; true when something moved (never in the stub). */
  act(_click: ScreenClick): boolean {
    if (this.openNow === null) return false;
    this.host.log.onlyInMinecraft(
      "moving items in a block's screen (in the preview its screen is a mock-up)",
    );
    return false;
  }

  /** One tick: furnaces and machines would cook here. */
  tick(): void {}

  /** Forgets everything ("Clear the area", a new ground). */
  clear(): void {
    this.openNow = null;
  }
}
