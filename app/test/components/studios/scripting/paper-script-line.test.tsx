// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The Script Studio's line **On a Paper server** (B1109, ADR 0144 A8): under More options at the
 * bottom of the Studio, only on a Minecraft that has Paper, "runs." or the Paper export's
 * sentence, following the text in the editor. A stand-in answers for the TypeScript service
 * (`window.msm.scripting`) as the real one does for these scripts; `app/test/paper-script.test.ts`
 * holds the check itself to the real service.
 */
import type { Element, Project, ResourceLocation } from '@msm/core';
import type { ElementKind, Target } from '@msm/plugin-api';
import scriptingPlugin, { MSM_RUNTIME_TYPINGS, SCRIPT_KIND } from '@msm/plugin-scripting';
import { createRegistryIndex } from '@msm/schemas';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ScriptingChecker } from '../../../../src/renderer/src/session/scripting-problems';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import PaperScriptLine, {
  PAPER_SCRIPT_CHECKING,
  PAPER_SCRIPT_LABEL,
} from '../../../../src/renderer/src/studios/scripting/PaperScriptLine';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { PAPER_TYPINGS_REQUEST } from '../../../../src/shared/paper-typings';
import { element } from '../../fixtures';
import { schemaIndex } from '../../forms/schemas';

/**
 * TypeScript's answer for the two scripts below: `Entity.kill` is in `msm-runtime.d.ts` and not
 * in the Paper typings, which the line asks for by name.
 */
const scripting: ScriptingChecker = {
  transpile: async () => ({ js: '' }),
  check: async (source, _name, typings) => {
    const start = source.indexOf('kill');
    if (typings !== PAPER_TYPINGS_REQUEST || start === -1) return [];
    return [
      {
        severity: 'warning',
        code: 'typescript.semantic',
        tsCode: 2339,
        message: "Property 'kill' does not exist on type 'Entity'.",
        line: 1,
        start,
        end: start + 4,
        offset: { start, end: start + 4 },
      },
    ];
  },
};

const paperTarget = builtInTargets.find((bundle) => bundle.target.paper !== undefined)?.target;
const otherTarget = builtInTargets.find((bundle) => bundle.target.paper === undefined)?.target;

const HEAD = 'import { msm } from "msm:runtime";';
const GREET = [HEAD, 'msm.events.on("player.join", (e) => e.player.sendMessage("Hi"));'];
const REAPER = [HEAD, 'msm.events.on("entity.death", (e) => e.entity.kill());'];

const ID: ResourceLocation = 'demo:greet';

const script = (lines: readonly string[]): Element =>
  element(ID, SCRIPT_KIND, { lines: [...lines] });

function projectOf(...elements: Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: [],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements, assets: [] }],
  };
}

const line = () => screen.findByTestId('script-paper-line');
const settled = async (): Promise<HTMLElement> => {
  const node = await line();
  await waitFor(() => expect(node.dataset.runs).toBeDefined(), { timeout: 20_000 });
  return node;
};

afterEach(cleanup);

describe('PaperScriptLine', () => {
  it('says checking, then runs for a script the Paper host can run', async () => {
    render(
      <PaperScriptLine
        project={projectOf(script(GREET))}
        id={ID}
        source={GREET.join('\n')}
        typings={MSM_RUNTIME_TYPINGS}
        checker={scripting}
        delayMs={0}
      />,
    );
    // Before the first answer (the check starts a moment after the render).
    expect(screen.getByTestId('script-paper-line').textContent).toBe(
      `${PAPER_SCRIPT_LABEL} ${PAPER_SCRIPT_CHECKING}`,
    );
    const node = await settled();
    expect(node.textContent).toBe('On a Paper server: runs.');
    expect(node.dataset.runs).toBe('true');
  });

  it('follows the text: the export’s sentence once the script names more', async () => {
    const project = projectOf(script(GREET));
    const props = { project, id: ID, typings: MSM_RUNTIME_TYPINGS, checker: scripting };
    const view = render(<PaperScriptLine {...props} source={GREET.join('\n')} delayMs={0} />);
    await settled();
    view.rerender(<PaperScriptLine {...props} source={REAPER.join('\n')} delayMs={0} />);
    await waitFor(
      () => expect(screen.getByTestId('script-paper-line').dataset.runs).toBe('false'),
      {
        timeout: 20_000,
      },
    );
    expect(screen.getByTestId('script-paper-line').textContent).toBe(
      'On a Paper server: The script demo:greet uses Entity.kill, which needs MSM’s Fabric mod.',
    );
    view.rerender(<PaperScriptLine {...props} source={GREET.join('\n')} delayMs={0} />);
    await waitFor(() => expect(screen.getByTestId('script-paper-line').dataset.runs).toBe('true'), {
      timeout: 20_000,
    });
  });

  it('shows nothing without a TypeScript service, or while it fails', async () => {
    const props = {
      project: projectOf(script(GREET)),
      id: ID,
      source: GREET.join('\n'),
      typings: MSM_RUNTIME_TYPINGS,
      delayMs: 0,
    };
    const none = render(<PaperScriptLine {...props} checker={null} />);
    expect(screen.queryByTestId('script-paper-line')).toBeNull();
    none.unmount();
    const failing: ScriptingChecker = {
      ...scripting,
      check: async () => {
        throw new Error('service down');
      },
    };
    render(<PaperScriptLine {...props} checker={failing} />);
    await waitFor(() => expect(screen.queryByTestId('script-paper-line')).toBeNull());
  });
});

describe('Script Studio: On a Paper server', () => {
  const kind = (scriptingPlugin.contributes.elementKinds ?? []).find(
    (entry) => entry.id === SCRIPT_KIND,
  ) as ElementKind;

  async function renderStudio(target: Target, subject: Element) {
    const registries = createRegistryIndex({ vanilla: {} });
    const schema: SchemaContextState = {
      status: 'ready',
      context: {
        target,
        schemaIndex: await schemaIndex(),
        vanillaRegistries: {},
        registries: () => registries,
      },
    };
    return render(
      <ElementForm
        project={projectOf(subject)}
        element={subject}
        kind={kind}
        problems={[]}
        schema={schema}
        onChange={() => {}}
        focusPointer={null}
        onFocused={() => {}}
      />,
    );
  }

  beforeEach(() => {
    window.msmNoMonaco = true;
    (window as { msm?: unknown }).msm = { scripting };
  });
  afterEach(() => {
    delete window.msmNoMonaco;
    delete (window as { msm?: unknown }).msm;
  });

  it('has the line under More options on a Minecraft with Paper, following the editor', async () => {
    if (paperTarget === undefined) throw new Error('no target with Paper');
    await renderStudio(paperTarget, script(GREET));
    const node = await settled();
    expect(node.textContent).toBe('On a Paper server: runs.');
    expect(node.closest('[data-testid="script-studio"]')).not.toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Script source' }), {
      target: { value: REAPER.join('\n') },
    });
    await waitFor(
      () => expect(screen.getByTestId('script-paper-line').dataset.runs).toBe('false'),
      {
        timeout: 20_000,
      },
    );
    expect(screen.getByTestId('script-paper-line').textContent).toContain(
      'The script demo:greet uses Entity.kill, which needs MSM’s Fabric mod.',
    );
  });

  it('keeps the line out of the plain view: it is under More options', async () => {
    if (paperTarget === undefined) throw new Error('no target with Paper');
    window.msmMoreOptionsOpen = false;
    try {
      await renderStudio(paperTarget, script(GREET));
      expect(screen.getByTestId('script-studio')).toBeTruthy();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(screen.queryByTestId('script-paper-line')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /More options/ }));
      expect((await settled()).textContent).toBe('On a Paper server: runs.');
    } finally {
      window.msmMoreOptionsOpen = true;
    }
  });

  it('has no line on a Minecraft without Paper', async () => {
    if (otherTarget === undefined) return;
    await renderStudio(otherTarget, script(GREET));
    expect(screen.getByTestId('script-studio')).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 50));
    // More options holds the script's id (B1199), but no Paper line.
    expect(screen.queryByTestId('script-paper-line')).toBeNull();
    expect(screen.getByTestId('script-id').textContent).toBe('demo:greet');
  });
});
