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

import type { ProjectEdition, ProjectLoader } from '@msm/core';
import type { Json, OutputLayer, ProjectStarter, TargetFacts } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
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
import {
  BedrockVersionLine,
  type BedrockVersionOf,
  EditionChoiceField,
} from './wizard/EditionChoice';
import {
  bedrockFactsByHook,
  editionHasLoaders,
  editionOffered,
  editionTargets,
  type LoadBedrockFacts,
  offeredEdition,
  reservedNamespaceLine,
  useBedrockVersions,
} from './wizard/edition-choice';
import { LoaderChoiceField } from './wizard/LoaderChoice';
import LookPicture, { type ExampleStills } from './wizard/LookPicture';
import { type LoaderChoice, newModLoaders } from './wizard/loader-choice';
import { StarterWizard, TargetSelect } from './wizard/StarterWizard';
import {
  CHOOSE_STARTER_TITLE,
  CREATE_STEP_TITLE,
  defaultRawValues,
  hasParameters,
  pickTargetId,
  type RawValues,
  type TargetChoice,
  targetLabel,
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
  /**
   * The loaders chosen under **Which mod loader is it for?** (ADR 0159 D6), for the project's
   * `msm.loaders` setting; absent for Fabric, the default, which writes no setting.
   */
  loaders?: ProjectLoader[];
  /**
   * The edition chosen under **Which Minecraft is it for?** (ADR 0160 D2), for the project's
   * `msm.edition` setting; absent for Java, the default, which writes no setting.
   */
  edition?: ProjectEdition;
  /**
   * For a Bedrock or Both mod, why the namespace a folder's name gives cannot be the mod's, or
   * `undefined` when it can: Bedrock keeps the chosen version's add-on facts'
   * `identifiers.reserved` for itself (ADR 0163 D7). The host asks it once the folder is chosen
   * and makes nothing when it answers. Absent for Java.
   */
  refuseNamespace?(namespace: string): string | undefined;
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
  /**
   * Every version a new project can use, loaded or not (`targetChoices` of `@msm/targets`): one
   * not among {@link targets} (an older version, ADR 0158 A2) is listed too, and choosing it
   * calls {@link loadTarget} before its lines are said.
   */
  choices?: readonly TargetChoice[];
  /** Loads a version's facts on first use (`session.loadTarget`); rejects when it cannot. */
  loadTarget?(targetId: string): Promise<TargetFacts | undefined>;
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
  /** The edition chosen when the dialog opens (Home's "a Bedrock add-on"); Java by default. */
  edition?: ProjectEdition | undefined;
  /**
   * The open target and the library's examples (`App.tsx`, ADR 0163 D11): each card shows its
   * example's still where it has one, as Home's gallery does; without them, the flow's look.
   */
  stills?: ExampleStills | undefined;
  /** Test hook: the paired Bedrock version of a version, in words; asked of main by default. */
  bedrockVersionOf?: BedrockVersionOf;
  /** Test hook: a version's Bedrock add-on facts; by its hook (main's answer in the window). */
  bedrockFacts?: LoadBedrockFacts;
}

/** A version's hooks, for the lines its facts leave out (the built-in targets). */
const fullTarget = (id: string) => targetById(id)?.target;

/** The versions' Bedrock add-on facts by their `loadBedrockAddonFacts` hook alone. */
const bedrockFactsOf = bedrockFactsByHook(fullTarget);

/** Why a mod for Bedrock cannot take a namespace of `reserved`, as the request asks it. */
export function namespaceRefusal(
  reserved: readonly string[],
): (namespace: string) => string | undefined {
  return (namespace) =>
    reserved.includes(namespace) ? reservedNamespaceLine(namespace) : undefined;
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
  // Versions loaded here (an older one chosen in this dialog), and the line while one loads.
  const [loaded, setLoaded] = useState<readonly TargetFacts[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [targetNote, setTargetNote] = useState<string | null>(null);
  const [loader, setLoader] = useState<LoaderChoice>('fabric');
  const [editionChoice, setEdition] = useState<ProjectEdition>(props.edition ?? 'java');
  const known = [...targets, ...loaded.filter((one) => !targets.some((t) => t.id === one.id))];
  const forStarter = targetsFor(starter, known);
  // A Bedrock or Both mod is made with a version that can make Bedrock add-ons (ADR 0160 D1):
  // the picker offers only those, found by their add-on facts' hook once Bedrock or Both is
  // chosen (ADR 0163 D7), and no version not loaded yet.
  const versions = useBedrockVersions(
    known.map((one) => one.id),
    props.bedrockFacts ?? bedrockFactsOf,
    editionChoice !== 'java',
  );
  const edition = offeredEdition(editionChoice, forStarter, versions);
  const offered = editionTargets(edition, forStarter, versions);
  // Create waits for the versions that can make Bedrock add-ons.
  const waiting = loadingId !== null || (edition !== 'java' && versions === null);
  const pending =
    edition === 'java'
      ? (props.choices ?? []).filter((choice) => !known.some((t) => t.id === choice.id))
      : [];
  const hasLoaders = editionHasLoaders(edition);
  const chooseTarget = (id: string): void => {
    const choice = pending.find((entry) => entry.id === id);
    const load = props.loadTarget;
    if (choice === undefined || load === undefined) {
      setTargetNote(null);
      setTargetId(id);
      return;
    }
    const label = targetLabel(choice);
    const before = targetId;
    setTargetId(id);
    setLoadingId(id);
    setTargetNote(`Loading ${label}…`);
    load(id).then(
      (facts) => {
        setLoadingId(null);
        if (facts === undefined) throw new Error('MCSuperMods does not know this version');
        setLoaded((all) => [...all, facts]);
        setTargetNote(
          starter === null || targetsFor(starter, [facts]).length > 0
            ? null
            : `“${starter.title}” cannot be made for ${label}. Choose another version.`,
        );
      },
      (error: unknown) => {
        setLoadingId(null);
        setTargetId(before);
        setTargetNote(
          `${label} could not be loaded: ${error instanceof Error ? error.message : String(error)}. Choose another version.`,
        );
      },
    );
  };
  const hintId = useId();
  const total = 1 + wizardSteps(starter?.parameters).length + (wizard ? 1 : 0);
  // For Bedrock or both, the starters that work on Bedrock come first (ADR 0160 D2; lazy marks).
  const [bedrock, setBedrock] = useState<typeof import('./bedrock-marks/marks') | null>(null);
  const forBedrock = editionChoice !== 'java';
  useEffect(() => {
    if (forBedrock) void import('./bedrock-marks/marks').then(setBedrock);
  }, [forBedrock]);
  const split = forBedrock
    ? bedrock?.bedrockFirst(options, pickTargetId(offered, targetId))
    : undefined;
  const listed = [
    ...(split === undefined || split.works.length === 0
      ? []
      : [
          {
            category: 'bedrock',
            title: bedrock?.WORKS_ON_BEDROCK ?? '',
            entries: split.works,
          },
        ]),
    ...STARTER_GROUPS.map((group) => ({
      ...group,
      entries: (split?.rest ?? options).filter((option) => option.category === group.category),
    })),
  ];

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
    if (waiting) return;
    const chosenId = pickTargetId([...offered, ...pending], targetId);
    const loaders = hasLoaders
      ? newModLoaders(
          loader,
          offered.find((target) => target.id === chosenId),
        )
      : undefined;
    const request: NewProjectRequest = {
      starterId: starter?.id ?? null,
      folder: null,
      targetId: chosenId,
      values: toValues(starter?.parameters, values),
      ...(loaders === undefined ? {} : { loaders }),
      ...(edition === 'java'
        ? {}
        : { edition, refuseNamespace: namespaceRefusal(versions?.get(chosenId) ?? []) }),
    };
    if (props.onCreate !== undefined) props.onCreate(request);
    else props.onSubmit?.(starter);
  };

  const submitList = (event: FormEvent): void => {
    event.preventDefault();
    if (wizard) setStage('wizard');
    else create();
  };

  const chosenTarget = offered.find(
    (target) => target.id === pickTargetId([...offered, ...pending], targetId),
  );
  // The version and the mod loader: in a Bedrock or Both mod, the Java version is under More
  // options and the Bedrock version is said first (ADR 0160 D1 as planned).
  const versionFields = (
    <>
      <TargetSelect
        targets={offered}
        choices={pending}
        targetId={pickTargetId([...offered, ...pending], targetId)}
        onChange={chooseTarget}
        note={targetNote}
      />
      {hasLoaders && <LoaderChoiceField facts={chosenTarget} value={loader} onChange={setLoader} />}
    </>
  );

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
              targets={edition === 'java' ? known : offered}
              choices={pending}
              targetId={targetId}
              onTargetChange={chooseTarget}
              targetNote={targetNote}
              busy={waiting}
              values={values}
              onValuesChange={(next) =>
                setValuesByStarter((all) => ({ ...all, [selectedId]: next }))
              }
              firstStep={2}
              onBack={() => setStage('list')}
              onCancel={props.onCancel}
              onCreate={create}
              createTestId="new-project-dialog-submit"
              loader={loader}
              {...(hasLoaders ? { onLoaderChange: setLoader } : {})}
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
                      {listed.map((group) => {
                        const entries = group.entries;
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
                                    stills={props.stills}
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
                {/* Without a version (a dialog given no targets) there is nothing to choose. */}
                {forStarter.length > 0 && (
                  <EditionChoiceField
                    value={edition}
                    onChange={setEdition}
                    bedrockOffered={editionOffered('bedrock', forStarter, versions)}
                  />
                )}
                {edition !== 'java' && chosenTarget !== undefined && (
                  <BedrockVersionLine
                    target={chosenTarget}
                    {...(props.bedrockVersionOf === undefined
                      ? {}
                      : { versionOf: props.bedrockVersionOf })}
                  />
                )}
                {!wizard && edition === 'java' && versionFields}
                {!wizard && edition !== 'java' && (
                  <MoreOptions storageKey="new-project-java-version">{versionFields}</MoreOptions>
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
                    <Button
                      type="submit"
                      data-testid="new-project-dialog-submit"
                      disabled={waiting}
                    >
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
function StarterCard(props: {
  option: StarterOption;
  checked: boolean;
  onChoose(): void;
  stills: ExampleStills | undefined;
}) {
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
        <LookPicture flowId={option.id} stills={props.stills} />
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

// Very easy's name-only dialog lives in its own module (`NewModDialog.tsx`, B1379), so the window's
// first paint holds it without this dialog, which loads on first use.
export {
  modFolder,
  modNameError,
  NewModDialog,
  type NewModDialogProps,
} from './NewModDialog';
