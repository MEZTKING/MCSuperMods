/**
 * The NeoForge facts of Minecraft 26.4 (ADR 0159 D1, D5; plugin API 1.55.0, B1403), loaded on
 * first use by `Target.loadNeoForgeFacts` (set in `./index.ts`), so they stay out of every
 * start-up bundle; the target's `neoforge` member is their channel.
 *
 * NeoForge's test build: no stable
 * build names 26.4 yet, so the newest beta is pinned (ADR 0159's amendment, the plan's D-f);
 * move to the first stable build when one comes. Read on maven.neoforged.net (maven-metadata.xml,
 * lastUpdated 2026-12-15; published 2026-12-15), its installer's SHA-256 equal to the .sha256
 * published beside it; ModDevGradle from its own Maven metadata; the launchers from Prism's,
 * MultiMC's and PolyMC's metadata (MultiMC 30 builds behind, PolyMC without 26.4); GeckoLib's
 * NeoForge alpha from the Modrinth API; all read 2026-12-16 (the spike B1400,
 * docs/reference/spikes/b1400/). The ranges and the installer ran on a NeoForge 26.4 server.
 */

import type { NeoForgeFacts } from '@msm/plugin-api';

/** The facts. */
export const neoforgeFacts: NeoForgeFacts = {
  version: '26.4.0.34-beta',
  channel: 'beta',
  maven: {
    repository: 'https://maven.neoforged.net/releases',
    group: 'net.neoforged',
    artifact: 'neoforge',
  },
  buildTool: { pluginId: 'net.neoforged.moddev', version: '2.0.150' },
  modsToml: { minecraft: '[26.4,26.5)', neoforge: '[26.4.0.34-beta,)', loaderVersion: '[1,)' },
  installer: {
    url: 'https://maven.neoforged.net/releases/net/neoforged/neoforge/26.4.0.34-beta/neoforge-26.4.0.34-beta-installer.jar',
    sha256: 'a58bccb39196b36da5faa61a60c4c4a2e5ade52474f902ad0d6559bbf9d30a10',
    bytes: 3759390,
  },
  launchers: {
    checked: '2026-12-16',
    prism: { uid: 'net.neoforged', offersPinned: true },
    multimc: { uid: 'net.neoforged', offersPinned: false, newest: '26.4.0.4-beta' },
    polymc: { uid: 'net.neoforged.neoforge', offersPinned: false },
    official: {
      installClientArgument: '--install-client',
      profileFile: 'launcher_profiles.json',
    },
  },
  geckolib: {
    version: '5.6-alpha-1',
    channel: 'alpha',
    modId: 'geckolib',
    dependency: '[5.6-alpha-1,)',
    file: {
      versionId: 'qi5CoJdt',
      fileName: 'geckolib-neoforge-26.4-5.6-alpha-1.jar',
      url: 'https://cdn.modrinth.com/data/8BmcQJ2H/versions/qi5CoJdt/geckolib-neoforge-26.4-5.6-alpha-1.jar',
      sha1: '2890368a9ed798b58307e0b824ec46ace838757c',
      sha512:
        '6aff07c4f8a19d50d17aa26dcd46b5b37979f74985b2b7a68c40e5026df627701c7b19667dc139adc58f4e3c21d7163cad6a86f35672c3a76143213637675fbe',
      size: 1171357,
    },
  },
  fml: '13.0.0',
};

/** The facts, as the hook gives them. */
export function loadNeoForgeFacts(): Promise<NeoForgeFacts> {
  return Promise.resolve(neoforgeFacts);
}
