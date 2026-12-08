import type { Json, ResourceLocation } from '@msm/core';
import type { MaybePromise, TargetFacts } from '@msm/plugin-api';
import { Dialog } from 'radix-ui';
import { type FormEvent, type ReactNode, useId, useState } from 'react';
import { exactFirst, matchesLocally, useLocalWords } from '../search/local-match';
import { useUiStore } from '../store/ui-store';
import { type ElementTemplate, templateContext, templateElementId } from '../studios/templates';
import { Button } from './ui/Button';
import { DialogContent, DialogRoot } from './ui/DialogContent';
import { MoreOptions } from './ui/MoreOptions';
import { choiceRowClass, coverInputClass } from './wizard/choice';

export const fieldClass = 'rounded border border-border bg-bg px-2 py-1';

export function Modal(props: {
  title: string;
  error: string | null;
  onCancel(): void;
  onSubmit(): void;
  children: ReactNode;
  /** The submit button's text; default "Add". */
  submitLabel?: string;
  /** Disables the submit button. */
  busy?: boolean;
  testId?: string;
  /** Wider content for pickers. */
  wide?: boolean;
  /** A large dialog (ADR 0143 D17): a picker that lists many things. */
  large?: boolean;
}) {
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    props.onSubmit();
  };

  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open) props.onCancel();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <DialogContent
          aria-describedby={undefined}
          data-testid={props.testId}
          {...(props.large === true ? { size: 'large' as const } : {})}
          className={`fixed top-1/2 left-1/2 z-50 max-h-[90vh] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg ${props.large === true ? '' : props.wide === true ? 'w-[min(94vw,560px)]' : 'w-[min(90vw,380px)]'}`}
        >
          <form onSubmit={submit} className="flex flex-col gap-1.5">
            <Dialog.Title className="mb-1.5 text-base font-semibold">{props.title}</Dialog.Title>
            {props.children}
            {props.error !== null && (
              <p className="whitespace-pre-line text-error" role="alert">
                {props.error}
              </p>
            )}
            <div className="mt-2 flex gap-1.5">
              <Button
                type="submit"
                disabled={props.busy === true}
                data-testid={props.testId === undefined ? undefined : `${props.testId}-submit`}
              >
                {props.submitLabel ?? 'Add'}
              </Button>
              <Dialog.Close asChild>
                <Button>Cancel</Button>
              </Dialog.Close>
            </div>
          </form>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

export function attempt(action: () => void, setError: (error: string | null) => void): void {
  try {
    action();
  } catch (error) {
    setError(error instanceof Error ? error.message : String(error));
  }
}

/** Asks for a namespace name. */
export function NewNamespaceDialog(props: { onCancel(): void; onSubmit(name: string): void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  return (
    <Modal
      title="Add namespace"
      error={error}
      onCancel={props.onCancel}
      onSubmit={() => attempt(() => props.onSubmit(name.trim()), setError)}
    >
      <label htmlFor={inputId}>Name</label>
      <input
        id={inputId}
        className={fieldClass}
        value={name}
        placeholder="my_mod"
        onChange={(event) => setName(event.target.value)}
      />
    </Modal>
  );
}

/** What {@link NewElementDialog} submits. */
export interface NewElementInput {
  id: ResourceLocation;
  kind: string;
  data: Json;
}

/**
 * The namespace a template without its own default starts in: the one the last element was
 * created in when the project has it, else the first namespace other than `minecraft` (which
 * sorts first once the load or tick tag adds it), else the first.
 */
export function fallbackNamespace(namespaces: readonly string[], last: string | null): string {
  if (last !== null && namespaces.includes(last)) return last;
  return namespaces.find((entry) => entry !== 'minecraft') ?? namespaces[0] ?? '';
}

/** What the template filter reads of a template. */
function templateTexts(template: ElementTemplate): string[] {
  return [template.title, template.description, template.category, template.kind, template.id];
}

/** The old exact match: the texts together contain every word of the filter (case-insensitive). */
function templateMatchesExactly(template: ElementTemplate, filter: string): boolean {
  const haystack = templateTexts(template).join(' ').toLowerCase();
  return filter
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '')
    .every((word) => haystack.includes(word));
}

/**
 * Whether a template matches the picker's filter text: its title, description, category,
 * kind or id contains every word of it (case-insensitive), or the search's text matching finds
 * every word in them (spellings, stems, word groups, one or two wrong letters; B668).
 */
export function templateMatches(template: ElementTemplate, filter: string): boolean {
  return (
    templateMatchesExactly(template, filter) || matchesLocally(filter, templateTexts(template))
  );
}

/**
 * The templates the filter shows: the exact matches first, in their order, then the ones only
 * the search's text matching finds (B668).
 */
export function filterTemplates(
  templates: readonly ElementTemplate[],
  filter: string,
): ElementTemplate[] {
  return exactFirst(
    templates,
    filter,
    (template) => templateMatchesExactly(template, filter),
    templateTexts,
  );
}

/**
 * A template's title in plain words (ADR 0143 D16): a fallback template titled by its kind's id
 * (`minecraft:tag/point_of_interest_type`) reads "Point of interest type tag".
 */
export function templateTitle(template: Pick<ElementTemplate, 'title'>): string {
  const id = /^[a-z0-9_.-]+:([a-z0-9_./-]+)$/.exec(template.title);
  if (id === null) return template.title;
  const parts = (id[1] as string).split('/');
  const tag = parts[0] === 'tag' && parts.length > 1;
  const words = `${(parts.at(-1) ?? '').replace(/_/g, ' ')}${tag ? ' tag' : ''}`.trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A category as a `data-testid` suffix: lower case, other characters as `-`. */
export function categorySlug(category: string): string {
  return category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Templates grouped by `category`, groups in order of first appearance. */
export function templateGroups(
  templates: readonly ElementTemplate[],
): [string, ElementTemplate[]][] {
  const groups = new Map<string, ElementTemplate[]>();
  for (const template of templates) {
    const list = groups.get(template.category) ?? [];
    list.push(template);
    groups.set(template.category, list);
  }
  return [...groups];
}

/**
 * The "New element" template picker: a template (Block model, Item model, Blockstate, …,
 * grouped under category headings, with a filter box), a
 * namespace and a name. The template sets the id prefix or default name, the starting data
 * and optionally a default namespace (`minecraft` for the tick and load function tags). A
 * namespace the project does not have yet is offered too; the dialog says that creating the
 * element adds it (the session adds it in the same undo step). Without a template default the
 * namespace is {@link fallbackNamespace}, remembered in the UI store across opens.
 */
export function NewElementDialog(props: {
  namespaces: readonly string[];
  templates: readonly ElementTemplate[];
  /** The `defaultData` of a kind, for templates that start from it. */
  kindDefault(kind: string): Json | undefined;
  /** The facts of the open project's target, passed to `template.data`. */
  target: TargetFacts;
  onCancel(): void;
  onSubmit(input: NewElementInput): void;
}) {
  const lastNamespace = useUiStore((state) => state.lastNamespace);
  const setLastNamespace = useUiStore((state) => state.setLastNamespace);
  const firstNamespace = fallbackNamespace(props.namespaces, lastNamespace);
  const [namespace, setNamespace] = useState(
    props.templates[0]?.defaultNamespace ?? firstNamespace,
  );
  const [templateId, setTemplateId] = useState(props.templates[0]?.id ?? '');
  const template = props.templates.find((entry) => entry.id === templateId);
  const isNewNamespace = namespace !== '' && !props.namespaces.includes(namespace);
  const namespaceOptions = isNewNamespace ? [...props.namespaces, namespace] : props.namespaces;
  const newNamespaceId = useId();
  const [name, setName] = useState(template?.defaultName ?? '');
  const [error, setError] = useState<string | null>(null);
  const namespaceId = useId();
  const nameId = useId();
  const nameHintId = useId();
  const filterId = useId();
  const [filter, setFilter] = useState('');
  // Re-reads the filter once the plugins' word groups are loaded.
  useLocalWords();
  const visible = filterTemplates(props.templates, filter);

  const choose = (next: ElementTemplate): void => {
    if (next.defaultName !== undefined) setName(next.defaultName);
    else if (template?.defaultName !== undefined && name === template.defaultName) setName('');
    if (next.defaultNamespace !== undefined) setNamespace(next.defaultNamespace);
    else if (template?.defaultNamespace !== undefined && namespace === template.defaultNamespace) {
      // The namespace is still the template's own: leave it for the usual default.
      setNamespace(firstNamespace);
    }
    setTemplateId(next.id);
    setError(null);
  };

  let preview = '';
  if (template !== undefined) {
    try {
      preview = templateElementId(template, namespace, name);
    } catch {
      preview = '';
    }
  }

  return (
    <Modal
      title="New element"
      error={error}
      large
      testId="new-element-dialog"
      submitLabel={isNewNamespace ? 'Add namespace and create' : 'Create'}
      onCancel={props.onCancel}
      onSubmit={() => {
        let id: ResourceLocation;
        let data: MaybePromise<Json>;
        try {
          if (template === undefined) throw new Error('Choose what to create.');
          id = templateElementId(template, namespace, name);
          data = template.data(
            templateContext(id, props.namespaces, props.kindDefault(template.kind), props.target),
          );
        } catch (error) {
          setError(error instanceof Error ? error.message : String(error));
          return;
        }
        const chosen = template;
        const submit = (value: Json): void =>
          attempt(() => {
            props.onSubmit({ id, kind: chosen.kind, data: value });
            if (chosen.defaultNamespace === undefined) setLastNamespace(namespace);
          }, setError);
        // Built-in templates answer at once; a third-party plugin's resolves through its
        // sandboxed worker (ADR 0035 D3).
        if (data instanceof Promise) {
          data.then(submit, (error: unknown) =>
            setError(
              `The template "${chosen.id}" failed: ${error instanceof Error ? error.message : String(error)}`,
            ),
          );
        } else {
          submit(data);
        }
      }}
    >
      <label htmlFor={filterId}>Find a template</label>
      <input
        id={filterId}
        type="search"
        data-testid="new-element-filter"
        className={fieldClass}
        value={filter}
        placeholder="Recipe, loot, tag, model…"
        spellCheck={false}
        onChange={(event) => {
          const next = event.target.value;
          setFilter(next);
          const shown = filterTemplates(props.templates, next);
          const first = shown[0];
          if (first !== undefined && !shown.some((entry) => entry.id === templateId)) {
            choose(first);
          }
        }}
      />
      <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0" data-testid="kind-picker">
        <legend className="mb-1 p-0">
          Template{' '}
          <span className="text-muted text-sm" aria-live="polite" data-testid="new-element-count">
            {visible.length === props.templates.length
              ? `(${props.templates.length})`
              : `(${visible.length} of ${props.templates.length})`}
          </span>
        </legend>
        <div className="flex max-h-[50vh] min-w-0 flex-col gap-3 overflow-y-auto pr-1">
          {visible.length === 0 && (
            <p className="text-muted text-sm" data-testid="new-element-no-match">
              No template matches "{filter.trim()}".
            </p>
          )}
          {templateGroups(visible).map(([category, entries]) => {
            return (
              <fieldset
                key={category}
                data-testid={`template-group-${categorySlug(category)}`}
                className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0"
              >
                <legend className="mb-1 p-0 font-semibold text-base">{category}</legend>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2">
                  {entries.map((entry) => (
                    <label key={entry.id} className={choiceRowClass}>
                      <input
                        type="radio"
                        name="template"
                        value={entry.id}
                        className={coverInputClass}
                        data-testid={`template-${entry.id}`}
                        checked={entry.id === templateId}
                        onChange={() => choose(entry)}
                      />
                      <span className="flex min-w-0 flex-col">
                        <span className="font-medium [overflow-wrap:anywhere]">
                          {templateTitle(entry)}
                        </span>
                        <span className="text-muted text-sm [overflow-wrap:anywhere]">
                          {entry.description}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </div>
      </fieldset>
      <label htmlFor={nameId}>Name</label>
      <input
        id={nameId}
        data-testid="new-element-name"
        aria-describedby={nameHintId}
        className={`${fieldClass} max-w-[640px]`}
        value={template?.fixedName === true ? (template.defaultName ?? '') : name}
        disabled={template?.fixedName === true}
        placeholder="ruby_block"
        spellCheck={false}
        onChange={(event) => setName(event.target.value)}
      />
      <p id={nameHintId} className="text-muted text-sm">
        Lower-case letters, digits, "_", "-", "." and "/".
      </p>
      {isNewNamespace && (
        <p
          id={newNamespaceId}
          className="text-sm text-warning"
          data-testid="new-element-new-namespace"
        >
          The project has no namespace "{namespace}" yet; creating this element adds it.
        </p>
      )}
      <MoreOptions storageKey="new-element">
        <label htmlFor={namespaceId}>Namespace</label>
        <select
          id={namespaceId}
          data-testid="new-element-namespace"
          aria-describedby={isNewNamespace ? newNamespaceId : undefined}
          className={`${fieldClass} max-w-[640px]`}
          value={namespace}
          onChange={(event) => setNamespace(event.target.value)}
        >
          {namespaceOptions.map((entry) => (
            <option key={entry} value={entry}>
              {props.namespaces.includes(entry) ? entry : `${entry} (new)`}
            </option>
          ))}
        </select>
        {preview !== '' && (
          <p className="text-muted text-sm" data-testid="new-element-id">
            Creates <code className="font-mono">{preview}</code>
          </p>
        )}
      </MoreOptions>
    </Modal>
  );
}
