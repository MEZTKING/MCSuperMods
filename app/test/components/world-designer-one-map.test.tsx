// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Element } from '@msm/core';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawsOwnPreview, EditorArea } from '../../src/renderer/src/components/EditorArea';

afterEach(cleanup);

function element(kind: string): Element {
  return {
    id: 'demo:my_world',
    kind,
    formatVersion: 1,
    data: {},
    meta: { createdAt: '2026-01-01T00:00:00.000Z' },
  } as Element;
}

const preview = <p data-testid="the-preview">A map</p>;

describe('the World designer draws one map (ADR 0143 D21, B1061)', () => {
  it('names the World design as the one kind that draws its own live view', () => {
    expect(drawsOwnPreview('msm:world_design')).toBe(true);
    expect(drawsOwnPreview('minecraft:worldgen/noise_settings')).toBe(false);
    expect(drawsOwnPreview(undefined)).toBe(false);
  });

  it('shows no preview pane and no Hide preview beside a World design', () => {
    render(
      <EditorArea
        element={element('msm:world_design')}
        onApply={vi.fn()}
        preview={preview}
        onTogglePreview={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('editor-preview')).toBeNull();
    expect(screen.queryByTestId('the-preview')).toBeNull();
    expect(screen.queryByTestId('editor-toggle-preview')).toBeNull();
  });

  it('keeps the preview pane for other kinds', () => {
    render(
      <EditorArea
        element={element('minecraft:worldgen/noise_settings')}
        onApply={vi.fn()}
        preview={preview}
        onTogglePreview={vi.fn()}
      />,
    );
    expect(screen.getByTestId('editor-preview')).toBeTruthy();
    expect(screen.getByTestId('editor-toggle-preview')).toBeTruthy();
  });

  it("hides the dock's Preview tab for a World design whether or not the centre preview is on", () => {
    const app = readFileSync(join(__dirname, '../../src/renderer/src/App.tsx'), 'utf8');
    expect(app.replace(/\s+/g, ' ')).toContain(
      'hidePreview={ centreView === undefined && (dockPreview !== preview || drawsOwnPreview(selected?.kind)) }',
    );
  });
});
