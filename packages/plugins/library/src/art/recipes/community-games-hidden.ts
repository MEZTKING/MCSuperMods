/**
 * The pictures of batch 2's game types Hide and seek and Build battle (ADR 0132; plan `docs/PLAN-game-studio.md`
 * section 6b): their catalogue cards and items, drawn by the vanilla-style generator with the
 * recipes' rules (ADR 0092 D8) as `community-games.ts` draws batch 1's. B741 made this file as
 * an empty stub; B748 fills it. Like batch 1's, these are a set of their own, not rows of the
 * recipe table (`ART_TABLE`), so the AI helper's prompt does not change.
 *
 * Every shape will be MSM's own drawing made in code; no Minecraft texture is opened, traced or
 * measured to make them, and no server's art is copied.
 *
 * @packageDocumentation
 */
import type { CommunityGameArtInfo } from './community-games';

/** The ids of the pictures of Hide and seek and Build battle (none until B748). */
export const COMMUNITY_GAMES_HIDDEN_ART_IDS: readonly string[] = Object.freeze([]);

/** The pictures of Hide and seek and Build battle (none until B748). */
export const COMMUNITY_GAMES_HIDDEN_ART: readonly CommunityGameArtInfo[] = Object.freeze([]);
