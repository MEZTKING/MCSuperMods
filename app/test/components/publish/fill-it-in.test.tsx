// @vitest-environment happy-dom
/**
 * **Fill it in for me** (ADR 0152 D5, D6; B1266): the draft fills an empty box at once, asks
 * before replacing words the user wrote, says a failure in one line, and sits beside **What
 * changed** and the description when the source can draft.
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FILL_WORDS, FillItIn } from '../../../src/renderer/src/components/publish/steps/FillItIn';
import { PageStep } from '../../../src/renderer/src/components/publish/steps/PageStep';
import { VersionStep } from '../../../src/renderer/src/components/publish/steps/VersionStep';
import type { PublishState } from '../../../src/renderer/src/components/publish/use-publish';
import { defaultTarget } from '../../session-fixture';

afterEach(cleanup);

function Box(props: { start: string; draft: () => Promise<string> }) {
  const [value, setValue] = useState(props.start);
  return (
    <>
      <textarea data-testid="box" value={value} onChange={(e) => setValue(e.target.value)} />
      <FillItIn value={value} draft={props.draft} apply={setValue} testId="fill" />
    </>
  );
}

const box = () => screen.getByTestId('box') as HTMLTextAreaElement;

describe('Fill it in for me', () => {
  it('fills an empty box with the draft at once', async () => {
    render(<Box start="  " draft={async () => '### Added\n\n- Ruby Ore (block)\n'} />);
    await act(async () => fireEvent.click(screen.getByTestId('fill')));
    expect(box().value).toBe('### Added\n\n- Ruby Ore (block)\n');
    expect(screen.queryByTestId('fill-replace')).toBeNull();
  });

  it('asks before replacing words the user wrote, and keeps them on Keep mine', async () => {
    render(<Box start="My own words" draft={async () => 'The draft'} />);
    await act(async () => fireEvent.click(screen.getByTestId('fill')));
    expect(screen.getByText(FILL_WORDS.ask)).toBeTruthy();
    expect(box().value).toBe('My own words');
    fireEvent.click(screen.getByTestId('fill-keep'));
    expect(box().value).toBe('My own words');
    await act(async () => fireEvent.click(screen.getByTestId('fill')));
    fireEvent.click(screen.getByTestId('fill-replace'));
    expect(box().value).toBe('The draft');
  });

  it('says a failure in one line and changes nothing', async () => {
    render(
      <Box
        start=""
        draft={async () => {
          throw new Error('no mod is open.');
        }}
      />,
    );
    await act(async () => fireEvent.click(screen.getByTestId('fill')));
    expect(screen.getByTestId('fill-failed').textContent).toBe(
      FILL_WORDS.failed('no mod is open.'),
    );
    expect(box().value).toBe('');
  });

  it('sits beside What changed and the description, drafting through the source', async () => {
    const update = vi.fn();
    const changelog = vi.fn(async () => 'Changed things');
    const description = vi.fn(async () => 'What it adds');
    const state = {
      draft: {
        where: 'new',
        title: 'Ruby Things',
        slug: 'ruby-things',
        summary: '',
        body: '',
        categories: [],
        licence: null,
        licenceOther: '',
        licenceLink: '',
        links: { source: '', issues: '', wiki: '', discord: '' },
        routes: ['data-pack'],
        number: '1.0.0',
        type: 'release',
        changelog: '',
      },
      record: {},
      modName: 'Ruby Things',
      target: defaultTarget,
      token: null,
      slugCheck: { kind: 'idle' },
      categories: { kind: 'idle' },
      update,
      source: { drafts: { changelog, description } },
    } as unknown as PublishState;
    render(<VersionStep state={state} />);
    await act(async () => fireEvent.click(screen.getByTestId('publish-fill-changelog')));
    expect(changelog).toHaveBeenCalledWith({});
    expect(update).toHaveBeenCalledWith({ changelog: 'Changed things' });
    cleanup();
    render(<PageStep state={state} />);
    await act(async () => fireEvent.click(screen.getByTestId('publish-fill-description')));
    expect(description).toHaveBeenCalledWith(['data-pack']);
    expect(update).toHaveBeenCalledWith({ body: 'What it adds' });
  });
});
