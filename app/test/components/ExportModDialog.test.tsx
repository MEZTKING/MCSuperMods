// @vitest-environment happy-dom
import type { ElementKind, ExporterOption, Project, Target } from '@msm/plugin-api';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  defaultOptionValues,
  ExporterOptionFields,
  ExportModDialog,
  FABRIC_JAR_DIALOG_INTRO,
  FABRIC_JAR_GECKOLIB_NOTE,
  LOADER_ROW_WORDS,
  loaderRows,
  MOD_DIALOG_INTRO,
  NEOFORGE_ROW_TEST_BUILD,
} from '../../src/renderer/src/components/ExportModDialog';

afterEach(cleanup);

const options: ExporterOption[] = [
  {
    id: 'separateRuntime',
    label: 'Separate runtime and GeckoLib (for modpacks)',
    description: 'Leave msm_runtime and GeckoLib out of the jar.',
    type: 'boolean',
    default: false,
  },
  { id: 'compact', label: 'Compact output', type: 'boolean', default: true },
];

describe('ExporterOptionFields', () => {
  it('renders each boolean option as a labelled checkbox with its description', () => {
    render(
      <ExporterOptionFields options={options} values={{ compact: true }} onChange={vi.fn()} />,
    );
    const separate = screen.getByLabelText(
      'Separate runtime and GeckoLib (for modpacks)',
    ) as HTMLInputElement;
    expect(separate.type).toBe('checkbox');
    expect(separate.checked).toBe(false);
    expect(screen.getByText('Leave msm_runtime and GeckoLib out of the jar.').id).toBe(
      separate.getAttribute('aria-describedby'),
    );
    const compact = screen.getByLabelText('Compact output') as HTMLInputElement;
    expect(compact.checked).toBe(true);
    expect(compact.hasAttribute('aria-describedby')).toBe(false);
  });

  it('reports changes by option id', async () => {
    const onChange = vi.fn();
    render(<ExporterOptionFields options={options} values={{}} onChange={onChange} />);
    await userEvent.setup().click(screen.getByTestId('exporter-option-separateRuntime'));
    expect(onChange).toHaveBeenCalledWith('separateRuntime', true);
  });
});

describe('ExportModDialog', () => {
  it('starts from the defaults', () => {
    expect(defaultOptionValues(options)).toEqual({ separateRuntime: false, compact: true });
  });

  it('exports with every option value, including changed ones', async () => {
    const onExport = vi.fn();
    render(<ExportModDialog options={options} onExport={onExport} onClose={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Separate runtime and GeckoLib (for modpacks)'));
    await user.click(screen.getByTestId('fabric-jar-dialog-submit'));
    expect(onExport).toHaveBeenCalledWith({ separateRuntime: true, compact: true });
  });

  it('exports the defaults untouched and closes on Cancel', async () => {
    const onExport = vi.fn();
    const onClose = vi.fn();
    render(<ExportModDialog options={options} onExport={onExport} onClose={onClose} />);
    const user = userEvent.setup();
    await user.click(screen.getByTestId('fabric-jar-dialog-submit'));
    expect(onExport).toHaveBeenCalledWith({ separateRuntime: false, compact: true });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('explains the one-off GeckoLib download only when the project has entities', () => {
    const { rerender } = render(
      <ExportModDialog options={options} onExport={vi.fn()} onClose={vi.fn()} />,
    );
    expect(screen.queryByTestId('fabric-jar-geckolib-note')).toBeNull();
    rerender(
      <ExportModDialog options={options} hasEntities onExport={vi.fn()} onClose={vi.fn()} />,
    );
    expect(screen.getByTestId('fabric-jar-geckolib-note').textContent).toBe(
      FABRIC_JAR_GECKOLIB_NOTE,
    );
  });
});

/** A made-up mod with the given loaders setting (absent: none). */
const modWith = (loaders?: string[]): Project =>
  ({
    name: 'Ruby',
    settings: loaders === undefined ? {} : { 'msm.loaders': loaders },
    namespaces: [
      {
        name: 'ruby',
        elements: [{ id: 'ruby:glow', kind: 'test:glow', data: {}, meta: {} }],
        assets: [],
      },
    ],
  }) as unknown as Project;

const withNeoForge = { mcVersion: '99.0', neoforge: 'stable' } as const;
const withTestBuild = { mcVersion: '99.0', neoforge: 'beta' } as const;
const withoutNeoForge = { mcVersion: '99.0' } as const;

describe('ExportModDialog: one row a mod loader (ADR 0159 D6, B1412)', () => {
  it('reads the rows from the mod’s loaders, Fabric alone when it names none', () => {
    expect(loaderRows(modWith(), withNeoForge).map((row) => row.loader)).toEqual(['fabric']);
    expect(loaderRows(null, withNeoForge).map((row) => row.loader)).toEqual(['fabric']);
    expect(loaderRows(modWith(['neoforge', 'fabric']), withNeoForge)).toEqual([
      { loader: 'neoforge', reason: null, testBuild: false },
      { loader: 'fabric', reason: null, testBuild: false },
    ]);
    expect(loaderRows(modWith(['fabric', 'neoforge']), withoutNeoForge)[1]).toEqual({
      loader: 'neoforge',
      reason: 'NeoForge has no build for Minecraft 99.0 yet',
      testBuild: false,
    });
    expect(loaderRows(modWith(['neoforge']), withTestBuild)[0]?.testBuild).toBe(true);
  });

  it('shows a Fabric-only mod one row with no tick and exports as before', async () => {
    const onExport = vi.fn();
    const onExportMod = vi.fn();
    render(
      <ExportModDialog
        options={options}
        project={modWith()}
        target={withNeoForge}
        onExport={onExport}
        onExportMod={onExportMod}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getAllByTestId(/^mod-loader-row-/).map((row) => row.dataset.testid)).toEqual([
      'mod-loader-row-fabric',
    ]);
    expect(screen.queryByTestId('mod-loader-tick-fabric')).toBeNull();
    expect(screen.getByTestId('mod-loader-row-fabric').textContent).toContain(
      LOADER_ROW_WORDS.fabric.line,
    );
    expect(screen.getByTestId('fabric-jar-dialog-intro').textContent).toBe(FABRIC_JAR_DIALOG_INTRO);
    await userEvent.setup().click(screen.getByTestId('fabric-jar-dialog-submit'));
    expect(onExport).toHaveBeenCalledWith({ separateRuntime: false, compact: true });
    expect(onExportMod).not.toHaveBeenCalled();
  });

  it('ticks both rows of a mod made for both and exports both, or Fabric alone once unticked', async () => {
    const onExport = vi.fn();
    const onExportMod = vi.fn();
    render(
      <ExportModDialog
        options={options}
        project={modWith(['fabric', 'neoforge'])}
        target={withTestBuild}
        onExport={onExport}
        onExportMod={onExportMod}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId('fabric-jar-dialog-intro').textContent).toBe(MOD_DIALOG_INTRO);
    expect((screen.getByLabelText('Fabric') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('NeoForge') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByTestId('mod-loader-test-build').textContent).toBe(NEOFORGE_ROW_TEST_BUILD);
    const user = userEvent.setup();
    await user.click(screen.getByTestId('fabric-jar-dialog-submit'));
    expect(onExportMod).toHaveBeenCalledWith({ separateRuntime: false, compact: true }, [
      'fabric',
      'neoforge',
    ]);
    await user.click(screen.getByLabelText('NeoForge'));
    await user.click(screen.getByTestId('fabric-jar-dialog-submit'));
    expect(onExport).toHaveBeenCalledWith({ separateRuntime: false, compact: true });
  });

  it('greys NeoForge with its reason on a version without it and offers nothing when none is ticked', async () => {
    const onExport = vi.fn();
    const onExportMod = vi.fn();
    render(
      <ExportModDialog
        options={options}
        project={modWith(['neoforge'])}
        target={withoutNeoForge}
        onExport={onExport}
        onExportMod={onExportMod}
        onClose={vi.fn()}
      />,
    );
    const tick = screen.getByLabelText('NeoForge') as HTMLInputElement;
    expect(tick.disabled).toBe(true);
    expect(tick.checked).toBe(false);
    expect(screen.getByTestId('mod-loader-row-neoforge').textContent).toContain(
      'NeoForge has no build for Minecraft 99.0 yet',
    );
    expect((screen.getByTestId('fabric-jar-dialog-submit') as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('says what the NeoForge jar leaves out, in the kind’s own sentence', async () => {
    const kind = {
      id: 'test:glow',
      neoforgeLeftOut: 'Its glow needs a part NeoForge does not have.',
      lower: async () => [],
    } as unknown as ElementKind;
    render(
      <ExportModDialog
        options={options}
        project={modWith(['fabric', 'neoforge'])}
        target={withNeoForge}
        leftOut={{
          kinds: { get: (id) => (id === 'test:glow' ? kind : undefined) },
          target: withNeoForge as unknown as Target,
        }}
        onExport={vi.fn()}
        onExportMod={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect((await screen.findByTestId('mod-loader-left-out')).textContent).toBe(
      'Left out: Its glow needs a part NeoForge does not have.',
    );
    expect(screen.queryByTestId('mod-loader-note')).toBeNull();
  });

  it('gives the kind’s NeoForge note as a note, not as left out (FX14)', async () => {
    const kind = {
      id: 'test:glow',
      neoforgeNote: (
        _element: unknown,
        _facts: unknown,
        neoforge: { vanillaFluidLooks?: boolean },
      ) =>
        neoforge.vanillaFluidLooks === true ? 'It looks like Minecraft’s water here.' : undefined,
      lower: async () => [],
    } as unknown as ElementKind;
    const target = {
      ...withNeoForge,
      loadNeoForgeFacts: async () => ({ vanillaFluidLooks: true }),
    } as unknown as Target;
    render(
      <ExportModDialog
        options={options}
        project={modWith(['fabric', 'neoforge'])}
        target={withNeoForge}
        leftOut={{ kinds: { get: (id) => (id === 'test:glow' ? kind : undefined) }, target }}
        onExport={vi.fn()}
        onExportMod={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect((await screen.findByTestId('mod-loader-note')).textContent).toBe(
      'Note: It looks like Minecraft’s water here.',
    );
    expect(screen.queryByTestId('mod-loader-left-out')).toBeNull();
  });
});
