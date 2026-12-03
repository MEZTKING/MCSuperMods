// @vitest-environment happy-dom
/**
 * B851 (ADR 0137 D3): one component test per node of the view kit, each drawn alone with a test
 * kit: what it shows, its role and name, and the event it sends. Every text from a tree is shown
 * as text; nothing of a node's props reaches the DOM but checked values.
 */

import { VIEW_NODE_TYPES } from '@msm/plugin-api';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NODE_COMPONENTS } from '../../../src/renderer/src/plugins/views/nodes/Node';
import { ROW_HEIGHT, VISIBLE_ROWS } from '../../../src/renderer/src/plugins/views/nodes/rows';
import { renderNode, TINY_PNG, testKit } from './harness';

afterEach(cleanup);

const text = (value: string) => ({ type: 'Text', text: value });

describe('the view kit', () => {
  it('has a component for each of the 23 nodes of kit version 1', () => {
    expect(VIEW_NODE_TYPES).toHaveLength(23);
    expect(Object.keys(NODE_COMPONENTS).sort()).toEqual([...VIEW_NODE_TYPES].sort());
  });

  it('shows an unknown node as text, and a field without an id too', () => {
    renderNode({
      type: 'Column',
      children: [
        { type: 'Script', src: 'x.js' },
        { type: 'Button', label: 'No id' },
      ],
    });
    expect(screen.getAllByTestId('view-unknown').map((node) => node.textContent)).toEqual([
      'A part MCSuperMods cannot show: Script',
      'A part MCSuperMods cannot show: Button',
    ]);
    expect(document.querySelector('script')).toBeNull();
  });
});

describe('Column and Row', () => {
  it('Column draws its children one under another, in order, with its gap', () => {
    const { container } = renderNode({
      type: 'Column',
      gap: 'large',
      children: [text('One'), text('Two')],
    });
    const column = container.firstElementChild as HTMLElement;
    expect(column.className).toContain('flex-col');
    expect(column.className).toContain('gap-4');
    expect([...column.children].map((child) => child.textContent)).toEqual(['One', 'Two']);
  });

  it('Row draws its children side by side, spread when asked', () => {
    const { container } = renderNode({
      type: 'Row',
      align: 'spread',
      children: [text('A'), text('B')],
    });
    const row = container.firstElementChild as HTMLElement;
    expect(row.className).toContain('flex-wrap');
    expect(row.className).toContain('justify-between');
    expect(row.textContent).toBe('AB');
  });
});

describe('Section, Heading, Text and Notice', () => {
  it('Section is a titled region with its help as the one-line why', () => {
    renderNode({
      type: 'Section',
      id: 'look',
      title: 'How it looks',
      help: 'What players see.',
      children: [text('Inside')],
    });
    const region = screen.getByRole('region', { name: 'How it looks' });
    expect(within(region).getByRole('heading', { name: 'How it looks' })).toBeTruthy();
    expect(within(region).getByText('What players see.')).toBeTruthy();
    expect(within(region).getByText('Inside')).toBeTruthy();
  });

  it('Heading draws levels 1 to 3 under the host’s own heading', () => {
    renderNode({
      type: 'Column',
      children: [
        { type: 'Heading', text: 'Big', level: 1 },
        { type: 'Heading', text: 'Usual' },
        { type: 'Heading', text: 'Small', level: 3 },
      ],
    });
    expect(screen.getByRole('heading', { name: 'Big' }).tagName).toBe('H3');
    expect(screen.getByRole('heading', { name: 'Usual' }).tagName).toBe('H4');
    expect(screen.getByRole('heading', { name: 'Small' }).tagName).toBe('H5');
  });

  it('Text keeps line breaks, takes a tone by name and shows script-like words as words', () => {
    renderNode({
      type: 'Column',
      children: [
        { type: 'Text', id: 'a', text: '<script>globalThis.ran = 1</script>', tone: 'error' },
        { type: 'Text', id: 'b', text: 'sample:ruby', code: true },
        { type: 'Text', id: 'c', text: 'x', tone: 'bg-[#f00] hidden' },
      ],
    });
    const first = screen.getByTestId('view-a');
    expect(first.textContent).toBe('<script>globalThis.ran = 1</script>');
    expect(first.className).toContain('text-error');
    expect(first.className).toContain('whitespace-pre-wrap');
    expect(screen.getByTestId('view-b').querySelector('code')?.textContent).toBe('sample:ruby');
    expect(screen.getByTestId('view-c').className).not.toContain('#f00');
    expect(document.querySelector('script')).toBeNull();
    expect((globalThis as { ran?: unknown }).ran).toBeUndefined();
  });

  it('Notice is a boxed note with a bold first line', () => {
    renderNode({ type: 'Notice', title: 'Careful', text: 'This breaks things.', tone: 'warning' });
    const note = screen.getByRole('note');
    expect(note.className).toContain('border-warning');
    expect(within(note).getByText('Careful').className).toContain('font-semibold');
    expect(within(note).getByText('This breaks things.')).toBeTruthy();
  });
});

describe('Button and Link', () => {
  it('Button is the host’s button and sends click; disabled sends nothing', () => {
    const { kit, events } = testKit();
    renderNode(
      {
        type: 'Row',
        children: [
          { type: 'Button', id: 'go', label: 'Make it', tone: 'accent' },
          { type: 'Button', id: 'no', label: 'Not now', disabled: true },
        ],
      },
      kit,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Make it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(events).toEqual([{ type: 'click', nodeId: 'go' }]);
  });

  it('Link opens an https page only after the line naming its host', () => {
    const { kit, events } = testKit();
    renderNode(
      { type: 'Link', id: 'docs', href: 'https://example.com/guide', text: 'The guide' },
      kit,
    );
    expect(document.querySelector('a')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'The guide' }));
    expect(screen.getByTestId('view-docs-confirm').textContent).toContain(
      'This opens example.com in your browser.',
    );
    expect(events).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(events).toEqual([{ type: 'open', value: 'https://example.com/guide' }]);
  });

  it('Link shows any other scheme as its words', () => {
    renderNode({
      type: 'Column',
      children: [
        { type: 'Link', id: 'js', href: 'javascript:globalThis.ran = 1', text: 'Run' },
        { type: 'Link', id: 'data', href: 'data:text/html,<b>x</b>', text: 'Data' },
        { type: 'Link', id: 'http', href: 'http://example.com/', text: 'Plain' },
        { type: 'Link', id: 'user', href: 'https://me:pw@example.com/', text: 'With a password' },
      ],
    });
    for (const id of ['js', 'data', 'http', 'user']) {
      expect(screen.getByTestId(`view-${id}`).tagName).toBe('SPAN');
    }
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(document.querySelector('a')).toBeNull();
  });
});

describe('the fields', () => {
  it('Toggle is a labelled check box held by the host; sends change with a boolean', () => {
    const { kit, events } = testKit();
    renderNode(
      { type: 'Toggle', id: 'loud', label: 'Loud', help: 'Plays at full volume.', value: false },
      kit,
    );
    const box = screen.getByRole('checkbox', { name: 'Loud' });
    expect(box.getAttribute('aria-describedby')).not.toBeNull();
    fireEvent.click(box);
    expect((box as HTMLInputElement).checked).toBe(true);
    expect(events.filter((event) => event.type === 'change')).toEqual([
      { type: 'change', nodeId: 'loud', value: true },
    ]);
  });

  it('TextField paints each key at once and sends change; multiline is a text area', () => {
    const { kit, events } = testKit();
    renderNode(
      {
        type: 'Column',
        children: [
          {
            type: 'TextField',
            id: 'name',
            label: 'Name',
            help: 'What it is called.',
            value: '',
            maxLength: 5,
            placeholder: 'Ruby',
          },
          { type: 'TextField', id: 'story', label: 'Story', value: 'Once', multiline: true },
        ],
      },
      kit,
    );
    const name = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    expect(name.placeholder).toBe('Ruby');
    expect(name.maxLength).toBe(5);
    fireEvent.change(name, { target: { value: 'Rubies!' } });
    expect(name.value).toBe('Rubie');
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'name', value: 'Rubie' });
    expect(screen.getByRole('textbox', { name: 'Story' }).tagName).toBe('TEXTAREA');
    fireEvent.focus(name);
    expect(events).toContainEqual({ type: 'focus', nodeId: 'name' });
  });

  it('NumberField sends numbers within its bounds and null when emptied', () => {
    const { kit, events } = testKit();
    renderNode(
      {
        type: 'NumberField',
        id: 'count',
        label: 'Count',
        value: 3,
        min: 1,
        max: 10,
        integer: true,
        unit: 'blocks',
      },
      kit,
    );
    const box = screen.getByRole('spinbutton', { name: 'Count' }) as HTMLInputElement;
    expect(screen.getByText('blocks')).toBeTruthy();
    fireEvent.change(box, { target: { value: '7' } });
    fireEvent.change(box, { target: { value: '70' } });
    expect(box.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(box, { target: { value: '2.5' } });
    fireEvent.change(box, { target: { value: '' } });
    expect(events.filter((event) => event.type === 'change').map((event) => event.value)).toEqual([
      7,
      null,
    ]);
  });

  it('Slider is a labelled range with its number and unit; sends change', () => {
    const { kit, events } = testKit();
    renderNode(
      { type: 'Slider', id: 'volume', label: 'Volume', value: 4, min: 0, max: 10, unit: 'steps' },
      kit,
    );
    const slider = screen.getByRole('slider', { name: 'Volume' });
    expect(slider.getAttribute('aria-valuetext')).toBe('4 steps');
    fireEvent.change(slider, { target: { value: '9' } });
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'volume', value: 9 });
    expect(screen.getByText('9 steps')).toBeTruthy();
  });

  it('Select lists the choices by their words; sends change with the value', () => {
    const { kit, events } = testKit();
    renderNode(
      {
        type: 'Select',
        id: 'mood',
        label: 'Mood',
        value: 'odd',
        choices: [
          { value: 'calm', label: 'Calm', help: 'Quiet and slow.' },
          { value: 'angry', label: 'Angry' },
        ],
      },
      kit,
    );
    const select = screen.getByRole('combobox', { name: 'Mood' }) as HTMLSelectElement;
    expect([...select.options].map((option) => option.text)).toEqual([
      'Not chosen',
      'Calm',
      'Angry',
    ]);
    fireEvent.change(select, { target: { value: 'calm' } });
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'mood', value: 'calm' });
    expect(screen.getByText('Quiet and slow.')).toBeTruthy();
  });

  it('ColourField is the host’s colour picker; sends #rrggbb, and paints a bad value black', () => {
    const { kit, events } = testKit();
    renderNode(
      {
        type: 'Column',
        children: [
          { type: 'ColourField', id: 'tint', label: 'Tint', value: '#00FF00' },
          { type: 'ColourField', id: 'bad', label: 'Bad', value: 'red; background:url(x)' },
        ],
      },
      kit,
    );
    const tint = screen.getByLabelText('Tint') as HTMLInputElement;
    expect(tint.value).toBe('#00ff00');
    expect((screen.getByLabelText('Bad') as HTMLInputElement).value).toBe('#000000');
    fireEvent.change(tint, { target: { value: '#FF0000' } });
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'tint', value: '#ff0000' });
  });

  it('ThingPicker is the Studios’ plain id field: the thing by name, or None', () => {
    const { kit } = testKit();
    renderNode(
      {
        type: 'Column',
        children: [
          {
            type: 'ThingPicker',
            id: 'drop',
            label: 'Drop',
            registry: 'item',
            value: 'minecraft:diamond',
          },
          {
            type: 'ThingPicker',
            id: 'none',
            label: 'Nothing',
            registry: 'item',
            value: null,
            disabled: true,
          },
        ],
      },
      kit,
    );
    expect(screen.getByTestId('view-drop').textContent).toBe('Diamond');
    expect(screen.getByTestId('view-none').textContent).toContain('None');
  });

  it('TexturePicker lists the project’s pictures in its folder; sends change with the texture', () => {
    const project = {
      namespaces: [
        {
          name: 'sample',
          elements: [],
          assets: [
            { path: 'textures/item/ruby.png' },
            { path: 'textures/block/ruby_block.png' },
            { path: 'sounds/ruby.ogg' },
          ],
        },
      ],
    };
    const { kit, events } = testKit({
      things: () =>
        ({ project, registries: { ids: () => [] }, texturesFolder: 'textures' }) as never,
    });
    renderNode(
      { type: 'TexturePicker', id: 'picture', label: 'Picture', value: null, folder: 'item' },
      kit,
    );
    const select = screen.getByRole('combobox', { name: 'Picture' }) as HTMLSelectElement;
    expect([...select.options].map((option) => option.value)).toEqual(['', 'sample:item/ruby']);
    fireEvent.change(select, { target: { value: 'sample:item/ruby' } });
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'picture', value: 'sample:item/ruby' });
  });
});

describe('List and Table', () => {
  const many = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ key: `k${index}`, label: `Row ${index}` }));

  it('List draws only its visible rows and sends change with the chosen row’s key', () => {
    const { kit, events } = testKit();
    renderNode({ type: 'List', id: 'pick', rows: many(10_000), selected: 'k0' }, kit);
    const box = screen.getByRole('listbox');
    const options = within(box).getAllByRole('option');
    expect(options.length).toBeLessThanOrEqual(VISIBLE_ROWS + 8);
    expect(options[0]?.getAttribute('aria-setsize')).toBe('10000');
    expect(options[0]?.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(within(box).getByRole('option', { name: 'Row 3' }));
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'pick', value: 'k3' });
    fireEvent.keyDown(within(box).getByRole('option', { name: 'Row 3' }), { key: 'ArrowDown' });
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'pick', value: 'k4' });
    fireEvent.keyDown(within(box).getByRole('option', { name: 'Row 4' }), { key: 'End' });
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'pick', value: 'k9999' });
    // The end is drawn after the scroll that brings it in.
    expect(within(box).getByRole('option', { name: 'Row 9999' })).toBeTruthy();
    fireEvent.scroll(box, { target: { scrollTop: 5000 * ROW_HEIGHT } });
    expect(within(box).getByRole('option', { name: 'Row 5000' })).toBeTruthy();
    expect(within(box).queryByRole('option', { name: 'Row 3' })).toBeNull();
  });

  it('List without an id is a plain list; an empty one says so', () => {
    renderNode({
      type: 'Column',
      children: [
        { type: 'List', rows: [{ key: 'a', label: 'Apple', detail: 'Red', tone: 'accent' }] },
        { type: 'List', rows: [], empty: 'No apples yet.' },
      ],
    });
    expect(screen.getByRole('list')).toBeTruthy();
    expect(screen.getByRole('listitem').textContent).toBe('AppleRed');
    expect(screen.getByText('No apples yet.')).toBeTruthy();
  });

  it('Table draws its headings and only its visible rows; a row’s button sends change', () => {
    const { kit, events } = testKit();
    const rows = Array.from({ length: 5000 }, (_, index) => ({
      key: `r${index}`,
      cells: { name: `Thing ${index}`, count: index, rare: index % 2 === 0 },
    }));
    renderNode(
      {
        type: 'Table',
        id: 'things',
        columns: [
          { key: 'name', label: 'Name' },
          { key: 'count', label: 'Count', align: 'end' },
          { key: 'rare', label: 'Rare' },
        ],
        rows,
      },
      kit,
    );
    const table = screen.getByRole('table');
    expect(table.getAttribute('aria-rowcount')).toBe('5001');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Name', 'Count', 'Rare']);
    const drawn = within(table)
      .getAllByRole('row')
      .filter((row) => row.getAttribute('aria-hidden') !== 'true');
    expect(drawn.length).toBeLessThanOrEqual(VISIBLE_ROWS + 9);
    expect(within(table).getAllByRole('cell')[2]?.textContent).toBe('Yes');
    fireEvent.click(within(table).getByRole('button', { name: 'Thing 2' }));
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'things', value: 'r2' });
    fireEvent.keyDown(within(table).getByRole('button', { name: 'Thing 2' }), { key: 'ArrowDown' });
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'things', value: 'r3' });
  });
});

describe('Tabs and MoreOptions', () => {
  it('Tabs draws only the open tab; choosing another sends change with its key', () => {
    const { kit, events } = testKit();
    renderNode(
      {
        type: 'Tabs',
        id: 'parts',
        tabs: [
          { key: 'look', label: 'Look', children: [text('Look inside')] },
          { key: 'sound', label: 'Sound', children: [text('Sound inside')] },
        ],
      },
      kit,
    );
    expect(screen.getByRole('tab', { name: 'Look' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('Look inside');
    expect(screen.queryByText('Sound inside')).toBeNull();
    const sound = screen.getByRole('tab', { name: 'Sound' });
    fireEvent.mouseDown(sound);
    fireEvent.click(sound);
    expect(events.at(-1)).toEqual({ type: 'change', nodeId: 'parts', value: 'sound' });
    expect(screen.getByRole('tabpanel').textContent).toBe('Sound inside');
  });

  it('MoreOptions is the host’s More options around its children', () => {
    renderNode({
      type: 'MoreOptions',
      id: 'more',
      children: [{ type: 'Text', text: 'sample:ruby', code: true }],
    });
    const button = screen.getByRole('button', { name: 'More options' });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('region', { name: 'More options' }).textContent).toBe('sample:ruby');
  });
});

describe('Picture, Canvas and LiveView', () => {
  it('Picture shows a small PNG from a data: URL made again in the host', () => {
    renderNode({
      type: 'Picture',
      id: 'pic',
      alt: 'A ruby',
      source: { base64: TINY_PNG },
      width: 32,
      pixelated: true,
    });
    const image = screen.getByRole('img', { name: 'A ruby' }) as HTMLImageElement;
    expect(image.getAttribute('src')).toBe(`data:image/png;base64,${TINY_PNG}`);
    expect(image.getAttribute('width')).toBe('32');
    expect(image.getAttribute('height')).toBe('1');
    expect(image.className).toContain('pixelated');
  });

  it('Picture shows anything that is not a PNG as its words', () => {
    renderNode({
      type: 'Picture',
      id: 'svg',
      alt: 'Bad',
      source: { base64: btoa('<svg onload="x()"/>') },
    });
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByTestId('view-svg').textContent).toBe(
      'Bad (not shown: it is not a png picture.)',
    );
  });

  it('Picture reads a file of the plugin through the host', async () => {
    const bytes = Uint8Array.from(atob(TINY_PNG), (char) => char.charCodeAt(0));
    const readFile = vi.fn(async (path: string) => (path === 'pictures/ruby.png' ? bytes : null));
    const { kit } = testKit({ readFile });
    renderNode(
      {
        type: 'Column',
        children: [
          { type: 'Picture', id: 'own', alt: 'Ruby', source: { file: 'pictures/ruby.png' } },
          { type: 'Picture', id: 'gone', alt: 'Gone', source: { file: '../outside.png' } },
        ],
      },
      kit,
    );
    expect(await screen.findByRole('img', { name: 'Ruby' })).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('view-gone').textContent).toContain('not shown'));
    expect(readFile).toHaveBeenCalledWith('pictures/ruby.png');
  });

  it('Canvas hands its drawing to the plugin once, at most 1024 by 1024', () => {
    const offscreen = { offscreen: true };
    const transfer = vi.fn(() => offscreen);
    Object.defineProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen', {
      configurable: true,
      value: transfer,
    });
    try {
      const { kit, events } = testKit();
      renderNode({ type: 'Canvas', id: 'paint', width: 4000, height: 64, alt: 'The drawing' }, kit);
      const canvas = screen.getByRole('img', { name: 'The drawing' }) as HTMLCanvasElement;
      expect(canvas.width).toBe(1024);
      expect(canvas.height).toBe(64);
      expect(transfer).toHaveBeenCalledTimes(1);
      expect(events).toEqual([{ type: 'canvas', nodeId: 'paint', value: offscreen }]);
    } finally {
      delete (HTMLCanvasElement.prototype as { transferControlToOffscreen?: unknown })
        .transferControlToOffscreen;
    }
  });

  it('Canvas says so where a drawing cannot be handed over', async () => {
    renderNode({ type: 'Canvas', id: 'paint', width: 64, height: 64, alt: 'The drawing' });
    await waitFor(() =>
      expect(screen.getByTestId('view-paint').textContent).toBe(
        'The drawing (this drawing cannot be shown here)',
      ),
    );
  });

  it('LiveView embeds the host’s view of an element the plugin may read, and no other', () => {
    const { kit } = testKit();
    renderNode(
      {
        type: 'Column',
        children: [
          { type: 'LiveView', id: 'mine', elementId: 'test:open' },
          { type: 'LiveView', id: 'other', elementId: 'test:secret' },
        ],
      },
      kit,
    );
    expect(within(screen.getByTestId('view-mine')).getByTestId('host-live-view').textContent).toBe(
      'test:open',
    );
    expect(screen.getByTestId('view-other').textContent).toBe(
      'View test may not show other things of your mod here.',
    );
  });
});

describe('a node that cannot draw', () => {
  it('draws text for values of the wrong type instead of failing', () => {
    act(() => {
      renderNode({
        type: 'Column',
        children: [
          { type: 'Text', text: { nested: true } },
          { type: 'Heading', text: 12 },
          { type: 'Select', id: 's', label: ['x'], value: 3, choices: 'none' },
          { type: 'Table', columns: 'x', rows: [{ key: 'a', cells: null }] },
        ],
      });
    });
    expect(screen.getByRole('combobox')).toBeTruthy();
  });
});
