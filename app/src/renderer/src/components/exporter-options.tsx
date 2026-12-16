/**
 * What the mod jar dialogs share (ADR 0026, ADR 0027 D2): the exporter's declared options as
 * controls with their defaults, whether a jar nests GeckoLib, and the words of a missing GeckoLib.
 * Statically imported by the window and the plugin export dialog; **Export as a mod…**
 * (`ExportModDialog.tsx`, B1412) is loaded on first use.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import type { ExporterOption, Project } from '@msm/plugin-api';
import { useId } from 'react';

/** Each option's default value, keyed by option id. */
export function defaultOptionValues(options: readonly ExporterOption[]): Record<string, Json> {
  const values: Record<string, Json> = {};
  for (const option of options) values[option.id] = option.default;
  return values;
}

export interface ExporterOptionFieldsProps {
  options: readonly ExporterOption[];
  values: Readonly<Record<string, Json>>;
  onChange(id: string, value: Json): void;
}

/** One labelled control per declared exporter option. */
export function ExporterOptionFields({ options, values, onChange }: ExporterOptionFieldsProps) {
  const base = useId();
  return (
    <div className="flex flex-col gap-2" data-testid="exporter-options">
      {options.map((option) => {
        const inputId = `${base}-${option.id}`;
        const descriptionId = `${inputId}-description`;
        // Only booleans exist in plugin API 0.6.0; `type` is checked so a later type is not
        // shown as a checkbox by mistake.
        if (option.type !== 'boolean') return null;
        return (
          <div key={option.id} className="flex items-start gap-2">
            <input
              id={inputId}
              type="checkbox"
              className="mt-1"
              data-testid={`exporter-option-${option.id}`}
              checked={values[option.id] === true}
              aria-describedby={option.description === undefined ? undefined : descriptionId}
              onChange={(event) => onChange(option.id, event.target.checked)}
            />
            <span className="flex flex-col">
              <label htmlFor={inputId}>{option.label}</label>
              {option.description !== undefined && (
                <span id={descriptionId} className="text-muted text-xs">
                  {option.description}
                </span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Whether exporting `project` for a target nests GeckoLib, from the entity elements'
 * `msm:animated_model.renderer` (ADR 0072 D5, as `needsGeckolib` of `@msm/exporters` reads the
 * lowered files): `geckolib` always, `auto` (or absent) when the target has GeckoLib, `vanilla`
 * never.
 */
export function projectNeedsGeckolib(
  project: Project | null | undefined,
  target: { readonly geckolib?: unknown } | null | undefined,
): boolean {
  if (project === null || project === undefined) return false;
  const hasGeckolib = target?.geckolib !== undefined && target?.geckolib !== null;
  return project.namespaces.some((namespace) =>
    namespace.elements.some((element) => {
      if (element.kind !== 'msm:entity') return false;
      const data = element.data;
      const components =
        typeof data === 'object' && data !== null && !Array.isArray(data) ? data.components : null;
      const model =
        typeof components === 'object' && components !== null && !Array.isArray(components)
          ? components['msm:animated_model']
          : null;
      const renderer =
        typeof model === 'object' && model !== null && !Array.isArray(model)
          ? model.renderer
          : undefined;
      if (renderer === 'geckolib') return true;
      if (renderer === 'vanilla') return false;
      return hasGeckolib;
    }),
  );
}

/** The problem code of a GeckoLib jar that is neither cached nor downloadable. */
export const GECKOLIB_MISSING_CODE = 'export.geckolib-missing';

/** What the host says when an export is blocked by {@link GECKOLIB_MISSING_CODE}. */
export const GECKOLIB_DOWNLOAD_MESSAGE =
  'GeckoLib could not be downloaded. A mod with entities needs a one-off download of GeckoLib: connect to the internet and try again, or choose "Separate runtime and GeckoLib (for modpacks)".';

/** What Test in Minecraft says when it is blocked by {@link GECKOLIB_MISSING_CODE}. */
export const GECKOLIB_TEST_DOWNLOAD_MESSAGE =
  'GeckoLib could not be downloaded. Testing a mod with entities needs a one-off download of GeckoLib: connect to the internet and try again.';
