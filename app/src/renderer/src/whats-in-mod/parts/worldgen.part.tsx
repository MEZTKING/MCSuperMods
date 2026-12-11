/**
 * **World generation** (ADR 0151 D8; B1248): the mod's world generation files by sort, each
 * opening its Studio, and a small live map of its first biome with **Walk in it** (the worldgen
 * Studios' map line: the live world map, ADR 0119, a chunk of its own). A change to how land is
 * made reaches a new world, or a world at its next start (B1247 G1): the part says so.
 *
 * @packageDocumentation
 */

import { findElement, type ResourceLocation } from '@msm/core';
import { MapLine } from '../../studios/worldgen/MapLine';
import { LineList } from '../lines';
import { WORLDGEN_NOTE } from '../model';
import type { WhatsInModPart, WhatsInModPartProps } from '.';

function Worldgen({ model, host }: WhatsInModPartProps) {
  const first = model.biomes[0];
  const biome =
    first === undefined
      ? undefined
      : findElement(host.project, first.id as ResourceLocation, first.kind);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm" data-testid="whats-in-mod-worldgen-note">
        {WORLDGEN_NOTE}
      </p>
      {biome !== undefined && (
        <MapLine
          project={host.project}
          target={host.target}
          element={biome}
          mode="element"
          words={`The map shows where ${model.biomes.length === 1 ? 'its biome goes' : 'its biomes go'}.`}
        />
      )}
      {model.worldgen.map((group) => (
        <section key={group.key} aria-label={group.label} className="flex flex-col gap-1">
          <h4 className="font-medium text-sm">{group.label}</h4>
          <LineList lines={group.lines} host={host} testId={`whats-in-mod-worldgen-${group.key}`} />
        </section>
      ))}
    </div>
  );
}

export const part: WhatsInModPart = {
  id: 'worldgen',
  order: 50,
  title: 'World generation',
  shows: (model) => model.worldgen.length > 0,
  Part: Worldgen,
};
