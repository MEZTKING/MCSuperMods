/**
 * Settings > Looks (ADR 0137 D2 `themes`, B848): **Follow my computer**, Light, Dark and the
 * running plugins' themes that passed the host's check, each with a preview strip, applied to the
 * whole window as it is picked; the refused themes are listed with their reason. A chunk of its
 * own, loaded when Settings opens.
 *
 * @packageDocumentation
 */

import type { ThemeColours } from '@msm/plugin-api';
import { useSyncExternalStore } from 'react';
import { type LookChoice, subscribeLooks } from './apply';
import { BUILT_IN_LOOK } from './built-in';
import { chooseLook, looksSnapshot } from './choose';

/** The strip's swatches, left to right. */
const STRIP: readonly (keyof ThemeColours)[] = ['bg', 'panel', 'text', 'accent', 'error'];

/** A preview strip: a few of the theme's colours, with a line of its text on its panel. */
function Strip(props: { colours: ThemeColours; testId: string }) {
  const { colours } = props;
  return (
    <span
      className="inline-flex shrink-0 items-center overflow-hidden rounded border"
      style={{ borderColor: colours.border, background: colours.bg }}
      data-testid={props.testId}
      aria-hidden
    >
      {STRIP.map((token) => (
        <span key={token} className="block h-5 w-3" style={{ background: colours[token] }} />
      ))}
      <span
        className="px-1.5 text-xs leading-5"
        style={{ background: colours.panel, color: colours.text }}
      >
        Aa
      </span>
    </span>
  );
}

/** One choice of the radio group. */
function Option(props: {
  choice: LookChoice;
  shown: LookChoice;
  label: string;
  detail?: string;
  colours: ThemeColours;
  testId: string;
}) {
  const checked = props.choice === props.shown;
  return (
    <label
      className={
        'flex cursor-pointer items-center gap-2 rounded border px-2 py-1 ' +
        (checked ? 'border-accent bg-bg' : 'border-border')
      }
    >
      <input
        type="radio"
        name="looks"
        aria-label={props.label}
        data-testid={props.testId}
        checked={checked}
        onChange={() => chooseLook(props.choice)}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="[overflow-wrap:anywhere]">{props.label}</span>
        {props.detail !== undefined && (
          <span className="text-xs text-muted [overflow-wrap:anywhere]">{props.detail}</span>
        )}
      </span>
      <Strip colours={props.colours} testId={`${props.testId}-strip`} />
    </label>
  );
}

/** The Looks section of Settings. */
export default function LooksSection() {
  const looks = useSyncExternalStore(subscribeLooks, looksSnapshot);
  // Follow my computer and the themes show the computer's colours, whatever is chosen now.
  const scheme =
    globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches === true ? 'dark' : 'light';
  return (
    <fieldset
      className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0"
      data-setting="looks"
      data-testid="settings-looks-choices"
    >
      <legend className="mb-1 text-sm" data-setting-label>
        Colours of MCSuperMods
      </legend>
      <Option
        choice="system"
        shown={looks.shown}
        label="Follow my computer"
        detail="Light or dark, as your computer is set."
        colours={BUILT_IN_LOOK[scheme]}
        testId="settings-looks-system"
      />
      <Option
        choice="light"
        shown={looks.shown}
        label="Light"
        colours={BUILT_IN_LOOK.light}
        testId="settings-looks-light"
      />
      <Option
        choice="dark"
        shown={looks.shown}
        label="Dark"
        colours={BUILT_IN_LOOK.dark}
        testId="settings-looks-dark"
      />
      {looks.themes.map((theme) => (
        <Option
          key={theme.id}
          choice={`theme:${theme.id}`}
          shown={looks.shown}
          label={theme.name}
          detail={`From ${theme.pluginName}. Light or dark, as your computer is set.`}
          colours={theme[scheme]}
          testId={`settings-looks-theme-${theme.id}`}
        />
      ))}
      {looks.missing !== null && (
        <p className="text-xs text-muted" role="status" data-testid="settings-looks-missing">
          {`${looks.missing} is not available now: its plugin is off. MCSuperMods uses its own look until the plugin is back.`}
        </p>
      )}
      {looks.refused.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0" aria-label="Themes not offered">
          {looks.refused.map((line, index) => (
            <li
              key={`${line.pluginId}:${index}`}
              className="text-xs text-error"
              data-testid="settings-looks-refused"
            >
              {`${line.name} from ${line.pluginName} cannot be used. ${line.reason}`}
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
