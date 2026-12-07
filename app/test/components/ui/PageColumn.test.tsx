// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PageColumn,
  Prose,
  usePageColumn,
} from '../../../src/renderer/src/components/ui/PageColumn';

type Report = (entries: Array<{ borderBoxSize: Array<{ inlineSize: number }> }>) => void;
let reports: Report[] = [];

class FakeResizeObserver {
  constructor(callback: Report) {
    reports.push(callback);
  }
  observe(): void {}
  disconnect(): void {}
}

beforeEach(() => {
  reports = [];
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.stubGlobal('innerWidth', 1920);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Count() {
  const layout = usePageColumn();
  return <span data-testid="count">{layout?.cards}</span>;
}

describe('PageColumn (ADR 0143 D1)', () => {
  it('starts from the window, sets both variables, and follows its box', () => {
    render(
      <PageColumn testId="page">
        <Count />
      </PageColumn>,
    );
    const page = screen.getByTestId('page');
    expect(page.style.getPropertyValue('--page-column')).toBe('1766px');
    expect(page.style.getPropertyValue('--page-cards')).toBe('7');
    expect(screen.getByTestId('count').textContent).toBe('7');
    expect(reports).toHaveLength(1);
    act(() => reports[0]?.([{ borderBoxSize: [{ inlineSize: 1280 }] }]));
    expect(page.style.getPropertyValue('--page-column')).toBe('1004px');
    expect(page.style.getPropertyValue('--page-cards')).toBe('4');
    expect(screen.getByTestId('count').textContent).toBe('4');
    act(() => reports[0]?.([{ borderBoxSize: [{ inlineSize: 900 }] }]));
    expect(page.style.getPropertyValue('--page-cards')).toBe('3');
    expect(page.style.paddingInline).toBe('16px');
  });

  it('caps prose at 72 characters', () => {
    render(<Prose>Words</Prose>);
    expect(screen.getByText('Words').style.maxWidth).toBe('72ch');
  });
});
