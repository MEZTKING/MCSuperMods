// @vitest-environment happy-dom
/**
 * The three dialog widths of ADR 0143 D17 as `DialogContent`'s `size` (B1058): small, medium and
 * large from `layout.ts`, each capped at 90 % of the window's height, with the dialog's own
 * classes after them; no size leaves the classes as given.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { Dialog } from 'radix-ui';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DialogContent,
  DialogRoot,
  type DialogSize,
  dialogSizeClass,
} from '../../../src/renderer/src/components/ui/DialogContent';
import {
  dialogLargeClass,
  dialogMaxHeightClass,
  dialogMediumClass,
  dialogSmallClass,
} from '../../../src/renderer/src/components/ui/layout';

afterEach(cleanup);

function Sized(props: { size?: DialogSize; className?: string }) {
  return (
    <DialogRoot open onOpenChange={() => undefined}>
      <Dialog.Portal>
        <DialogContent
          data-testid="sized"
          aria-describedby={undefined}
          {...(props.size === undefined ? {} : { size: props.size })}
          {...(props.className === undefined ? {} : { className: props.className })}
        >
          <Dialog.Title>Sized</Dialog.Title>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

describe('DialogContent size (ADR 0143 D17)', () => {
  it('maps the three sizes to the shared classes', () => {
    expect(dialogSizeClass('small')).toBe(`${dialogSmallClass} ${dialogMaxHeightClass}`);
    expect(dialogSizeClass('medium')).toBe(`${dialogMediumClass} ${dialogMaxHeightClass}`);
    expect(dialogSizeClass('large')).toBe(`${dialogLargeClass} ${dialogMaxHeightClass}`);
  });

  it('puts the width first and keeps the dialog own classes', () => {
    render(<Sized size="large" className="flex flex-col" />);
    const classes = screen.getByTestId('sized').className.split(' ');
    expect(classes).toEqual([dialogLargeClass, dialogMaxHeightClass, 'flex', 'flex-col']);
  });

  it('leaves the classes alone without a size', () => {
    render(<Sized className="w-[30rem]" />);
    expect(screen.getByTestId('sized').className).toBe('w-[30rem]');
  });
});
