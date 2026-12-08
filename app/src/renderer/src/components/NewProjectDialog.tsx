/**
 * The "New project" dialog (ADR 0020; wizards ADR 0040): the project starters the registered
 * plugins contribute, grouped by category with layer badges. A starter without parameters
 * creates in one step; a starter with parameters continues as a wizard ({@link StarterWizard}):
 * one step per parameter group, then "Choose folder and create" with the target select.
 * Creating hands the choice to the host, which asks for an empty folder and creates the
 * project there.
 *
 * The host may add the showcase strip **See what you can make** above the starter list (ADR
 * 0118 D1, D10; B569): its **Make this** selects the card's flow starter and goes on to its
 * wizard. Test id `new-project-showcase`.
 *
 * @packageDocumentation
 */

import type { Json, OutputLayer, ProjectStarter, TargetFacts } from '@msm/plugin-api';
import { Dialog } from 'radix-ui';
import {
  type FormEvent,
  Fragment,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  storeBodyClass,
  storeCardClass,
  storePictureClass,
  storeSentenceClass,
} from './home/gallery/card-style';
import { Button } from './ui/Button';
import { CardGrid } from './ui/CardGrid';
import { DialogContent, DialogRoot } from './ui/DialogContent';
import { cardsWidth } from './ui/layout';
import { MoreOptions } from './ui/MoreOptions';
import { choiceClass, coverInputClass, dialogCards, useWindowWidth } from './wizard/choice';
import LookPicture from './wizard/LookPicture';
import { StarterWizard, TargetSelect } from './wizard/StarterWizard';
import {
  CHOOSE_STARTER_TITLE,
  CREATE_STEP_TITLE,
  defaultRawValues,
  hasParameters,
  pickTargetId,
  type RawValues,
  targetsFor,
  toValues,
  wizardSteps,
} from './wizard/wizard-model';

/** What {@link NewProjectDialogProps.onCreate} receives. */
export interface NewProjectRequest {
  /** The chosen starter's id, or `null` for the host's blank project. */
  starterId: string | null;
  /**
   * The project folder, or `null` when the host still has to ask for one. This dialog always
   * passes `null`: the host opens the folder picker after it closes.
   */
  folder: string | null;
  /** The chosen target's id (`defaultTargetId` when no targets were offered). */
  targetId: string;
  /** `BundleContext.values`: every declared parameter, defaults filled in; `{}` without parameters. */
  values: Record<string, Json>;
}

/** Props of {@link NewProjectDialog}. */
export interface NewProjectDialogProps {
  /** The starters to offer (`session.library.starters`: already limited to registered kinds). */
  starters: readonly ProjectStarter[];
  /**
   * The targets a new project can use (B160 passes `session.availableTargets`). Without
   * targets the dialog shows no target select. Default none.
   */
  targets?: readonly TargetFacts[];
  /** The target preselected in the select (never a snapshot by policy); default the first release target. */
  defaultTargetId?: string;
  onCancel(): void;
  /**
   * Creates the project with the chosen starter, target and wizard values. When absent the
   * dialog calls {@link onSubmit} instead (the wizard values are then dropped, so a wizard
   * starter builds with its defaults).
   */
  onCreate?(request: NewProjectRequest): void;
  /** The chosen starter, or `null` for a blank project without a starter (before `onCreate`). */
  onSubmit?(starter: ProjectStarter | null): void;
  /**
   * Opens the Creator in the open project instead (ADR 0043 D3); the list then ends with
   * "or Create something with the Creator" (`new-project-open-creator`). Hidden when absent.
   */
  onOpenCreator?(): void;
  /**
   * The showcase strip above the starter list (ADR 0118 D1). `choose` selects the first of the
   * flow starters it is given that the list offers and goes on to its wizard.
   */
  renderShowcase?(choose: (flowIds: readonly string[]) => void): ReactNode;
  /** Flow starters to choose at once when the dialog opens (as `choose`), e.g. from a card. */
  startWith?: readonly string[];
}

/** The id of the host's own blank entry, offered when no plugin contributes a blank starter. */
export const HOST_BLANK_ID = 'blank';

/** Headings of the starter categories, in display order. */
export const STARTER_GROUPS: readonly { category: ProjectStarter['category']; title: string }[] = [
  { category: 'blank', title: 'Blank' },
  { category: 'pack', title: 'Packs' },
  { category: 'content', title: 'Themed content' },
];

/** The badge text of an output layer. */
export function layerLabel(layer: OutputLayer): string {
  switch (layer) {
    case 'resourcepack':
      return 'Resource pack';
    case 'datapack':
      return 'Data pack';
    default:
      return 'Mod';
  }
}

/** One option of the list: a plugin starter, or the host's blank entry (`starter: null`). */
interface StarterOption {
  id: string;
  title: string;
  description: string;
  category: ProjectStarter['category'];
  layers: readonly OutputLayer[];
  starter: ProjectStarter | null;
}

/**
 * The options in display order: the starters by category, with a host "Blank project" entry
 * first when no starter is in the `blank` category.
 */
export function starterOptions(starters: readonly ProjectStarter[]): StarterOption[] {
  const options: StarterOption[] = starters.map((starter) => ({
    id: starter.id,
    title: starter.title,
    description: starter.description,
    category: starter.category,
    layers: starter.layers,
    starter,
  }));
  if (!starters.some((starter) => starter.category === 'blank')) {
    options.unshift({
      id: HOST_BLANK_ID,
      title: 'Blank project',
      description: 'A namespace and its pack.mcmeta, nothing else.',
      category: 'blank',
      layers: [],
      starter: null,
    });
  }
  const order = STARTER_GROUPS.map((group) => group.category);
  return options
    .map((option, index) => ({ option, index }))
    .sort(
      (a, b) =>
        order.indexOf(a.option.category) - order.indexOf(b.option.category) || a.index - b.index,
    )
    .map((entry) => entry.option);
}

/** Lists the project starters, runs a starter's wizard, then hands the choice to the host. */
export function NewProjectDialog(props: NewProjectDialogProps) {
  const options = starterOptions(props.starters);
  const targets = props.targets ?? [];
  const [selectedId, setSelectedId] = useState(options[0]?.id ?? HOST_BLANK_ID);
  const [stage, setStage] = useState<'list' | 'wizard'>('list');
  const [valuesByStarter, setValuesByStarter] = useState<Record<string, RawValues>>({});
  const [targetId, setTargetId] = useState(pickTargetId(targets, props.defaultTargetId ?? ''));
  const selected = options.find((option) => option.id === selectedId);
  const starter = selected?.starter ?? null;
  const wizard = hasParameters(starter);
  const values = valuesByStarter[selectedId] ?? defaultRawValues(starter?.parameters);
  const offered = targetsFor(starter, targets);
  const hintId = useId();
  const total = 1 + wizardSteps(starter?.parameters).length + (wizard ? 1 : 0);

  /** Selects the first offered starter of `flowIds`; one with questions goes on to the wizard. */
  const choose = (flowIds: readonly string[]): void => {
    const option = flowIds
      .map((id) => options.find((entry) => entry.id === id))
      .find((entry) => entry !== undefined);
    if (option === undefined) return;
    setSelectedId(option.id);
    if (hasParameters(option.starter)) setStage('wizard');
  };
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  const startWith = props.startWith;
  useEffect(() => {
    if (startWith !== undefined) chooseRef.current(startWith);
  }, [startWith]);

  const create = (): void => {
    const request: NewProjectRequest = {
      starterId: starter?.id ?? null,
      folder: null,
      targetId: pickTargetId(offered, targetId),
      values: toValues(starter?.parameters, values),
    };
    if (props.onCreate !== undefined) props.onCreate(request);
    else props.onSubmit?.(starter);
  };

  const submitList = (event: FormEvent): void => {
    event.preventDefault();
    if (wizard) setStage('wizard');
    else create();
  };

  // The showcase shows one row of whole cards until "Show all" (ADR 0143 D2, D17).
  const showcase = useRef<HTMLDivElement | null>(null);
  const [allClips, setAllClips] = useState(false);
  const [clips, setClips] = useState({ shown: 0, total: 0 });
  useLayoutEffect(() => {
    const host = showcase.current;
    if (host === null) return;
    const apply = (): void => {
      const next = showFirstRow(host, allClips);
      setClips((before) =>
        before.shown === next.shown && before.total === next.total ? before : next,
      );
    };
    apply();
    // The showcase draws its cards after this dialog does, and the window may be resized.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(apply);
    observer.observe(host);
    return () => observer.disconnect();
  }, [allClips, stage]);
  const perRow = dialogCards(useWindowWidth());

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
          data-testid="new-project-dialog"
          size={stage === 'wizard' && wizard ? 'medium' : 'large'}
          className={`fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col overflow-auto rounded-lg border border-border bg-panel p-4 text-text shadow-lg`}
        >
          <Dialog.Title className="mb-2 font-semibold text-xl">New project</Dialog.Title>
          {stage === 'wizard' && starter !== null && wizard ? (
            <StarterWizard
              starter={starter}
              targets={targets}
              targetId={targetId}
              onTargetChange={setTargetId}
              values={values}
              onValuesChange={(next) =>
                setValuesByStarter((all) => ({ ...all, [selectedId]: next }))
              }
              firstStep={2}
              onBack={() => setStage('list')}
              onCancel={props.onCancel}
              onCreate={create}
              createTestId="new-project-dialog-submit"
            />
          ) : (
            <form onSubmit={submitList} className="flex min-h-0 flex-col gap-3">
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div
                  className="mx-auto flex max-w-full flex-col gap-3"
                  style={{ width: cardsWidth(perRow) }}
                >
                  {props.renderShowcase !== undefined && (
                    <div className="flex flex-col gap-2">
                      <div ref={showcase} data-testid="new-project-showcase">
                        {props.renderShowcase(choose)}
                      </div>
                      {(allClips || clips.shown < clips.total) && (
                        <Button
                          className="self-end"
                          data-testid="new-project-showcase-all"
                          onClick={() => setAllClips((all) => !all)}
                        >
                          {allClips ? 'Show fewer' : `Show all ${clips.total}`}
                        </Button>
                      )}
                    </div>
                  )}
                  {total > 1 && (
                    <p className="text-muted text-sm" data-testid="wizard-progress">
                      Step 1 of {total}
                    </p>
                  )}
                  <p id={hintId} className="max-w-[72ch] text-muted text-sm">
                    {wizard
                      ? `${CHOOSE_STARTER_TITLE}. This one asks a few questions next, then you choose an empty folder; its name becomes the project's namespace.`
                      : "Pick a starting point. Next you choose an empty folder; its name becomes the project's namespace."}
                  </p>
                  <div
                    role="radiogroup"
                    aria-label="Starter"
                    aria-describedby={hintId}
                    className="flex flex-col gap-4"
                    data-testid="starter-picker"
                  >
                    <div className="flex flex-col gap-4" data-testid="wizard-step-1">
                      {STARTER_GROUPS.map((group) => {
                        const entries = options.filter(
                          (option) => option.category === group.category,
                        );
                        if (entries.length === 0) return null;
                        return (
                          <fieldset
                            key={group.category}
                            data-testid={`starter-group-${group.category}`}
                            className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
                          >
                            <legend className="mb-2 p-0 font-semibold text-lg">
                              {group.title}
                            </legend>
                            <CardGrid rows="all" cards={perRow} label={group.title}>
                              {entries.map((option) => (
                                <li key={option.id} className="flex">
                                  <StarterCard
                                    option={option}
                                    checked={option.id === selectedId}
                                    onChoose={() => setSelectedId(option.id)}
                                  />
                                </li>
                              ))}
                            </CardGrid>
                          </fieldset>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-3 border-border border-t bg-panel pt-3">
                {!wizard && (
                  <TargetSelect
                    targets={offered}
                    targetId={pickTargetId(offered, targetId)}
                    onChange={setTargetId}
                  />
                )}
                {props.onOpenCreator !== undefined && (
                  <button
                    type="button"
                    data-testid="new-project-open-creator"
                    className="min-h-7 cursor-pointer text-accent text-sm underline-offset-2 hover:underline"
                    onClick={props.onOpenCreator}
                  >
                    or Create something with the Creator
                  </button>
                )}
                <span className="ml-auto flex gap-2">
                  {wizard ? (
                    <Button type="submit" data-testid="wizard-next">
                      Next
                    </Button>
                  ) : (
                    <Button type="submit" data-testid="new-project-dialog-submit">
                      {CREATE_STEP_TITLE}
                    </Button>
                  )}
                  <Dialog.Close asChild>
                    <Button>Cancel</Button>
                  </Dialog.Close>
                </span>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

/**
 * Shows only the first row of the showcase's cards, or all of them (ADR 0143 D2: whole cards, no
 * sideways strip); returns how many show and how many there are.
 */
function showFirstRow(host: HTMLElement | null, all: boolean): { shown: number; total: number } {
  const items = Array.from(host?.querySelector('ul')?.children ?? []) as HTMLElement[];
  for (const item of items) item.hidden = false;
  const top = items[0]?.offsetTop ?? 0;
  let shown = 0;
  for (const item of items) {
    item.hidden = !all && item.offsetTop > top;
    if (!item.hidden) shown += 1;
  }
  return { shown, total: items.length };
}

/** What a starter makes, as the card's facts line: its packs and whether it asks questions. */
export function starterFacts(
  option: Pick<StarterOption, 'layers' | 'starter'>,
): { id: string; text: string }[] {
  return [
    ...option.layers.map((layer) => ({ id: `layer-${layer}`, text: layerLabel(layer) })),
    ...(hasParameters(option.starter) ? [{ id: 'wizard', text: 'Asks a few questions' }] : []),
  ];
}

/** One starter as a card (ADR 0143 D5): its picture, title, sentence and facts; a radio. */
function StarterCard(props: { option: StarterOption; checked: boolean; onChoose(): void }) {
  const { option } = props;
  return (
    <label
      className={`${storeCardClass} ${choiceClass} w-full`}
      title={option.description}
      data-testid={`starter-card-${option.id}`}
    >
      <input
        type="radio"
        name="starter"
        value={option.id}
        className={coverInputClass}
        data-testid={`starter-${option.id}`}
        checked={props.checked}
        onChange={props.onChoose}
      />
      <span className={storePictureClass}>
        <LookPicture flowId={option.id} />
      </span>
      <span className={storeBodyClass}>
        <span className="line-clamp-2 font-semibold text-lg">{option.title}</span>
        <span className={storeSentenceClass}>{option.description}</span>
        <span className="text-muted text-xs">
          {starterFacts(option).map((fact, index) => (
            <Fragment key={fact.id}>
              {index > 0 && ' · '}
              <span data-testid={`starter-${option.id}-${fact.id}`}>{fact.text}</span>
            </Fragment>
          ))}
        </span>
      </span>
    </label>
  );
}

// Very easy: a name only (ADR 0083 D6) -----------------------------------------------------

/** The characters a folder name cannot hold on Windows, macOS or Linux, and control characters. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it rejects.
const BAD_FOLDER_CHARACTERS = /[<>:"/\\|?*\u0000-\u001f]/;

/** Why `name` cannot be a mod's folder name, or `null` when it can. */
export function modNameError(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed === '') return 'Type a name for your mod.';
  if (trimmed.length > 60) return 'Use a shorter name (at most 60 letters).';
  if (BAD_FOLDER_CHARACTERS.test(trimmed)) {
    return 'Leave out these characters: < > : " / \\ | ? *';
  }
  if (/^\.+$/.test(trimmed) || trimmed.endsWith('.')) return 'Do not end the name with a dot.';
  return null;
}

/** The folder a mod named `name` goes in: `<parent>/<name>`, with the parent's separator. */
export function modFolder(parent: string, name: string): string {
  const separator = parent.includes('\\') && !parent.includes('/') ? '\\' : '/';
  const base = parent.endsWith(separator) ? parent.slice(0, -1) : parent;
  return `${base}${separator}${name.trim()}`;
}

/** Props of {@link NewModDialog}. */
export interface NewModDialogProps {
  /** Where new mods go (`<Documents>/MCSuperMods`, or the last folder used). */
  parent: string;
  /** The name to start with (a showcase card's, "Elm Mod"); default empty. */
  initialName?: string;
  /** Asks for another parent folder; resolves with it, or `null` when cancelled. */
  onChangeFolder?(): Promise<string | null>;
  /**
   * More options' **Use a folder of my own…** (ADR 0130 D3): a blank mod in an empty folder the
   * user picks, named after the folder. Hidden when absent.
   */
  onChooseFolder?(): void;
  onCancel(): void;
  /** Creates the mod in `folder`; rejects or resolves with an error message to show. */
  onCreate(folder: string, name: string): Promise<string | null>;
}

/**
 * "New" (ADR 0083 D6, ADR 0130 D5): asks only for a name and creates the mod in
 * `<parent>/<name>`, with a "Change folder" link. The namespace comes from the name, the target
 * is the default one. Its More options offers a folder of the user's own instead.
 */
export function NewModDialog(props: NewModDialogProps) {
  const [name, setName] = useState(props.initialName ?? '');
  const [parent, setParent] = useState(props.parent);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameId = useId();

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const problem = modNameError(name);
    if (problem !== null) {
      setError(problem);
      return;
    }
    setBusy(true);
    props.onCreate(modFolder(parent, name), name.trim()).then(
      (message) => {
        setBusy(false);
        setError(message);
      },
      (failure: unknown) => {
        setBusy(false);
        setError(failure instanceof Error ? failure.message : String(failure));
      },
    );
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
          data-testid="new-mod-dialog"
          className="fixed top-1/2 left-1/2 z-50 w-[min(90vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <form onSubmit={submit} className="flex flex-col gap-2">
            <Dialog.Title className="font-semibold text-base">Start a new mod</Dialog.Title>
            <label htmlFor={nameId} className="text-sm">
              What is your mod called?
            </label>
            <input
              id={nameId}
              data-testid="new-mod-name"
              className="rounded border border-border bg-bg px-2 py-1"
              placeholder="Ruby mod"
              // biome-ignore lint/a11y/noAutofocus: the dialog asks one thing; typing starts at once.
              autoFocus
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
            <p className="text-muted text-xs" data-testid="new-mod-folder">
              It is saved in {name.trim() === '' ? parent : modFolder(parent, name)}
            </p>
            {props.onChangeFolder !== undefined && (
              <button
                type="button"
                data-testid="new-mod-change-folder"
                className="self-start cursor-pointer text-accent text-xs underline-offset-2 hover:underline"
                onClick={() => {
                  props.onChangeFolder?.().then(
                    (picked) => {
                      if (picked !== null) setParent(picked);
                    },
                    () => undefined,
                  );
                }}
              >
                Change folder
              </button>
            )}
            {props.onChooseFolder !== undefined && (
              <MoreOptions storageKey="new-mod">
                <button
                  type="button"
                  data-testid="new-mod-choose-folder"
                  className="self-start cursor-pointer text-accent text-xs underline-offset-2 hover:underline"
                  onClick={props.onChooseFolder}
                >
                  Use a folder of my own…
                </button>
                <p className="text-muted text-xs">
                  Pick an empty folder; the mod is named after it, and so are the names Minecraft
                  uses inside.
                </p>
              </MoreOptions>
            )}
            {error !== null && (
              <p role="alert" className="text-error text-sm" data-testid="new-mod-error">
                {error}
              </p>
            )}
            <div className="mt-1 flex gap-1.5">
              <Button type="submit" disabled={busy} data-testid="new-mod-dialog-submit">
                Start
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
