/**
 * The NeoForge facts of Minecraft 1.21.11, the older target (ADR 0159 D1, D5; ADR 0158; plugin API
 * 1.55.0, B1417), loaded on first use by `Target.loadNeoForgeFacts` (set in `./index.ts`), so they
 * stay out of every start-up bundle; the target's `neoforge` member is their channel.
 *
 * NeoForge numbers its 1.21.11 builds `21.11.<build>`, not by the game's full version. The newest
 * stable build on maven.neoforged.net (maven-metadata.xml, lastUpdated 2026-12-15; published
 * 2026-10-15), its installer's SHA-256 equal to the .sha256 published beside it; ModDevGradle from
 * its own Maven metadata; FancyModLoader from the build's POM; the launchers from Prism's,
 * MultiMC's and PolyMC's metadata; all read 2026-12-16 (B1417, after the spike B1400's NQ13). No
 * `geckolib`: the runtime carries no GeckoLib bridge on 1.21.11 on either loader (ADR 0158 A7,
 * reserve B1397). `vanillaFluidLooks`: a project liquid that behaves like water or lava takes
 * NeoForge's own water or lava fluid type on this version, whose look is NeoForge's, so it is drawn
 * with Minecraft's water or lava pictures (ADR 0159 F13; the runtime's `FluidRendering` warns in the
 * log); said in the export's words by the fluid kind's `neoforgeNote` (ADR 0163, FX14).
 */

import type { NeoForgeFacts } from '@msm/plugin-api';

/** The facts. */
export const neoforgeFacts: NeoForgeFacts = {
  version: '21.11.48',
  channel: 'stable',
  maven: {
    repository: 'https://maven.neoforged.net/releases',
    group: 'net.neoforged',
    artifact: 'neoforge',
  },
  buildTool: { pluginId: 'net.neoforged.moddev', version: '2.0.150' },
  modsToml: { minecraft: '[1.21.11,1.22)', neoforge: '[21.11.48,)', loaderVersion: '[1,)' },
  installer: {
    url: 'https://maven.neoforged.net/releases/net/neoforged/neoforge/21.11.48/neoforge-21.11.48-installer.jar',
    sha256: '1f14a4bac4aa885a497550fa5a8374451b7014cec27e1bb69ab16742fb689db0',
    bytes: 4236966,
  },
  launchers: {
    checked: '2026-12-16',
    prism: { uid: 'net.neoforged', offersPinned: true },
    multimc: { uid: 'net.neoforged', offersPinned: true },
    polymc: { uid: 'net.neoforged.neoforge', offersPinned: true },
    official: {
      installClientArgument: '--install-client',
      profileFile: 'launcher_profiles.json',
    },
  },
  fml: '10.0.36',
  vanillaFluidLooks: true,
};

/** The facts, as the hook gives them. */
export function loadNeoForgeFacts(): Promise<NeoForgeFacts> {
  return Promise.resolve(neoforgeFacts);
}
