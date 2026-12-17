import { type Element, type Json, type ResourceLocation, spacesMeet } from '@msm/core';
import type { JsonObject, MaybePromise, TargetFacts } from '@msm/plugin-api';
import { Dialog } from 'radix-ui';
import {
  type FormEvent,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import type { TemplateListItem } from '../../../shared/templates';
import { exactFirst, matchesLocally, useLocalWords } from '../search/local-match';
import { useUiStore } from '../store/ui-store';
import { type ElementTemplate, templateContext, templateElementId } from '../studios/templates';
import { AddMarks, forBedrock } from './bedrock-marks/lazy';
import { Button } from './ui/Button';
import { DialogContent, DialogRoot } from './ui/DialogContent';
import { MoreOptions } from './ui/MoreOptions';
import { choiceRowClass, coverInputClass } from './wizard/choice';

export const fieldClass = 'rounded border border-border bg-bg px-2 py-1';

/** The Add dialog's **My templates** group (ADR 0161 D4; B1460), a lazy chunk. */
const MyTemplatesGroup = lazy(() => import('./templates/MyTemplatesGroup'));
/** **Get more templates…** (ADR 0161 D8; B1461): Get more's Templates, a lazy chunk. */
const GetMoreTemplates = lazy(() => import('./plugins/GetMoreTemplatesDoor'));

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
  /**
   * One of ADR 0143 D17's widths: small (questions; the default), medium (forms), wide (the
   * large one: a picker that lists many things).
   */
  size?: 'small' | 'medium' | 'wide';
  /** The medium width; kept for the dialogs that still pass it. */
  wide?: boolean;
  /** The large width; kept for the dialogs that still pass it. */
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
          size={
            props.large === true || props.size === 'wide'
              ? 'large'
              : (props.size ?? (props.wide === true ? 'medium' : 'small'))
          }
          className="fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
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
 * The id path made from a name in words (ADR 0148 D3): lower case, spaces to `_`, other
 * characters outside an id dropped. "Ruby block" makes `ruby_block`; a name already
 * written as an id stays as it is.
 */
export function idFromName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_.\-/]/g, '');
}

/** The first of `path`, `path_2`, `path_3`, … that `taken` does not hold. */
export function freePath(path: string, taken: (path: string) => boolean): string {
  let free = path;
  for (let number = 2; taken(free); number += 1) free = `${path}_${number}`;
  return free;
}

/** `data` with its shown name (`display_name`) set to `name`, when the template writes one. */
export function withShownName(data: Json, name: string): Json {
  return typeof (data as { display_name?: unknown } | null)?.display_name === 'string'
    ? { ...(data as JsonObject), display_name: name }
    : data;
}

/**
 * Whether a new thing of `kind` may not take `id`: an element of the open mod has it and, with
 * `spacesOf`, their kinds' id spaces meet (ADR 0156 D1: a block state and an item definition may
 * share a name); without `spacesOf`, any element with the id takes it (the rule before ADR 0156).
 */
export function idTaken(
  elements: readonly { readonly id: string; readonly kind: string }[],
  id: string,
  kind: string,
  spacesOf?: (kind: string) => readonly string[],
): boolean {
  return elements.some(
    (element) =>
      element.id === id &&
      (spacesOf === undefined ||
        element.kind === kind ||
        spacesMeet(spacesOf(kind), spacesOf(element.kind))),
  );
}

/** The open mod's elements, for {@link NewElementDialog}'s clash check. */
function useOpenElements(): readonly Element[] {
  const project = useUiStore((state) => state.snapshot?.project);
  return (project?.namespaces ?? []).flatMap((entry) => entry.elements);
}

/**
 * The "Add" template picker: a template (Block model, Item model, Blockstate, …, grouped under
 * category headings, with a filter box) and a name in words (ADR 0148 D3). The id is made from
 * the name ({@link idFromName}, a number added on a clash with an element of the open mod) and,
 * with the namespace, sits under More options, where editing it stops it following the name.
 * The template sets the id prefix or default name, the starting data (its shown name becomes the
 * typed words) and optionally a default namespace (`minecraft` for the tick and load function
 * tags). A namespace the project does not have yet is offered too; More options says that
 * creating the element adds it (the session adds it in the same undo step). Without a template
 * default the namespace is {@link fallbackNamespace}, remembered in the UI store across opens.
 * In a mod made for Bedrock each template says what Bedrock makes of it, and the Java-only ones
 * sit under **Java only** at the bottom (ADR 0160 D3, the lazy `bedrock-marks/` chunk); the
 * first template that goes to Bedrock is chosen once the marks are known, unless the user has
 * chosen one already (ADR 0163 D7).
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
  /**
   * The id spaces of a kind (the session's `registry.idSpacesFor`, ADR 0156 D2): a name used
   * only by a thing whose space does not meet the new thing's stays free. Without it, any name
   * in use is taken.
   */
  spacesOf?(kind: string): readonly string[];
}) {
  const lastNamespace = useUiStore((state) => state.lastNamespace);
  const setLastNamespace = useUiStore((state) => state.setLastNamespace);
  const openElements = useOpenElements();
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
  /** The id as edited under More options, or `null` while it follows the name. */
  const [idEdit, setIdEdit] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const namespaceId = useId();
  const nameId = useId();
  const idFieldId = useId();
  const filterId = useId();
  const [filter, setFilter] = useState('');
  // One of My templates chosen (B1460): Create adds it under the name typed.
  const [mine, setMine] = useState<TemplateListItem | null>(null);
  // Get more templates… open (B1461); My templates is read again as it opens and closes.
  const [getMore, setGetMore] = useState(false);
  const [adding, setAdding] = useState(false);
  // Re-reads the filter once the plugins' word groups are loaded.
  useLocalWords();
  const visible = filterTemplates(props.templates, filter);
  const bedrock = forBedrock(useUiStore((state) => state.snapshot?.project?.settings));

  const fixed = mine === null && template?.fixedName === true;
  const typed = (fixed ? (template?.defaultName ?? '') : name).trim();
  const madePath = idFromName(typed);
  const idOf = (path: string): string | null => {
    if (template === undefined) return null;
    try {
      return templateElementId(template, namespace, path);
    } catch {
      return null;
    }
  };
  // A template's own default name (`en_us`, `tick`) names one file: never numbered.
  const autoPath =
    fixed || typed === template?.defaultName
      ? madePath
      : freePath(madePath, (path) =>
          idTaken(openElements, idOf(path) ?? '', template?.kind ?? '', props.spacesOf),
        );
  const path = fixed ? autoPath : (idEdit ?? autoPath);

  /** Whether the user has chosen a template (the Bedrock choice then changes nothing). */
  const chosenByUser = useRef(false);
  const choose = (next: ElementTemplate, byUser = true): void => {
    if (byUser) chosenByUser.current = true;
    if (next.defaultName !== undefined) {
      setName(next.defaultName);
      setIdEdit(null);
    } else if (template?.defaultName !== undefined && name === template.defaultName) {
      setName('');
      setIdEdit(null);
    }
    if (next.defaultNamespace !== undefined) setNamespace(next.defaultNamespace);
    else if (template?.defaultNamespace !== undefined && namespace === template.defaultNamespace) {
      // The namespace is still the template's own: leave it for the usual default.
      setNamespace(firstNamespace);
    }
    setTemplateId(next.id);
    setMine(null);
    setError(null);
  };

  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  const firstOf = useRef({ templates: props.templates, target: props.target });
  firstOf.current = { templates: props.templates, target: props.target };
  useEffect(() => {
    if (!bedrock) return;
    let live = true;
    const { templates, target } = firstOf.current;
    import('./bedrock-marks/preselect')
      .then((module) => module.firstForBedrock(templates, target))
      .then(
        (id) => {
          const next = templates.find((entry) => entry.id === id);
          if (live && !chosenByUser.current && next !== undefined) chooseRef.current(next, false);
        },
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, [bedrock]);

  const preview = idOf(path) ?? '';
  const view = (
    groups: [string, ElementTemplate[]][],
    badge?: (id: string) => ReactNode,
  ): ReactNode =>
    groups.map(([category, entries]) => {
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
                  checked={mine === null && entry.id === templateId}
                  onChange={() => choose(entry)}
                />
                <span className="flex min-w-0 flex-col">
                  {/* A long title breaks between words; a word longer than the card breaks too. */}
                  <span className="font-medium break-words">{templateTitle(entry)}</span>
                  <span className="text-muted text-sm [overflow-wrap:anywhere]">
                    {entry.description}
                  </span>
                  {badge?.(entry.id)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      );
    });

  return (
    <Modal
      title="Add to your mod"
      error={error}
      size="wide"
      testId="new-element-dialog"
      submitLabel="Create"
      busy={adding}
      onCancel={props.onCancel}
      onSubmit={() => {
        if (mine !== null) {
          setAdding(true);
          void import('./templates/MyTemplatesGroup')
            .then(({ addChosen }) => addChosen(mine, name, namespace, props.namespaces))
            .then(props.onCancel, (problem: Error) => {
              setAdding(false);
              setError(problem.message);
            });
          return;
        }
        let id: ResourceLocation;
        let data: MaybePromise<Json>;
        try {
          if (template === undefined) throw new Error('Choose what to create.');
          if (path === '') {
            throw new Error('Enter a name, for example "Ruby block".');
          }
          id = templateElementId(template, namespace, path);
          data = template.data(
            templateContext(id, props.namespaces, props.kindDefault(template.kind), props.target),
          );
        } catch (error) {
          setError(error instanceof Error ? error.message : String(error));
          return;
        }
        const chosen = template;
        // The words typed become the thing's shown name, as the Creator's flows write it.
        const shown = !fixed && typed !== '' && typed !== madePath ? typed : null;
        const submit = (value: Json): void =>
          attempt(() => {
            props.onSubmit({
              id,
              kind: chosen.kind,
              data: shown === null ? value : withShownName(value, shown),
            });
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
          if (
            mine === null &&
            first !== undefined &&
            !shown.some((entry) => entry.id === templateId)
          ) {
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
          <Suspense fallback={null}>
            {getMore && (
              <GetMoreTemplates
                onClose={() => setGetMore(false)}
                onAddToMod={(record) => {
                  setMine({ ...record, recall: null });
                  setGetMore(false);
                }}
              />
            )}
            <MyTemplatesGroup
              key={String(getMore)}
              filter={filter}
              fuzzy={matchesLocally}
              rowClass={choiceRowClass}
              inputClass={coverInputClass}
              chosen={mine}
              onChoose={(entry) => {
                chosenByUser.current = true;
                setMine(entry);
              }}
            />
          </Suspense>
          {bedrock ? (
            <Suspense fallback={view(templateGroups(visible))}>
              <AddMarks
                templates={props.templates}
                target={props.target}
                visible={visible}
                view={view}
              />
            </Suspense>
          ) : (
            view(templateGroups(visible))
          )}
        </div>
      </fieldset>
      <div>
        <Button data-testid="new-element-get-more-templates" onClick={() => setGetMore(true)}>
          Get more templates…
        </Button>
      </div>
      <label htmlFor={nameId}>Name</label>
      <input
        id={nameId}
        data-testid="new-element-name"
        className={`${fieldClass} max-w-[640px]`}
        value={fixed ? (template?.defaultName ?? '') : name}
        disabled={fixed}
        placeholder="Ruby block"
        onChange={(event) => setName(event.target.value)}
      />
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
        {isNewNamespace && (
          <p
            id={newNamespaceId}
            className="text-sm text-warning"
            data-testid="new-element-new-namespace"
          >
            This adds a new part to your mod.
          </p>
        )}
        <label htmlFor={idFieldId}>Id</label>
        <input
          id={idFieldId}
          data-testid="new-element-id-field"
          className={`${fieldClass} max-w-[640px] font-mono`}
          value={path}
          disabled={fixed}
          spellCheck={false}
          onChange={(event) => setIdEdit(event.target.value)}
        />
        {preview !== '' && (
          <p className="text-muted text-sm" data-testid="new-element-id">
            Creates <code className="font-mono">{preview}</code>
          </p>
        )}
      </MoreOptions>
    </Modal>
  );
}
