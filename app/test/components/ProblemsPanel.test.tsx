// @vitest-environment happy-dom
import type { Problem } from '@msm/core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProblemsPanel } from '../../src/renderer/src/components/ProblemsPanel';
import { useUiStore } from '../../src/renderer/src/store/ui-store';

// The plain view, as people first see it (the test setup opens every More options).
beforeEach(() => {
  window.msmMoreOptionsOpen = false;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  window.msmMoreOptionsOpen = true;
});

const schemaProblem: Problem = {
  severity: 'error',
  code: 'schema.type',
  elementId: 'demo:block/ruby_block',
  path: '/textures/all',
  message: 'Expected a string.',
};
const diskProblem: Problem = {
  severity: 'error',
  code: 'element.invalid-json',
  file: 'content/demo/model/broken.json',
  message: 'The file is not valid JSON.',
};
const exportProblem: Problem = {
  severity: 'error',
  code: 'export.schema',
  file: 'assets/demo/models/block/ruby_block.json',
  message: 'Lowered file is invalid.',
};

describe('ProblemsPanel', () => {
  it('navigates to the element and field of a schema problem', async () => {
    const onNavigate = vi.fn();
    render(<ProblemsPanel problems={[schemaProblem]} onNavigate={onNavigate} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /Expected a string/ }));
    expect(onNavigate).toHaveBeenCalledWith(schemaProblem);
  });

  it('shows the file of an on-disk problem under Show ids and files, with a Reveal action', async () => {
    const onReveal = vi.fn();
    render(<ProblemsPanel problems={[diskProblem]} onReveal={onReveal} onNavigate={vi.fn()} />);
    expect(screen.queryByText('content/demo/model/broken.json')).toBeNull();
    await userEvent.setup().click(screen.getByTestId('more-options-problems-ids'));
    expect(screen.getByText('content/demo/model/broken.json')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /not valid JSON/ })).toBeNull();
    await userEvent
      .setup()
      .click(
        screen.getByRole('button', { name: 'Reveal content/demo/model/broken.json in folder' }),
      );
    expect(onReveal).toHaveBeenCalledWith('content/demo/model/broken.json');
  });

  it('lists the last export separately, without Reveal for output files', () => {
    render(<ProblemsPanel problems={[]} exportProblems={[exportProblem]} onReveal={vi.fn()} />);
    const section = screen.getByRole('region', { name: 'Last export' });
    // The file is in the row's title until Show ids and files is open (ADR 0143 D16).
    expect(within(section).getByText('Lowered file is invalid.').getAttribute('title')).toBe(
      exportProblem.file,
    );
    expect(within(section).queryByRole('button', { name: /Reveal/ })).toBeNull();
    expect(screen.getByText('Nothing to fix.')).toBeTruthy();
  });

  it('navigateTo selects the element, the Form tab and the pointer', () => {
    useUiStore.getState().setActiveTab('json');
    useUiStore.getState().navigateTo('demo:block/ruby_block', '/textures/all');
    const state = useUiStore.getState();
    expect(state.selectedId).toBe('demo:block/ruby_block');
    expect(state.selectedPointer).toBe('/textures/all');
    expect(state.activeTab).toBe('form');
  });
});

describe('ProblemsPanel in plain words (ADR 0143 D16, D20, D22)', () => {
  const project = {
    name: 'Demo',
    namespaces: [
      {
        name: 'demo',
        elements: [
          {
            id: 'demo:ruby_lamp',
            kind: 'msm:block',
            data: { display_name: 'Ruby lamp' },
          },
        ],
        assets: [],
      },
    ],
  } as never;
  const texture: Problem = {
    severity: 'warning',
    code: 'blocks-items.transparent',
    elementId: 'demo:ruby_lamp',
    path: '/texture',
    message: 'Texture "demo:block/ruby_lamp" has transparent pixels.',
  };
  const tip: Problem = {
    severity: 'info',
    code: 'worldgen.unused',
    elementId: 'demo:ruby_lamp',
    message: 'Placed feature "demo:poppy_patch" is not used by any biome.',
  };

  it("names the thing, says the sentence in words and keeps the id in the row's title", () => {
    render(<ProblemsPanel project={project} problems={[texture]} onNavigate={vi.fn()} />);
    const row = screen.getByTestId('problem-row');
    expect(row.textContent).toBe('warning: Ruby lampTexture "ruby lamp" has transparent pixels.');
    expect(row.textContent).not.toContain('demo:');
    expect(within(row).getByRole('button').getAttribute('title')).toBe(
      'Go to the field (demo:ruby_lamp /texture)',
    );
  });

  it('shows the ids, the place and the exact message under Show ids and files', async () => {
    render(<ProblemsPanel project={project} problems={[texture]} onNavigate={vi.fn()} />);
    await userEvent.setup().click(screen.getByTestId('more-options-problems-ids'));
    const row = screen.getByTestId('problem-row');
    expect(row.textContent).toContain('demo:ruby_lamp');
    expect(row.textContent).toContain('/texture');
    expect(row.textContent).toContain('"demo:block/ruby_lamp"');
    expect(screen.getByTestId('problems-panel').hasAttribute('data-ids-ok')).toBe(true);
  });

  it('lists things to fix first and the tips apart, Explain keeping its index', () => {
    render(<ProblemsPanel project={project} problems={[tip, texture]} onExplain={vi.fn()} />);
    const rows = screen.getAllByTestId('problem-row');
    expect(rows.map((row) => row.getAttribute('data-severity'))).toEqual(['warning', 'info']);
    expect(within(screen.getByRole('region', { name: 'Tips' })).getByText('Tips (1)')).toBeTruthy();
    expect(within(rows[0] as HTMLElement).getByTestId('problem-explain-1')).toBeTruthy();
  });

  it('says in one sentence that nothing is wrong (D22)', () => {
    render(<ProblemsPanel problems={[]} />);
    expect(screen.getByTestId('problems-panel').textContent).toBe(
      'Problems (0)No problems. Your mod is ready to play.',
    );
  });
});

describe('ProblemsPanel Explain (ADR 0041 D8)', () => {
  it('offers Explain on each live problem when onExplain is given', async () => {
    const onExplain = vi.fn();
    render(
      <ProblemsPanel
        problems={[schemaProblem, diskProblem]}
        exportProblems={[exportProblem]}
        onExplain={onExplain}
      />,
    );
    await userEvent.setup().click(screen.getByTestId('problem-explain-1'));
    expect(onExplain).toHaveBeenCalledWith(diskProblem);
    expect(screen.getByTestId('problem-explain-0').textContent).toBe('Explain');
    // Export problems are output files, not project content.
    expect(
      within(screen.getByTestId('export-problems')).queryByRole('button', { name: /^Explain/ }),
    ).toBeNull();
  });

  it('hides Explain without onExplain', () => {
    render(<ProblemsPanel problems={[schemaProblem]} />);
    expect(screen.queryByTestId('problem-explain-0')).toBeNull();
  });
});
