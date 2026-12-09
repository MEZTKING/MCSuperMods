/**
 * The names of the generated events (ADR 0082 D3) that code outside the compiler reads: the id of
 * a subject and trigger's event, the `run_script` handler id, and the hand-made events already
 * on a trigger. Kept apart from the compiler, which the app loads only when a project has rules
 * (ADR 0144 A10): this module imports no checker and no script writer.
 */
import type { JsonObject, ResourceLocation } from '@msm/plugin-api';
import { asArray, asObject, str } from '../book';
import type { TriggerEntry } from '../catalogue';

const pathOf = (id: string): string => id.slice(id.indexOf(':') + 1);
const namespaceOf = (id: string): string => id.slice(0, id.indexOf(':'));

/** The generated event id of a subject and trigger (ADR 0082 D3). */
export const ruleEventId = (subjectId: string, trigger: string): ResourceLocation =>
  `${subjectId}_rules_${trigger}` as ResourceLocation;

/** The `run_script` handler id of a subject and trigger in a book (ADR 0082 D3). */
export const ruleHandlerId = (bookId: string, subjectId: string, trigger: string): string =>
  `${namespaceOf(bookId)}:rules/${pathOf(bookId)}/${pathOf(subjectId)}/${trigger}`;

/**
 * The distinct hand-made events already on the trigger: none or one, except for a list trigger
 * (a vehicle's `weapons`), whose entries may each name their own.
 */
export function handMadeEvents(data: JsonObject, trigger: TriggerEntry): string[] {
  const definition = trigger.definition;
  if (definition === undefined) return [];
  const one = (value: string | undefined): string[] => (value === undefined ? [] : [value]);
  if (definition.list !== undefined) {
    const ids = asArray(data[definition.list]).map((entry) =>
      str(asObject(entry), definition.field ?? ''),
    );
    return [...new Set(ids.filter((id): id is string => id !== undefined))];
  }
  if (definition.component === undefined) {
    if (definition.fieldIsObject === true)
      return one(str(asObject(data[definition.field ?? '']), 'event'));
    return one(str(data, definition.field ?? ''));
  }
  const component = asObject(asObject(data.components)?.[definition.component]);
  if (definition.field === undefined) return one(str(component, 'event'));
  if (definition.fieldIsObject === true)
    return one(str(asObject(component?.[definition.field]), 'event'));
  return one(str(component, definition.field));
}
