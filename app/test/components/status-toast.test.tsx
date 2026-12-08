// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { Toast } from 'radix-ui';
import { afterEach, describe, expect, it } from 'vitest';
import { StatusToast } from '../../src/renderer/src/components/StatusToast';
import { useUiStore } from '../../src/renderer/src/store/ui-store';

afterEach(() => {
  cleanup();
  act(() => useUiStore.getState().setMessage(null));
});

function renderToast() {
  return render(
    <Toast.Provider>
      <StatusToast />
    </Toast.Provider>,
  );
}

describe('StatusToast', () => {
  it('leaves no box in its corner when empty (B1062a)', () => {
    renderToast();
    // The viewport sits over the bottom right of the window (the dock's last buttons): it is
    // placed by its offsets, so with no toast it has no padding and no height to take a click.
    const viewport = screen.getByRole('region').querySelector('ol');
    expect(viewport?.className).toMatch(/\bright-4\b/);
    expect(viewport?.className).not.toMatch(/(^|\s)p[xy]?-\d/);
    expect(viewport?.children).toHaveLength(0);
    act(() => useUiStore.getState().setMessage({ kind: 'info', text: 'Saved.' }));
    expect(screen.getByTestId('status-toast-text').textContent).toBe('Saved.');
  });
});
