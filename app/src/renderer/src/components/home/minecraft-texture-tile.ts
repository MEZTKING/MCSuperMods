/**
 * **Change a Minecraft texture** (ADR 0129 D4): since ADR 0150 D12 a palette command, no longer a
 * Home tile of its own (Home's **Change something in Minecraft**, `change-minecraft-tile.ts`,
 * took its place). The command opens the picker of Minecraft's files on **Pictures**; a picture
 * picked there opens in the painter and is saved at the same path in the `minecraft` namespace,
 * so the game shows the user's version. Pure.
 *
 * @packageDocumentation
 */

/** The palette command that opens the picker on Pictures. */
export const MINECRAFT_TEXTURE_COMMAND = 'changeMinecraftTexture';
