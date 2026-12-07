/**
 * The `controls.needs-jar` and `vehicles.needs-jar` infos on vanilla pack exports
 * (ADR 0088 D10, ADR 0090 D14; B415): one each, only when the project has the kinds.
 */

import type { Element, Project } from '@msm/core';
import type { ExportReport } from '@msm/exporters';
import { describe, expect, it } from 'vitest';
import { withClientNeedsJar } from '../src/renderer/src/session/client-needs-jar';
import {
  CONTROLS_NEEDS_JAR_CODE,
  VEHICLES_NEEDS_JAR_CODE,
  withControlsNeedJar,
  withVehicleNeedsJar,
} from '../src/renderer/src/session/project-session';

const element = (id: string, kind: string, data: unknown = {}): Element =>
  ({ id, kind, data, meta: {} }) as unknown as Element;
const project = (elements: Element[]): Project =>
  ({ name: 'Ruby', namespaces: [{ name: 'demo', elements, assets: [] }] }) as unknown as Project;
const report: ExportReport = { ok: true, files: [], problems: [] };

describe('needs-jar infos', () => {
  it('adds one controls info for key binds and HUD elements together', () => {
    const out = withControlsNeedJar(
      report,
      project([element('demo:a', 'msm:key_bind'), element('demo:b', 'msm:hud')]),
    );
    expect(out.problems.map((p) => [p.severity, p.code])).toEqual([
      ['info', CONTROLS_NEEDS_JAR_CODE],
    ]);
    expect(out.ok).toBe(true);
  });

  it('adds one vehicles info', () => {
    const out = withVehicleNeedsJar(
      report,
      project([element('demo:a', 'msm:vehicle'), element('demo:b', 'msm:vehicle')]),
    );
    expect(out.problems.map((p) => p.code)).toEqual([VEHICLES_NEEDS_JAR_CODE]);
  });

  it('adds nothing without the kinds', () => {
    const plain = project([element('demo:a', 'msm:item')]);
    expect(withControlsNeedJar(report, plain)).toBe(report);
    expect(withVehicleNeedsJar(report, plain)).toBe(report);
  });

  it('adds the client batch infos: one per screen, showing block and dressed mob (B1016)', () => {
    const out = withClientNeedsJar(
      report,
      project([
        element('demo:crate_screen', 'msm:screen', { format: 1 }),
        element('demo:pedestal', 'msm:block', {
          format: 1,
          type: 'block',
          components: {
            'msm:container': { rows: 1 },
            'msm:display': { items: [{ slot: 0, offset: [0.5, 1, 0.5] }] },
          },
        }),
        element('demo:archer', 'msm:entity', {
          format: 1,
          components: { 'msm:held_items': { main_hand: { id: 'minecraft:bow' } } },
        }),
        element('demo:plain', 'msm:block', { format: 1, type: 'block' }),
      ]),
    );
    expect(out.problems.map((p) => [p.severity, p.code, p.elementId])).toEqual([
      ['info', 'blocks-items.screen-needs-jar', 'demo:crate_screen'],
      ['info', 'blocks-items.display-needs-jar', 'demo:pedestal'],
      ['info', 'entities.client-needs-jar', 'demo:archer'],
    ]);
    expect(out.ok).toBe(true);
    expect(withClientNeedsJar(report, project([element('demo:a', 'msm:item')]))).toBe(report);
  });
});
