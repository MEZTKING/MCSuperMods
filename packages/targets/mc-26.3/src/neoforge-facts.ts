/**
 * The NeoForge facts of Minecraft 26.3 (ADR 0159 D1, D5; plugin API 1.55.0, B1403), loaded on
 * first use by `Target.loadNeoForgeFacts` (set in `./index.ts`), so they stay out of every
 * start-up bundle; the target's `neoforge` member is their channel.
 *
 * The newest stable build on
 * maven.neoforged.net (maven-metadata.xml, lastUpdated 2026-12-15; published 2026-12-02), its
 * installer's SHA-256 equal to the .sha256 published beside it; ModDevGradle from its own Maven
 * metadata; the launchers from Prism's, MultiMC's and PolyMC's metadata; GeckoLib's NeoForge
 * build from the Modrinth API; all read 2026-12-16 (the spike B1400, docs/reference/spikes/b1400/).
 * The ranges ran on a NeoForge 26.4 server in the spike's form (26.3's by the same rule).
 */

import type { NeoForgeFacts } from '@msm/plugin-api';

/** The facts. */
export const neoforgeFacts: NeoForgeFacts = {
  version: '26.3.0.119',
  channel: 'stable',
  maven: {
    repository: 'https://maven.neoforged.net/releases',
    group: 'net.neoforged',
    artifact: 'neoforge',
  },
  buildTool: { pluginId: 'net.neoforged.moddev', version: '2.0.150' },
  modsToml: { minecraft: '[26.3,26.4)', neoforge: '[26.3.0.119,)', loaderVersion: '[1,)' },
  installer: {
    url: 'https://maven.neoforged.net/releases/net/neoforged/neoforge/26.3.0.119/neoforge-26.3.0.119-installer.jar',
    sha256: '59c2e0cc29382afba2935f8314e42d5f4ce8b22b361a7ed27a15cedcd21a7309',
    bytes: 3693624,
  },
  launchers: {
    checked: '2026-12-16',
    prism: { uid: 'net.neoforged', offersPinned: true },
    multimc: { uid: 'net.neoforged', offersPinned: true },
    polymc: { uid: 'net.neoforged.neoforge', offersPinned: false, newest: '26.3.0.117' },
    official: {
      installClientArgument: '--install-client',
      profileFile: 'launcher_profiles.json',
    },
  },
  geckolib: {
    version: '5.5.7',
    channel: 'release',
    modId: 'geckolib',
    dependency: '[5.5.7,)',
    file: {
      versionId: '2s1O42FX',
      fileName: 'geckolib-neoforge-26.3-5.5.7.jar',
      url: 'https://cdn.modrinth.com/data/8BmcQJ2H/versions/2s1O42FX/geckolib-neoforge-26.3-5.5.7.jar',
      sha1: '24d1aa6c02afa779558165d0529b1f21a03e1cf7',
      sha512:
        '24a607529f57841a12d90d653a7823acf9a13284cb4631c9ee4c017bcba062e81cb8a7db8933112d9349dd05765333d54c90c9dde8feae3d2590f417201a3220',
      size: 1159026,
    },
  },
  fml: '12.0.17',
};

/** The facts, as the hook gives them. */
export function loadNeoForgeFacts(): Promise<NeoForgeFacts> {
  return Promise.resolve(neoforgeFacts);
}
