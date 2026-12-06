/**
 * The World designer's entry points (ADR 0139 D8): New world design from a preset, the tile and
 * the Creator's way in. A stub until B927 fills it; nothing calls it yet (B926).
 */

/** What an entry point asks for. */
export interface NewDesignRequest {
  /** The preset the design starts from (`presets.ts` `PRESETS`). */
  readonly presetId: string;
}

/** Makes a new world design and opens it; `false` while the entry points are not built (B927). */
export async function openNewDesign(_request: NewDesignRequest): Promise<boolean> {
  return false;
}
