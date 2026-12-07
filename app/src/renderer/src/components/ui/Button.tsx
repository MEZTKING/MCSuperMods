import { type ButtonHTMLAttributes, forwardRef } from 'react';

/*
 * Button sizes (ADR 0143 D7): compact 28 px high (toolbar, chips), default 32 px (cards, dialogs,
 * forms), large 40 px (the hero's actions, a dialog's main action); icon buttons 28 by 28. Every
 * target is at least 24 by 24 px. Hover changes the fill or the edge, never only the opacity;
 * keyboard focus is the global ring (`styles.css`).
 */
const buttonBase =
  'inline-flex items-center gap-1.5 rounded-control border px-2.5 cursor-pointer ' +
  'disabled:cursor-default disabled:opacity-50';

/** Shared class names for buttons (default, 32 px), also used by Radix `asChild` triggers. */
export const buttonClass = `${buttonBase} min-h-[32px] border-border-strong bg-panel text-sm hover:enabled:border-accent`;

/** A compact button (28 px): toolbars and chips. */
export const compactButtonClass = `${buttonBase} min-h-[28px] border-border-strong bg-panel text-sm hover:enabled:border-accent`;

/** A large button (40 px): the hero's actions and a dialog's main action. */
export const largeButtonClass = `${buttonBase} min-h-[40px] border-border-strong bg-panel px-4 text-base hover:enabled:border-accent`;

/** The one primary action of a card or dialog (default size): accent fill, semibold. */
export const primaryButtonClass = `${buttonBase} min-h-[32px] border-accent bg-accent font-semibold text-on-accent text-sm hover:border-text`;

/** A secondary action beside the primary one (default size): panel fill, a strong edge. */
export const secondaryButtonClass = `${buttonBase} min-h-[32px] border-border-strong bg-panel text-sm hover:border-accent`;

/** Shared class names for compact icon-only buttons (28 by 28). */
export const iconButtonClass =
  'inline-flex size-[28px] shrink-0 items-center justify-center rounded-control text-muted ' +
  'cursor-pointer hover:enabled:bg-surface-raised hover:enabled:text-text disabled:opacity-50';

/** Shared class names for Radix tab triggers (`text-base`, at least 28 px high). */
export const tabTriggerClass =
  'inline-flex min-h-[28px] items-center gap-1.5 border-b-2 border-transparent px-3 py-1 text-base text-muted ' +
  'cursor-pointer hover:text-text data-[state=active]:border-accent data-[state=active]:text-text';

/** A plain button with MSM styling; `type` defaults to `"button"`. */
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
  function Button({ className, type, ...props }, ref) {
    return (
      <button
        ref={ref}
        type={type ?? 'button'}
        className={className === undefined ? buttonClass : `${buttonClass} ${className}`}
        {...props}
      />
    );
  },
);
