/**
 * Opening **Change something in Minecraft** (ADR 0150 D1, D3, D12) from places that cannot reach
 * `App.tsx`'s dialog state (a Studio's **Start from Minecraft's …**, the search's results): they
 * call {@link openMinecraftFiles}; `App.tsx` listens with {@link onOpenMinecraftFiles} and loads
 * the dialog itself lazily. Tiny on purpose: it is in the window's first paint.
 *
 * @packageDocumentation
 */

/** Which of the two ways in the dialog puts first (D3). */
export type MinecraftFilesWay = 'change' | 'start';

/** What the dialog opens on. */
export interface MinecraftFilesRequest {
  /** A group id of `minecraft-files/groups.ts` (`pictures`, `crafting`); the first group by default. */
  readonly group?: string;
  /** The way put first; **Change** by default. */
  readonly way?: MinecraftFilesWay;
  /** A search to start with. */
  readonly query?: string;
  /** A file to pick once listed, by its pack path (a text file opens on its line list). */
  readonly select?: string;
}

let listener: ((request: MinecraftFilesRequest) => void) | null = null;

/** Asks the window to open the picker; nothing happens before the window listens. */
export function openMinecraftFiles(request: MinecraftFilesRequest = {}): void {
  listener?.(request);
}

/** The window's listener; returns the function that stops listening. */
export function onOpenMinecraftFiles(open: (request: MinecraftFilesRequest) => void): () => void {
  listener = open;
  return () => {
    if (listener === open) listener = null;
  };
}
