// @vitest-environment happy-dom
/**
 * B903 item 4: **Make this** asks a starter's yes-or-no questions under the name (Prison's **Use
 * MSM's mod for real /sell and /rankup commands and money on the screen**), off by default, with
 * the pill following the answer, so the mod's form can be made from the catalogue.
 */
import type { Project } from '@msm/core';
import type { ProjectStarter, TargetFacts } from '@msm/plugin-api';
import { libraryStarters } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ChangeItem } from '../../../src/renderer/src/changeset/changeset';
import { starterValues } from '../../../src/renderer/src/gamehub/add-game';
import {
  MARK_LABELS,
  markWithAnswers,
  yesNoQuestions,
} from '../../../src/renderer/src/gamehub/catalogue-model';
import GameHub from '../../../src/renderer/src/gamehub/GameHub';
import GameNameDialog from '../../../src/renderer/src/gamehub/GameNameDialog';
import { useHubStore } from '../../../src/renderer/src/gamehub/hub-store';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../src/renderer/src/studios/blocks-items/host';
import { expectPlain } from '../plain-sweep';
import { applyItems, firstGame } from './add-game-support';

const target = builtInTargets[0]?.target as unknown as TargetFacts;

const starterOf = (id: string): ProjectStarter => {
  const found = libraryStarters.find((one) => one.id === id);
  if (found === undefined) throw new Error(`no starter ${id}`);
  return found;
};
const PRISON = starterOf('prison');
const SPLEEF = starterOf('spleef');

afterEach(() => {
  cleanup();
  useHubStore.setState({ open: false, projectKey: null, catalogue: false, chosen: {}, game: null });
});

describe('the questions and the pill (model)', () => {
  it("Prison asks one yes-or-no question; Spleef none; ticking MSM's mod changes the pill", () => {
    expect(yesNoQuestions(PRISON).map((one) => one.id)).toEqual(['use_mod']);
    expect(yesNoQuestions(SPLEEF)).toEqual([]);
    expect(yesNoQuestions(undefined)).toEqual([]);
    expect(markWithAnswers('without-mods', {})).toBe('without-mods');
    expect(markWithAnswers('without-mods', { use_mod: false })).toBe('without-mods');
    expect(markWithAnswers('without-mods', { use_mod: true })).toBe('needs-mod');
  });

  it('builds the starter with the name, the answers and every other default', () => {
    expect(starterValues(PRISON, 'Stone Yard', { use_mod: true })).toEqual({
      game_name: 'Stone Yard',
      use_mod: true,
    });
    expect(starterValues(PRISON, 'Stone Yard')).toEqual({
      game_name: 'Stone Yard',
      use_mod: false,
    });
    // An answer to a question the starter does not ask is left out.
    expect(starterValues(SPLEEF, 'Dig', { use_mod: true })).not.toHaveProperty('use_mod');
  });
});

describe('the name dialog', () => {
  it('asks the question under the name, off by default, and hands the answer over', () => {
    const onSubmit = vi.fn();
    render(
      <GameNameDialog
        typeTitle="Prison"
        parameter={PRISON.parameters?.find((one) => one.id === 'game_name')}
        starter={PRISON}
        onCancel={() => {}}
        onSubmit={onSubmit}
      />,
    );
    const dialog = screen.getByTestId('game-name-dialog');
    const box = within(dialog).getByTestId('game-name-question-use_mod') as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(dialog.textContent).toContain(
      'Use MSM’s mod for real /sell and /rankup commands and money on the screen',
    );
    expect(within(dialog).getByTestId('game-name-mark').textContent).toBe(
      MARK_LABELS['without-mods'],
    );
    expectPlain(dialog);
    fireEvent.click(box);
    expect(within(dialog).getByTestId('game-name-mark').textContent).toBe(MARK_LABELS['needs-mod']);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make it' }));
    expect(onSubmit).toHaveBeenCalledWith('Prison', { use_mod: true });
  });

  it('asks only the name for a type with no yes-or-no question', () => {
    const onSubmit = vi.fn();
    render(
      <GameNameDialog
        typeTitle="Spleef"
        parameter={SPLEEF.parameters?.find((one) => one.id === 'game_name')}
        starter={SPLEEF}
        onCancel={() => {}}
        onSubmit={onSubmit}
      />,
    );
    const dialog = screen.getByTestId('game-name-dialog');
    expect(within(dialog).queryAllByRole('checkbox')).toHaveLength(0);
    expect(within(dialog).getByTestId('game-name-mark').textContent).toBe(
      MARK_LABELS['without-mods'],
    );
    expectPlain(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make it' }));
    expect(onSubmit).toHaveBeenCalledWith('Spleef', {});
  });
});

describe("Make this in a mod with a game: Prison with MSM's mod", () => {
  let ONE: Project;
  beforeAll(async () => {
    ONE = await firstGame('spleef', target as never);
  }, 60_000);

  function Live(props: { onApply: (items: readonly ChangeItem[]) => void }) {
    const [project, setProject] = useState(ONE);
    const host: BlocksItemsStudioHost = {
      thumbnail: async () => new Uint8Array(),
      revision: 0,
      paintTexture: () => {},
      addElement: () => {},
      applyChanges: async (items: readonly ChangeItem[]) => {
        props.onApply(items);
        setProject((now) => applyItems(now, items));
      },
    } as unknown as BlocksItemsStudioHost;
    return (
      <BlocksItemsStudioHostContext.Provider value={host}>
        <GameHub
          project={project}
          root="/mods/test"
          studio={<p>Studio</p>}
          onMakeNew={() => {}}
          actions={{ onMakeGameType: () => {} }}
          library={{ starters: libraryStarters, examples: [], target }}
        />
      </BlocksItemsStudioHostContext.Provider>
    );
  }

  const kindsMade = async (useMod: boolean): Promise<string[]> => {
    const onApply = vi.fn();
    render(<Live onApply={onApply} />);
    fireEvent.click(screen.getByTestId('game-hub-catalogue-toggle'));
    fireEvent.click(screen.getByTestId('catalogue-make-prison'));
    const dialog = await screen.findByTestId('game-name-dialog');
    const box = within(dialog).getByTestId('game-name-question-use_mod') as HTMLInputElement;
    expect(box.checked).toBe(false);
    if (useMod) fireEvent.click(box);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make it' }));
    await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
    const items = onApply.mock.calls[0]?.[0] as readonly ChangeItem[];
    cleanup();
    return items.flatMap((item) => (item.op === 'create' ? [item.kind as string] : []));
  };

  it("ticked, the mod's form is made (/sell and /rankup, money on the screen); off, it is not", async () => {
    const withMod = await kindsMade(true);
    expect(withMod).toContain('msm:command');
    expect(withMod).toContain('msm:hud');
    const without = await kindsMade(false);
    expect(without).not.toContain('msm:command');
    expect(without).not.toContain('msm:hud');
  }, 60_000);
});
