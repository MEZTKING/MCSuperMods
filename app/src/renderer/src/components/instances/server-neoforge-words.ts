/**
 * The words of a NeoForge server in Play with friends (ADR 0159 D6, B1414): the choice, the card,
 * the download said before the first one, and what friends need. Their own file, loaded only
 * with the panel, so the window's first paint does not carry them.
 *
 * @packageDocumentation
 */

/** The NeoForge server's words. */
export const NEOFORGE_SERVER_WORDS = {
  neoforge: 'NeoForge server',
  neoforgeHint: 'Players need your mod and NeoForge.',
  title: 'Make a NeoForge server',
  made: (name: string): string =>
    `A NeoForge server on this computer named ${name}, with your mod and NeoForge.`,
  downloads:
    "MCSuperMods will download NeoForge's installer from maven.neoforged.net and check it. The installer then downloads Minecraft's server from Mojang.",
  make: 'Make the NeoForge server',
  sameMods:
    'Your friends need the same mods as the server: your mod and NeoForge. Play on NeoForge gives you both.',
  noBuild: (mcVersion: string): string => `NeoForge has no build for Minecraft ${mcVersion} yet.`,
  software: 'NeoForge',
} as const;

/** The name a NeoForge server of a mod gets (as main names it). */
export function neoforgeServerName(namespace: string, mcVersion: string): string {
  return `MCSuperMods NeoForge Server ${namespace} (${mcVersion})`;
}
