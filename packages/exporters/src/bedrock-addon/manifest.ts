/**
 * The two packs' manifests (ADR 0155 D9 as amended by A7): format, modules and the minimum
 * engine version from the facts, the record's UUIDs and version, the behaviour pack depending on
 * the resource pack only (never both ways), `metadata.generated_with` and `product_type`, the
 * pack's name and description through the language files' keys.
 *
 * Owner: B1303.
 */

import type { BedrockAddonFacts, BedrockPack, Json } from '@msm/plugin-api';
import type { BedrockAddonRecord } from './index';

/** The pack's header and module UUIDs in the record. */
function uuidsOf(
  record: BedrockAddonRecord,
  pack: BedrockPack,
): { header: string; module: string } {
  return pack === 'behaviour'
    ? { header: record.uuids.behaviour, module: record.uuids.behaviourData }
    : { header: record.uuids.resources, module: record.uuids.resourcesModule };
}

/** A version as `generated_with` takes it: a semver string, or `0.0.0` for anything else. */
function semver(version: string): string {
  return /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/.test(version) ? version : '0.0.0';
}

/** What a manifest names besides the facts and the record. */
export interface ManifestInput {
  facts: BedrockAddonFacts;
  record: BedrockAddonRecord;
  /** MSM's own version. */
  msmVersion: string;
  /** The pack settings' credit, when the project has one. */
  authors?: readonly string[];
}

/**
 * One pack's `manifest.json`. The dependent pack (the facts' `manifest.dependent`, the
 * behaviour pack) depends on the other by UUID and version; the other depends on nothing.
 *
 * @experimental
 */
export function packManifest(pack: BedrockPack, input: ManifestInput): Json {
  const { facts, record } = input;
  const version = [...record.version];
  const own = uuidsOf(record, pack);
  const manifest: { [key: string]: Json } = {
    format_version: facts.manifest.formatVersion,
    header: {
      description: facts.languages.keys.packDescription,
      min_engine_version: [...facts.minEngineVersion],
      name: facts.languages.keys.packName,
      uuid: own.header,
      version,
    },
    modules: [{ type: facts.manifest.modules[pack], uuid: own.module, version }],
  };
  if (pack === facts.manifest.dependent) {
    const other: BedrockPack = pack === 'behaviour' ? 'resources' : 'behaviour';
    manifest.dependencies = [{ uuid: uuidsOf(record, other).header, version }];
  }
  const metadata: { [key: string]: Json } = {
    generated_with: { [facts.manifest.generatedWith]: [semver(input.msmVersion)] },
    product_type: facts.manifest.productType,
  };
  if (input.authors !== undefined && input.authors.length > 0)
    metadata.authors = [...input.authors];
  manifest.metadata = metadata;
  return manifest;
}
