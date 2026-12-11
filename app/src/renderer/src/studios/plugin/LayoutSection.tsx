/**
 * The parts of a Studio layout drawn by the host (ADR 0137 D2, B850), and the plugins' data
 * sections at the end of a Studio. {@link LayoutParts} draws a list of parts (fields with the kit's
 * widgets, groups, notes, lists, one of several shapes, optional parts) at a place in the
 * element's data or a plugin's own bag; a part with `moreOptions` goes to its section's More
 * options. The default export, {@link PluginSections}, is the slot `ElementForm` fills at the end
 * of every Studio, above Every setting: each section headed "From <plugin>", then the coded
 * sections (Tier 3, `ViewSection.tsx`, B852). Loaded lazily.
 *
 * Edits are the session's ordinary undoable edits: the element's data through the Studio's
 * `onChange`, a plugin's bag through `ProjectSession.setElementPluginValue`.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import type { LayoutField, LayoutItem } from '@msm/plugin-api';
import type { SchemaNode } from '@msm/schemas';
import { Plus, X } from 'lucide-react';
import { type ReactNode, useContext, useId, useMemo, useState } from 'react';
import { buttonClass, iconButtonClass } from '../../components/ui/Button';
import { InMore } from '../../components/ui/MoreOptions';
import { type ChangeOptions, typingKey } from '../../forms/context';
import { inputClass } from '../../forms/scalars';
import { CommonSectionsContext } from '../plain';
import { PlainIdField, PlainThingsContext, plainIdWords } from '../plain-things';
import type { StudioSectionSlotProps } from '../types';
import { Section } from '../worldgen/parts';
import type { PluginSectionEntry, PluginViewSectionEntry } from './plugin-studio-host';
import ViewSections from './ViewSection';
import {
  checkDataSection,
  colourHex,
  conditionHolds,
  fillText,
  holdsNumber,
  idRegistryOf,
  joinPointer,
  nodesAt,
  resolveChoices,
  shapeIndex,
  shownValue,
  storedChange,
  ticksWords,
  valueAt,
} from './widgets';

/** Everything the parts of one layout or section share. */
export interface PartsContext {
  project: Project;
  /** The element's id, for text with values. */
  elementId: string;
  /** The target's facts, for choices from the facts. */
  facts: unknown;
  /** The data the parts edit: the element's data, or a plugin's bag. */
  root: Json | undefined;
  /** The schema of {@link root}; `null` for a plugin's bag. */
  node: SchemaNode | null;
  /** Writes one value at a pointer from {@link root}. */
  change(pointer: string, value: Json | undefined, options?: ChangeOptions): void;
  /** Whether nothing may be changed (a bag with no way to write it). */
  readOnly?: boolean;
}

const TONES: Readonly<Record<string, string>> = {
  normal: '',
  accent: 'text-accent',
  muted: 'text-muted',
  error: 'text-error',
  warning: 'text-warning',
};

function Help({ text }: { text: string | undefined }) {
  return text === undefined || text === '' ? null : <p className="text-muted text-xs">{text}</p>;
}

/** A text input that keeps the user's typing while the stored value follows it. */
function TextInput(props: {
  id: string;
  value: string;
  placeholder?: string | undefined;
  disabled: boolean;
  testId: string;
  onChange(text: string): void;
}) {
  const [text, setText] = useState(props.value);
  const [shown, setShown] = useState(props.value);
  if (shown !== props.value) {
    setShown(props.value);
    setText(props.value);
  }
  return (
    <input
      id={props.id}
      type="text"
      className={inputClass}
      data-testid={props.testId}
      placeholder={props.placeholder}
      disabled={props.disabled}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        props.onChange(event.target.value);
      }}
    />
  );
}

/** A label above its control, with help under it. */
function Labelled(props: { id: string; label: string; help?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-xs">
      <label htmlFor={props.id} className="text-muted">
        {props.label}
      </label>
      {props.children}
      <Help text={props.help} />
    </div>
  );
}

/** The project's textures (`<ns>:<path>` under the textures folder), optionally in one folder. */
function projectTextures(project: Project, texturesFolder: string, folder?: string): string[] {
  const prefix = `${texturesFolder}/${folder === undefined || folder === '' ? '' : `${folder.replace(/\/$/, '')}/`}`;
  const out: string[] = [];
  for (const namespace of project.namespaces) {
    for (const asset of namespace.assets) {
      if (asset.path.startsWith(prefix) && asset.path.endsWith('.png')) {
        out.push(`${namespace.name}:${asset.path.slice(texturesFolder.length + 1, -4)}`);
      }
    }
  }
  return out.sort();
}

/** One field of the layout. */
function FieldPart(props: { item: LayoutField; base: string; context: PartsContext }) {
  const { item, base, context } = props;
  const id = useId();
  const things = useContext(PlainThingsContext);
  const pointer = joinPointer(base, item.path);
  const partRoot = valueAt(context.root, base);
  const stored = valueAt(context.root, pointer);
  const shown = shownValue(item.display, stored);
  const nodes = useMemo(
    () => (context.node === null ? [] : nodesAt([context.node], pointer)),
    [context.node, pointer],
  );
  const label = fillText(item.label, { id: context.elementId, root: partRoot });
  const help =
    item.help === undefined
      ? undefined
      : fillText(item.help, { id: context.elementId, root: partRoot });
  const disabled = context.readOnly === true;
  const testId = `layout-field${pointer.replaceAll('/', '-')}`;
  const write = (value: Json | undefined, options?: ChangeOptions) => {
    const change = storedChange(item.display, item.path, value);
    const target = joinPointer(base, change.path);
    if (options === undefined) context.change(target, change.value);
    else context.change(target, change.value, options);
  };
  switch (item.widget) {
    case 'text':
      return (
        <Labelled id={id} label={label} {...(help === undefined ? {} : { help })}>
          <TextInput
            id={id}
            value={typeof shown === 'string' ? shown : ''}
            placeholder={item.placeholder}
            disabled={disabled}
            testId={testId}
            onChange={(text) => write(text, { coalesce: typingKey(pointer) })}
          />
        </Labelled>
      );
    case 'number':
    case 'slider': {
      const number = typeof shown === 'number' ? shown : undefined;
      const words =
        item.display?.type === 'unit'
          ? item.display.words
          : item.display?.type === 'ticks' && typeof stored === 'number'
            ? `seconds (${ticksWords(stored)})`
            : undefined;
      return (
        <Labelled id={id} label={label} {...(help === undefined ? {} : { help })}>
          <span className="flex items-center gap-2">
            <input
              id={id}
              type={item.widget === 'slider' ? 'range' : 'number'}
              className={item.widget === 'slider' ? 'min-w-0 flex-1' : `${inputClass} w-28`}
              data-testid={testId}
              disabled={disabled}
              min={item.min}
              max={item.max}
              step={item.step ?? 'any'}
              value={number ?? ''}
              onChange={(event) => {
                const next = event.target.valueAsNumber;
                if (Number.isFinite(next)) write(next, { coalesce: typingKey(pointer) });
              }}
            />
            {item.widget === 'slider' && number !== undefined && <span>{number}</span>}
            {words !== undefined && <span className="text-muted">{words}</span>}
          </span>
        </Labelled>
      );
    }
    case 'toggle':
      return (
        <div className="flex flex-col gap-0.5">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              data-testid={testId}
              disabled={disabled}
              checked={shown === true}
              onChange={(event) => write(event.target.checked)}
            />
            {label}
          </label>
          <Help text={help} />
        </div>
      );
    case 'choice': {
      const choices = resolveChoices(item.choices, stored, {
        facts: context.facts,
        root: partRoot,
        elementIds: (kind) =>
          context.project.namespaces.flatMap((namespace) =>
            namespace.elements
              .filter((element) => element.kind === kind)
              .map((element) => element.id),
          ),
        wordsOf: (value) => plainIdWords(context.project, value),
      });
      const index = choices.findIndex(
        (choice) => JSON.stringify(choice.value) === JSON.stringify(shown),
      );
      const chosen = choices[index];
      return (
        <Labelled id={id} label={label} {...(help === undefined ? {} : { help })}>
          <select
            id={id}
            className={inputClass}
            data-testid={testId}
            disabled={disabled}
            value={index < 0 ? '' : String(index)}
            onChange={(event) => {
              const picked = choices[Number(event.target.value)];
              if (event.target.value !== '' && picked !== undefined) write(picked.value);
            }}
          >
            {index < 0 && <option value="">Not set</option>}
            {choices.map((choice, position) => (
              <option key={`${position}:${choice.label}`} value={String(position)}>
                {choice.label}
              </option>
            ))}
          </select>
          {chosen?.help !== undefined && <span className="text-muted">{chosen.help}</span>}
        </Labelled>
      );
    }
    case 'colour': {
      const hex = colourHex(shown);
      const numeric = typeof stored === 'number' || (stored === undefined && holdsNumber(nodes));
      return (
        <Labelled id={id} label={label} {...(help === undefined ? {} : { help })}>
          <span className="flex items-center gap-2">
            <input
              id={id}
              type="color"
              className="h-7 w-10 cursor-pointer rounded border border-border bg-bg p-0.5"
              data-testid={testId}
              disabled={disabled}
              value={hex ?? '#ffffff'}
              onChange={(event) =>
                write(
                  numeric ? Number.parseInt(event.target.value.slice(1), 16) : event.target.value,
                )
              }
            />
            {hex === null && (
              <span className="text-muted">
                {shown === undefined ? 'The usual colour' : 'A named colour'}
              </span>
            )}
            {shown !== undefined && !disabled && (
              <button
                type="button"
                aria-label={`Clear ${label}`}
                className={iconButtonClass}
                onClick={() => write(undefined)}
              >
                <X size={12} aria-hidden />
              </button>
            )}
          </span>
        </Labelled>
      );
    }
    case 'thing':
    case 'texture': {
      const value = typeof shown === 'string' ? shown : '';
      const raw = (
        <InMore>
          <Labelled id={`${id}-raw`} label={`${label}, as the game writes it`}>
            <TextInput
              id={`${id}-raw`}
              value={value}
              disabled={disabled}
              testId={`${testId}-raw`}
              onChange={(text) =>
                write(text === '' ? undefined : text, { coalesce: typingKey(pointer) })
              }
            />
          </Labelled>
        </InMore>
      );
      if (item.widget === 'thing') {
        return (
          <div className="flex flex-col gap-1">
            <PlainIdField
              label={label}
              value={value}
              registry={item.registry ?? idRegistryOf(nodes) ?? ''}
              testId={testId}
              onCommit={(text) => {
                if (!disabled) write(text === '' ? undefined : text);
              }}
            />
            <Help text={help} />
            {raw}
          </div>
        );
      }
      const textures =
        things === null ? [] : projectTextures(context.project, things.texturesFolder, item.folder);
      const options = value === '' || textures.includes(value) ? textures : [value, ...textures];
      return (
        <div className="flex flex-col gap-1">
          <Labelled id={id} label={label} {...(help === undefined ? {} : { help })}>
            <select
              id={id}
              className={inputClass}
              data-testid={testId}
              disabled={disabled}
              value={value}
              onChange={(event) =>
                write(event.target.value === '' ? undefined : event.target.value)
              }
            >
              <option value="">No picture</option>
              {options.map((texture) => (
                <option key={texture} value={texture}>
                  {plainIdWords(context.project, texture)}
                </option>
              ))}
            </select>
          </Labelled>
          {raw}
        </div>
      );
    }
  }
}

/** One part, hidden while its condition does not hold, in More options when it asks. */
function Part(props: { item: LayoutItem; base: string; context: PartsContext }) {
  const { item, base, context } = props;
  const partRoot = valueAt(context.root, base);
  if (!conditionHolds(item.shownWhen, partRoot)) return null;
  const fill = (text: string) => fillText(text, { id: context.elementId, root: partRoot });
  let body: ReactNode;
  switch (item.type) {
    case 'field':
      body = <FieldPart item={item} base={base} context={context} />;
      break;
    case 'note':
      body = (
        <p className={`text-xs ${TONES[item.tone ?? 'normal'] ?? ''}`} data-testid="layout-note">
          {fill(item.text)}
        </p>
      );
      break;
    case 'group':
      body = (
        <fieldset className="flex flex-col gap-2 border-0 p-0" data-testid="layout-group">
          {item.label !== undefined && (
            <legend className="font-medium text-xs">{fill(item.label)}</legend>
          )}
          <Help text={item.help === undefined ? undefined : fill(item.help)} />
          <LayoutParts items={item.items} base={base} context={context} />
        </fieldset>
      );
      break;
    case 'list':
      body = <ListPart item={item} base={base} context={context} />;
      break;
    case 'optional': {
      const pointer = joinPointer(base, item.path);
      const present = valueAt(context.root, pointer) !== undefined;
      body = (
        <div className="flex flex-col gap-2" data-testid="layout-optional">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              data-testid={`layout-optional${pointer.replaceAll('/', '-')}`}
              disabled={context.readOnly === true}
              checked={present}
              onChange={(event) =>
                context.change(
                  pointer,
                  event.target.checked ? structuredClone(item.template) : undefined,
                )
              }
            />
            {fill(item.label)}
          </label>
          <Help text={item.help === undefined ? undefined : fill(item.help)} />
          {present && (
            <div className="flex flex-col gap-2 pl-4">
              <LayoutParts items={item.items} base={pointer} context={context} />
            </div>
          )}
        </div>
      );
      break;
    }
    case 'oneOf': {
      const pointer = joinPointer(base, item.path);
      const value = valueAt(context.root, pointer);
      const chosen = shapeIndex(item.shapes, value);
      const shape = item.shapes[chosen];
      const id = `layout-one-of${pointer.replaceAll('/', '-')}`;
      body = (
        <div className="flex flex-col gap-2" data-testid="layout-one-of">
          <Labelled
            id={id}
            label={fill(item.label)}
            {...(item.help === undefined ? {} : { help: fill(item.help) })}
          >
            <select
              id={id}
              className={inputClass}
              data-testid={id}
              disabled={context.readOnly === true}
              value={chosen < 0 ? '' : String(chosen)}
              onChange={(event) => {
                const picked = item.shapes[Number(event.target.value)];
                if (event.target.value !== '' && picked !== undefined) {
                  context.change(pointer, structuredClone(picked.value));
                }
              }}
            >
              {chosen < 0 && <option value="">Something else</option>}
              {item.shapes.map((entry, position) => (
                <option key={`${position}:${entry.label}`} value={String(position)}>
                  {entry.label}
                </option>
              ))}
            </select>
          </Labelled>
          {shape?.items !== undefined && shape.items.length > 0 && (
            <div className="flex flex-col gap-2 pl-4">
              <LayoutParts items={shape.items} base={pointer} context={context} />
            </div>
          )}
        </div>
      );
      break;
    }
  }
  return item.moreOptions === true ? <InMore>{body}</InMore> : body;
}

/** A list: its rows with their parts, Remove and Add within the least and most count. */
function ListPart(props: {
  item: Extract<LayoutItem, { type: 'list' }>;
  base: string;
  context: PartsContext;
}) {
  const { item, base, context } = props;
  const pointer = joinPointer(base, item.path);
  const value = valueAt(context.root, pointer);
  const rows = Array.isArray(value) ? value : [];
  const label = fillText(item.label, { id: context.elementId, root: valueAt(context.root, base) });
  const canRemove = context.readOnly !== true && rows.length > (item.min ?? 0);
  const canAdd = context.readOnly !== true && (item.max === undefined || rows.length < item.max);
  return (
    <div className="flex flex-col gap-2" data-testid={`layout-list${pointer.replaceAll('/', '-')}`}>
      <span className="font-medium text-xs">{label}</span>
      <Help
        text={
          item.help === undefined
            ? undefined
            : fillText(item.help, { id: context.elementId, root: valueAt(context.root, base) })
        }
      />
      {rows.map((row, index) => {
        const rowPointer = `${pointer}/${index}`;
        const title =
          item.rowLabel === undefined
            ? `${label} ${index + 1}`
            : fillText(item.rowLabel, { id: context.elementId, root: row });
        return (
          <div
            key={index}
            className="flex flex-col gap-2 rounded border border-border p-2"
            data-testid="layout-list-row"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs">{title}</span>
              <button
                type="button"
                aria-label={`Remove ${title}`}
                className={iconButtonClass}
                disabled={!canRemove}
                onClick={() => context.change(rowPointer, undefined)}
              >
                <X size={12} aria-hidden />
              </button>
            </div>
            <LayoutParts items={item.items} base={rowPointer} context={context} />
          </div>
        );
      })}
      <button
        type="button"
        className={`${buttonClass} self-start`}
        disabled={!canAdd}
        data-testid={`layout-list-add${pointer.replaceAll('/', '-')}`}
        onClick={() =>
          Array.isArray(value)
            ? context.change(`${pointer}/-`, structuredClone(item.newItem))
            : context.change(pointer, [structuredClone(item.newItem)])
        }
      >
        <Plus size={12} aria-hidden /> Add
      </button>
    </div>
  );
}

/** A list of parts at `base` (a pointer from the context's root). */
export function LayoutParts(props: {
  items: readonly LayoutItem[];
  base: string;
  context: PartsContext;
}) {
  return (
    <>
      {props.items.map((item, index) => (
        <Part key={index} item={item} base={props.base} context={props.context} />
      ))}
    </>
  );
}

/** The bag of `pluginId` on `element`, or `undefined`. */
export function pluginBag(element: Element, pluginId: string): Json | undefined {
  return element.meta.plugins?.[pluginId];
}

/** One plugin's data section, headed "From <plugin>". */
function PluginSection(props: StudioSectionSlotProps & { entry: PluginSectionEntry }) {
  const { entry, element, node } = props;
  const checked = useMemo(() => checkDataSection(entry.data, node), [entry.data, node]);
  const testId = `plugin-section-${String(entry.data.id ?? entry.pluginId).replace(/[^a-zA-Z0-9_-]+/g, '-')}`;
  if (!checked.ok) {
    return (
      <section aria-label={`From ${entry.pluginName}`} data-testid={testId}>
        <p role="alert" className="text-error text-xs">
          A section from {entry.pluginName} cannot be shown. {checked.message}
        </p>
      </section>
    );
  }
  const section = checked.value;
  const meta = section.where === 'meta';
  const writer = props.setPluginValue;
  const context: PartsContext = {
    project: props.project,
    elementId: element.id,
    facts: props.target,
    root: meta ? (pluginBag(element, entry.pluginId) ?? {}) : element.data,
    node: meta ? null : node,
    change: meta
      ? (pointer, value, options) => {
          if (writer === undefined) return;
          // The kind keeps the change on this thing when another shares its id (ADR 0156 D4).
          const kind = { kind: element.kind };
          if (options?.coalesce === undefined)
            writer(element.id, entry.pluginId, pointer, value, kind);
          else {
            writer(element.id, entry.pluginId, pointer, value, {
              coalesce: options.coalesce,
              ...kind,
            });
          }
        }
      : props.onChange,
    ...(meta && writer === undefined ? { readOnly: true } : {}),
  };
  return (
    <section
      aria-label={`From ${entry.pluginName}`}
      data-testid={testId}
      className="flex flex-col gap-1"
    >
      <p className="text-muted text-xs">From {entry.pluginName}</p>
      <Section
        title={section.title}
        testId={`${testId}-body`}
        {...(section.help === undefined ? {} : { why: section.help })}
      >
        <LayoutParts items={section.items} base="" context={context} />
      </Section>
    </section>
  );
}

/**
 * The plugins' data sections on the element's kind, at the end of its Studio and above Every
 * setting (ADR 0137 D2 `studioSections`): `ElementForm`'s section slot.
 */
export default function PluginSections(
  props: StudioSectionSlotProps & {
    entries: readonly PluginSectionEntry[];
    /** The coded sections (Tier 3, B852), drawn after the data sections. */
    viewEntries?: readonly PluginViewSectionEntry[];
  },
) {
  const { viewEntries, ...rest } = props;
  return (
    // A built-in Studio's common sections do not name the plugins' sections: show them whole.
    <CommonSectionsContext.Provider value={null}>
      {props.entries.length > 0 && (
        <div className="flex flex-col gap-3" data-testid="plugin-sections">
          {props.entries.map((entry) => (
            <PluginSection
              key={`${entry.pluginId}:${String(entry.data.id)}`}
              {...rest}
              entry={entry}
            />
          ))}
        </div>
      )}
      {viewEntries !== undefined && viewEntries.length > 0 && (
        <ViewSections {...rest} entries={viewEntries} />
      )}
    </CommonSectionsContext.Provider>
  );
}
