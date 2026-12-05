/**
 * The pictures of batch 3's game types Prison (ADR 0132; plan `docs/PLAN-game-studio.md`
 * section 6c): their catalogue cards and items, drawn by the vanilla-style generator with the
 * recipes' rules (ADR 0092 D8) as `community-games.ts` draws batch 1's. B881 made this file as
 * an empty stub; B888 fills it. Like batch 1's, these are a set of their own, not rows of the
 * recipe table (`ART_TABLE`), so the AI helper's prompt does not change.
 *
 * Every shape will be MSM's own drawing made in code; no Minecraft texture is opened, traced or
 * measured to make them, and no server's art is copied.
 *
 * @packageDocumentation
 */
import type { CommunityGameArtInfo } from './community-games';

/** The ids of the pictures of Prison (none until B888). */
export const COMMUNITY_GAMES_PRISON_ART_IDS: readonly string[] = Object.freeze([]);

/** The pictures of Prison (none until B888). */
export const COMMUNITY_GAMES_PRISON_ART: readonly CommunityGameArtInfo[] = Object.freeze([]);
