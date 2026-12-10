/**
 * What **Start from a Minecraft texture** asks of the host (ADR 0129 D4): the textures of the
 * user's own Minecraft, whether they can be read, and the way to set up the Minecraft folder
 * (Settings). {@link minecraftTexturesHostOf} reads them from the user's own game when asked
 * (the reader, `minecraft:listFiles` and `minecraft:readFile`, ADR 0150 D2: every picture of the
 * jar and the store's, nothing cached), or from the local asset cache (ADR 0011) on a bridge
 * without the reader. `App` provides it; without a provider (tests, previews) the buttons are
 * not shown.
 *
 * @packageDocumentation
 */

import { createContext, useContext } from 'react';
import type {
  MinecraftFileAnswer,
  MinecraftFilesListing,
  MinecraftStatus,
} from '../../../../shared/platform';
import { MC_STORE_TEXTURES_PREFIX, MC_TEXTURES_PREFIX } from './catalogue';

/** The host side of the Minecraft texture picker. */
export interface MinecraftTexturesHost {
  /** Whether the user's Minecraft textures can be read (the Minecraft folder is set up). */
  ready: boolean;
  /**
   * The jar paths below `assets/minecraft/textures/`, sidecars included, and the asset store's
   * keys below `minecraft/textures/`; `null` when the user's game does not hold the version (the
   * picker then offers the set-up).
   */
  list(): Promise<readonly string[] | null>;
  /** One jar file or store key, or `null` when it is not there. */
  read(jarPath: string): Promise<Uint8Array | null>;
  /** Opens the Minecraft folder set-up (Settings). */
  openSetUp(): void;
}

/** Provided by `App`; `null` outside it. */
export const MinecraftTexturesContext = createContext<MinecraftTexturesHost | null>(null);

/** The Minecraft textures host, or `null` when none is provided. */
export function useMinecraftTextures(): MinecraftTexturesHost | null {
  return useContext(MinecraftTexturesContext);
}

export type { McTexturePick } from './catalogue';

/** The bridge calls {@link minecraftTexturesHostOf} uses (`window.msm.minecraft`). */
export interface MinecraftTexturesPlatform {
  listAssets(mcVersion: string, prefix: string): Promise<string[]>;
  readAsset(mcVersion: string, path: string): Promise<Uint8Array | null>;
  listFiles?(mcVersion: string): Promise<MinecraftFilesListing | null>;
  readFile?(mcVersion: string, path: string): Promise<MinecraftFileAnswer>;
}

/** The picture paths of a reader's listing: the jar's below `textures/`, the store's pictures. */
export function texturePathsOf(listing: MinecraftFilesListing): string[] {
  return [
    ...listing.jar.map((entry) => entry.path).filter((path) => path.startsWith(MC_TEXTURES_PREFIX)),
    ...listing.store
      .map((entry) => entry.key)
      .filter((key) => key.startsWith(MC_STORE_TEXTURES_PREFIX)),
  ];
}

/**
 * The host of the texture picker for `mcVersion` (`null` without a target): the reader of the
 * user's own game when the bridge has it (ready once a launcher holds the version's jar), else the
 * local asset cache (ready once it is extracted).
 */
export function minecraftTexturesHostOf(options: {
  minecraft: MinecraftTexturesPlatform;
  mcVersion: string | null;
  status: MinecraftStatus | null;
  openSetUp(): void;
}): MinecraftTexturesHost | null {
  const { minecraft, mcVersion, status, openSetUp } = options;
  if (mcVersion === null) return null;
  const { listFiles, readFile } = minecraft;
  if (listFiles === undefined || readFile === undefined) {
    return {
      ready: status?.cache != null,
      list: () => minecraft.listAssets(mcVersion, MC_TEXTURES_PREFIX),
      read: (path) => minecraft.readAsset(mcVersion, path),
      openSetUp,
    };
  }
  return {
    ready: status?.chosen != null || status?.jar != null,
    list: async () => {
      const listing = await listFiles.call(minecraft, mcVersion);
      return listing === null ? null : texturePathsOf(listing);
    },
    read: async (path) => {
      const answer = await readFile.call(minecraft, mcVersion, path);
      return answer.ok ? answer.bytes : null;
    },
    openSetUp,
  };
}
