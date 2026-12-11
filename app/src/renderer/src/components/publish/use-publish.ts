/**
 * The state of **Publish to Modrinth…** (ADR 0152 D1, D4 to D10; B1265): the form, what was read
 * from Modrinth on a press, the built files and their checks, the dry run and the send.
 *
 * Nothing reaches Modrinth but on a press: **Find my project** (the project, and Modrinth's game
 * versions), **Check the name** (the address, and the game versions), **Choose categories** and
 * **Publish**. Opening the dialog, filling it, the checks and the dry run send nothing (the dry
 * run goes to main, which keeps it). Every edit of the form counts up a revision: a dry run made
 * at an older revision, or over another state of the mod, is stale and **Publish** stays off.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject, Project } from '@msm/core';
import type {
  ModrinthCategory,
  PublishGalleryItem,
  PublishPicture,
  PublishPlan,
  PublishRoute,
} from '@msm/interop';
import type { Target } from '@msm/plugin-api';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PickedFile } from '../../../../shared/platform';
import {
  type PublishDryRunAnswer,
  type PublishFoundProject,
  type PublishPlatform,
  type PublishProgress,
  type PublishSendAnswer,
  type PublishTokenStatus,
  publishFileDigests,
} from '../../../../shared/publish';
import type { BuiltRoute } from '../../publish/build-files';
import { type PublishCheck, publishBlocked, publishChecks } from '../../publish/checks';
import {
  AI_QUESTION_ID,
  type AiHints,
  aiPictureCheck,
  aiQuestionCheck,
  helperChangesIn,
  historyPoints,
  notedPictures,
} from '../../publish/checks-ai';
import { licenceChecks } from '../../publish/checks-licence';
import { modrinthLicence, OTHER_LICENCE } from '../../publish/licence';
import {
  currentModId,
  type ModElementInput,
  modElementOf,
  modFacts,
} from '../../publish/mod-element';
import {
  type FittedPicture,
  fitForModrinth,
  type PictureCandidate,
  type PictureCodec,
  type PictureSession,
  pictureCandidates,
  pictureFromComputer,
} from '../../publish/pictures';
import { buildPublishPlan, type PublishForm, type WhereForm } from '../../publish/plan';
import {
  BROKEN_RECORD,
  type PublishRecord,
  publishRecordJson,
  readPublishRecord,
  recordPublish,
} from '../../publish/record';
import {
  type LowerElement,
  PUBLISH_ROUTES,
  publishRoutes,
  type RouteOption,
  routeContentOf,
} from '../../publish/routes';
import { suggestedNumber, takenNumbers, versionNumberProblem } from '../../publish/version';
import { projectRefOf, slugOf, PUBLISH_WORDS as W } from './publish-words';

/** What the dialog reads and writes of the open mod (the host gives the session's). */
export interface PublishSource {
  /** The open mod as the window shows it. */
  readonly project: Project;
  /** The target the mod is built for. */
  readonly target: Target;
  /** Lowers one element (for which routes are offered). */
  readonly lower: LowerElement;
  /** The mod as it is now, after a write the dialog made. */
  current(): Project;
  /** Builds the ticked routes (`ProjectSession.buildPublishFiles`). */
  buildPublishFiles(routes: readonly PublishRoute[]): Promise<BuiltRoute[]>;
  /** Writes the version and licence into `msm:mod` as one undo step (`setVersionForModrinth`). */
  setVersion(input: ModElementInput): Promise<void>;
  /** Writes `settings['msm.publish']` as one undo step, "Record the publish". */
  writeRecord(record: JsonObject): Promise<void>;
  /** Marks the history's published point (ADR 0153 D3). */
  markPublished(version: string): Promise<void>;
  /** Where the pictures come from. */
  readonly pictures: PictureSession;
  /** Decodes and encodes pictures (`CANVAS_CODEC`). */
  readonly codec: PictureCodec;
  /** **A picture from my computer** and **Save this list**. */
  readonly dialogs?: {
    pickFiles(opts: {
      title: string;
      filters?: { name: string; extensions: string[] }[];
    }): Promise<PickedFile[]>;
    saveFile(opts: {
      title: string;
      defaultName: string;
      filters?: { name: string; extensions: string[] }[];
      data: Uint8Array;
    }): Promise<string | null>;
  };
  /** **Fill it in for me** (B1266): drafts of **What changed** and the description, made on a press. */
  readonly drafts?: {
    changelog(record: PublishRecord): Promise<string>;
    description(routes: readonly PublishRoute[]): Promise<string>;
  };
  /** The Fabric jar export's options when opened from its dialog. */
  readonly jarOptions?: Readonly<Record<string, Json>>;
}

/** Where the versions go, as the dialog asks it. */
export type WhereChoice = 'new' | 'recorded' | 'existing';

/** One gallery pick. */
export interface GalleryPick {
  key: string;
  title: string;
  description: string;
}

/** The dialog's form, as the user fills it. */
export interface PublishDraft {
  where: WhereChoice;
  /** The pasted link or address of **A project I already have**. */
  existing: string;
  title: string;
  slug: string;
  summary: string;
  body: string;
  categories: string[];
  /** A choice of the licence picker, or `null` before one is chosen. */
  licence: string | null;
  /** **Something else**'s SPDX id. */
  licenceOther: string;
  licenceLink: string;
  links: { source: string; issues: string; wiki: string; discord: string };
  routes: PublishRoute[];
  number: string;
  type: 'release' | 'beta' | 'alpha';
  changelog: string;
  /** The icon's candidate key (a new project only), or `null`. */
  icon: string | null;
  gallery: GalleryPick[];
}

/** A read from Modrinth on a press. */
export type Asked<T> =
  | { kind: 'idle' }
  | { kind: 'asking' }
  | { kind: 'done'; value: T }
  | { kind: 'failed'; message: string };

/** The built files and their checks, at one revision over one state of the mod. */
export type Prepared =
  | { kind: 'idle' }
  | { kind: 'building'; revision: number }
  | {
      kind: 'ready';
      revision: number;
      project: Project;
      built: BuiltRoute[];
      checks: PublishCheck[];
      /** What MCSuperMods knows of AI in the mod (B1267). */
      aiHints: AiHints;
      icon: PublishPicture | null;
      gallery: Omit<PublishGalleryItem, 'featured'>[];
      fitted: ReadonlyMap<string, FittedPicture>;
    }
  | { kind: 'failed'; revision: number; message: string };

/** The dry run (D8). */
export type DryRun =
  | { kind: 'idle' }
  | { kind: 'making'; revision: number }
  | { kind: 'blocked'; revision: number }
  | {
      kind: 'ready';
      revision: number;
      project: Project;
      plan: PublishPlan;
      answer: Extract<PublishDryRunAnswer, { ok: true }>;
    }
  | { kind: 'failed'; revision: number; message: string };

/** The send (D9). */
export type Sending =
  | { kind: 'idle' }
  | { kind: 'sending'; progress: PublishProgress | null; stopping: boolean }
  | {
      kind: 'done';
      answer: PublishSendAnswer;
      plan: PublishPlan;
      /** The project's page (slug or id) and its title, for the links. */
      page: { ref: string; title: string } | null;
      recordError: string | null;
    };

/** The thing's kinds that do not count as the mod's things in the record. */
const FRAME_KINDS: ReadonlySet<string> = new Set(['msm:mod', 'minecraft:pack_mcmeta']);

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The mod's name: the `msm:mod` name, else the project's. */
export function modNameOf(project: Project): string {
  const data = modElementOf(project)?.data;
  const name = isObject(data) && typeof data.name === 'string' ? data.name.trim() : '';
  return name === '' ? project.name : name;
}

/** The `msm:mod` description, the summary's start (D6). */
function modSummary(project: Project): string {
  const data = modElementOf(project)?.data;
  return isObject(data) && typeof data.description === 'string' ? data.description.trim() : '';
}

/** Modrinth's categories MCSuperMods suggests by what the mod holds (D6). */
const CATEGORY_HINTS: readonly [RegExp, string][] = [
  [/^msm:(entity|mob|villager)/, 'mobs'],
  [/^(minecraft:worldgen|msm:world_design|msm:biome)/, 'worldgen'],
  [/^msm:(block|decoration|furniture)/, 'decoration'],
  [/^msm:(armour|armor|tool|weapon|gear|shield)/, 'equipment'],
  [/^msm:(food|consumable|crop)/, 'food'],
  [/^(minecraft:enchantment|msm:status_effect|minecraft:potion)/, 'magic'],
  [/^(msm:game|msm:story|minecraft:advancement)/, 'adventure'],
];

/** The categories to tick first among `available` (Modrinth's names). */
export function suggestCategories(project: Project, available: readonly string[]): string[] {
  const kinds = project.namespaces.flatMap((ns) => ns.elements.map((element) => element.kind));
  const out: string[] = [];
  for (const [pattern, name] of CATEGORY_HINTS) {
    if (available.includes(name) && !out.includes(name) && kinds.some((k) => pattern.test(k))) {
      out.push(name);
    }
  }
  return out;
}

/** The form a mod starts with. */
export function initialDraft(project: Project, record: PublishRecord, routes: RouteOption[]) {
  const facts = modFacts(project);
  const title = modNameOf(project);
  return {
    where: record.modrinth === undefined ? 'new' : 'recorded',
    existing: '',
    title,
    slug: slugOf(title),
    summary: modSummary(project),
    body: '',
    categories: [],
    licence: facts.licence,
    licenceOther: '',
    licenceLink: '',
    links: { source: '', issues: '', wiki: '', discord: '' },
    routes: routes.filter((option) => option.ticked).map((option) => option.route),
    number: suggestedNumber(record, facts.version),
    type: 'release',
    changelog: '',
    icon: null,
    gallery: [],
  } satisfies PublishDraft as PublishDraft;
}

/** The licence id the draft chose (`null` when none). */
function chosenLicence(draft: PublishDraft): string | null {
  if (draft.licence === OTHER_LICENCE) {
    return draft.licenceOther.trim() === '' ? OTHER_LICENCE : draft.licenceOther.trim();
  }
  return draft.licence;
}

const errorText = (problem: unknown): string =>
  problem instanceof Error ? problem.message : String(problem);

/** Everything the dialog's steps read and do. */
export interface PublishState {
  readonly draft: PublishDraft;
  update(patch: Partial<PublishDraft>): void;
  readonly revision: number;
  readonly token: PublishTokenStatus | null;
  readonly record: PublishRecord;
  /** {@link BROKEN_RECORD} when the record cannot be read. */
  readonly recordProblem: string | null;
  forgetRecord(): Promise<void>;
  readonly routes: RouteOption[];
  readonly modName: string;
  readonly found: Asked<PublishFoundProject | null>;
  findProject(): Promise<void>;
  readonly slugCheck: Asked<{ slug: string; free: boolean }>;
  checkName(): Promise<void>;
  readonly categories: Asked<ModrinthCategory[]>;
  chooseCategories(): Promise<void>;
  readonly gameVersions: string[] | null;
  readonly candidates: PictureCandidate[] | null;
  loadCandidates(): void;
  addFromComputer(): Promise<void>;
  readonly prepared: Prepared;
  prepare(): Promise<Prepared>;
  /** The checks the user answered in the check step: the licence ticks and the AI question. */
  readonly answered: ReadonlySet<string>;
  /** Ticks or unticks a licence check's box. */
  tick(id: string, on: boolean): void;
  /** The AI question's answer (asked on every publish), `null` until answered. */
  readonly aiAnswer: 'yes' | 'no' | null;
  answerAi(answer: 'yes' | 'no'): void;
  /** Whether the checks are of the form and mod as they are now. */
  readonly preparedFresh: boolean;
  readonly dryRun: DryRun;
  makeDryRun(): Promise<void>;
  readonly dryRunFresh: boolean;
  readonly canPublish: boolean;
  publish(): Promise<void>;
  stop(): Promise<void>;
  saveList(): Promise<string | null>;
  readonly sending: Sending;
  readonly target: Target;
  readonly source: PublishSource;
}

/** The dialog's state over `source` and main's `platform`; see the module comment. */
export function usePublish(source: PublishSource, platform: PublishPlatform): PublishState {
  const { project, target } = source;
  const recordRead = useMemo(() => readPublishRecord(project.settings), [project.settings]);
  const record: PublishRecord = recordRead.state === 'ok' ? recordRead.record : {};
  const routes = useMemo(
    () => publishRoutes(routeContentOf(project, source.lower), target),
    [project, source.lower, target],
  );
  const [draft, setDraft] = useState<PublishDraft>(() => initialDraft(project, record, routes));
  const [revision, setRevision] = useState(0);
  const latest = useRef({ draft, revision, source });
  latest.current = { draft, revision, source };
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const update = useCallback((patch: Partial<PublishDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setRevision((current) => current + 1);
  }, []);

  const [token, setToken] = useState<PublishTokenStatus | null>(null);
  useEffect(() => {
    platform.tokenStatus().then(
      (status) => {
        if (live.current) setToken(status);
      },
      () => {},
    );
  }, [platform]);

  const [found, setFound] = useState<Asked<PublishFoundProject | null>>({ kind: 'idle' });
  const [slugCheck, setSlugCheck] = useState<Asked<{ slug: string; free: boolean }>>({
    kind: 'idle',
  });
  const [categories, setCategories] = useState<Asked<ModrinthCategory[]>>({ kind: 'idle' });
  const [gameVersions, setGameVersions] = useState<string[] | null>(null);
  const [candidates, setCandidates] = useState<PictureCandidate[] | null>(null);
  const [prepared, setPrepared] = useState<Prepared>({ kind: 'idle' });
  const [dryRun, setDryRun] = useState<DryRun>({ kind: 'idle' });
  const [sending, setSending] = useState<Sending>({ kind: 'idle' });
  // B1267: answers in the check step. They change no file, so they leave the revision alone.
  const [ticks, setTicks] = useState<ReadonlySet<string>>(() => new Set());
  const [aiAnswer, setAiAnswer] = useState<'yes' | 'no' | null>(null);
  const answered = useMemo(
    () => new Set([...ticks, ...(aiAnswer === null ? [] : [AI_QUESTION_ID])]),
    [ticks, aiAnswer],
  );
  const tick = useCallback((id: string, on: boolean) => {
    setTicks((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  /** Modrinth's game versions, read beside a press that already talks to Modrinth. */
  const readGameVersions = useCallback(async () => {
    const answer = await platform.gameVersions().catch(() => null);
    if (answer?.ok === true && live.current) {
      setGameVersions(answer.versions.map((entry) => entry.version));
    }
  }, [platform]);

  const projectRef = (): string | null => {
    const now = latest.current.draft;
    if (now.where === 'recorded') return record.modrinth?.projectId ?? null;
    if (now.where === 'existing') return projectRefOf(now.existing);
    return null;
  };

  const findProject = async (): Promise<void> => {
    const ref = projectRef();
    if (ref === null) {
      setFound({ kind: 'failed', message: W.notALink });
      return;
    }
    setFound({ kind: 'asking' });
    const answer = await platform.findProject({ idOrSlug: ref }).catch((problem: unknown) => ({
      ok: false as const,
      message: errorText(problem),
    }));
    if (!live.current) return;
    setFound(
      answer.ok
        ? { kind: 'done', value: answer.project }
        : { kind: 'failed', message: answer.message },
    );
    setRevision((current) => current + 1);
    await readGameVersions();
  };

  const checkName = async (): Promise<void> => {
    const slug = latest.current.draft.slug.trim();
    setSlugCheck({ kind: 'asking' });
    const answer = await platform.slugFree({ slug }).catch((problem: unknown) => ({
      ok: false as const,
      message: errorText(problem),
    }));
    if (!live.current) return;
    setSlugCheck(
      answer.ok
        ? { kind: 'done', value: { slug, free: answer.free } }
        : { kind: 'failed', message: answer.message },
    );
    setRevision((current) => current + 1);
    await readGameVersions();
  };

  const chooseCategories = async (): Promise<void> => {
    setCategories({ kind: 'asking' });
    const answer = await platform.categories().catch((problem: unknown) => ({
      ok: false as const,
      message: errorText(problem),
    }));
    if (!live.current) return;
    if (!answer.ok) {
      setCategories({ kind: 'failed', message: answer.message });
      return;
    }
    const list = answer.categories.filter(
      (entry) => entry.projectType === 'mod' && entry.header === 'categories',
    );
    setCategories({ kind: 'done', value: list });
    if (latest.current.draft.categories.length === 0) {
      const names = list.map((entry) => entry.name);
      const suggested = suggestCategories(latest.current.source.project, names);
      if (suggested.length > 0) update({ categories: suggested });
    }
  };

  const loadCandidates = useCallback(() => {
    if (candidates !== null) return;
    setCandidates([]);
    void pictureCandidates(source.pictures).then((list) => {
      if (!live.current) return;
      setCandidates((current) => [...list, ...(current ?? [])]);
      const pack = list.find((entry) => entry.from === 'pack');
      if (pack !== undefined && latest.current.draft.icon === null) {
        setDraft((current) => (current.icon === null ? { ...current, icon: pack.key } : current));
      }
    });
  }, [candidates, source.pictures]);

  const addFromComputer = async (): Promise<void> => {
    const dialogs = source.dialogs;
    if (dialogs === undefined) return;
    const picked = await pictureFromComputer(dialogs);
    if (picked === null || !live.current) return;
    setCandidates((current) => [
      ...(current ?? []).filter((entry) => entry.key !== picked.key),
      picked,
    ]);
    const now = latest.current.draft;
    if (!now.gallery.some((entry) => entry.key === picked.key)) {
      update({
        gallery: [...now.gallery, { key: picked.key, title: picked.title, description: '' }],
      });
    }
  };

  const forgetRecord = async (): Promise<void> => {
    await source.writeRecord({});
    update({ where: 'new' });
  };

  /** The form as B1264's plan takes it, or `null` while the project is not known. */
  const formOf = (now: PublishDraft, foundNow: Asked<PublishFoundProject | null>) => {
    let where: WhereForm | null;
    if (now.where === 'new') {
      const licence = modrinthLicence(chosenLicence(now), now.licenceLink);
      where = {
        kind: 'new',
        slug: now.slug,
        title: now.title,
        summary: now.summary,
        body: now.body,
        categories: [...now.categories],
        additionalCategories: [],
        licenceId: licence.ok ? licence.fields.licenceId : '',
        licenceUrl: licence.ok ? licence.fields.licenceUrl : null,
        links: {
          source: now.links.source.trim() || null,
          issues: now.links.issues.trim() || null,
          wiki: now.links.wiki.trim() || null,
          discord: now.links.discord.trim() || null,
        },
      };
    } else if (now.where === 'recorded' && record.modrinth !== undefined) {
      where = { kind: 'recorded', projectId: record.modrinth.projectId };
    } else if (foundNow.kind === 'done' && foundNow.value !== null) {
      where = { kind: now.where, projectId: foundNow.value.projectId };
    } else {
      where = null;
    }
    const form: PublishForm | null =
      where === null
        ? null
        : {
            where,
            version: { number: now.number, changelog: now.changelog, type: now.type },
            routes: PUBLISH_ROUTES.filter((route) => now.routes.includes(route)),
          };
    return form;
  };

  /** Fits the chosen pictures (D7): the icon for a new project, then the gallery. */
  const fitPictures = async (now: PublishDraft) => {
    const problems: PublishCheck[] = [];
    const fitted = new Map<string, FittedPicture>();
    const byKey = new Map((candidates ?? []).map((entry) => [entry.key, entry]));
    const fit = async (key: string, icon: boolean): Promise<FittedPicture | null> => {
      const candidate = byKey.get(key);
      if (candidate === undefined) return null;
      try {
        const raw = await candidate.read();
        // B1267: a picture made with Make with AI is refused (Modrinth's rule).
        const ai = aiPictureCheck(key, candidate.title, raw, icon);
        if (ai !== null) {
          problems.push(ai);
          return null;
        }
        const picture = await fitForModrinth(raw, {
          icon,
          codec: source.codec,
        });
        fitted.set(`${icon ? 'icon' : 'gallery'}:${key}`, picture);
        return picture;
      } catch (problem) {
        problems.push({
          id: `picture.${key}`,
          level: 'blocks',
          sentence: `${candidate.title}: ${errorText(problem)}`,
        });
        return null;
      }
    };
    let icon: PublishPicture | null = null;
    if (now.where === 'new' && now.icon !== null) {
      const picture = await fit(now.icon, true);
      if (picture !== null) icon = { ext: picture.kind, bytes: picture.bytes };
    }
    const gallery: Omit<PublishGalleryItem, 'featured'>[] = [];
    for (const pick of now.gallery) {
      const picture = await fit(pick.key, false);
      if (picture === null) continue;
      gallery.push({
        ext: picture.kind,
        bytes: picture.bytes,
        title: pick.title.trim() === '' ? (byKey.get(pick.key)?.title ?? '') : pick.title.trim(),
        description: pick.description.trim(),
      });
    }
    return { icon, gallery, problems, fitted };
  };

  const prepare = async (): Promise<Prepared> => {
    const { draft: now, revision: at } = latest.current;
    setPrepared({ kind: 'building', revision: at });
    try {
      const before = source.current();
      const taken = takenNumbers(record, found.kind === 'done' ? found.value : null);
      const number = now.number.trim();
      // D5, D6: the version (and a new project's licence) into the mod, before anything is built.
      if (versionNumberProblem(number, taken) === null) {
        const licence = now.where === 'new' ? modrinthLicence(chosenLicence(now)) : null;
        const own = modFacts(before).licence;
        await source.setVersion({
          version: number,
          ...(licence?.ok === true && licence.fields.licenceId !== own
            ? { licence: licence.fields.licenceId }
            : {}),
        });
      }
      const built = await source.buildPublishFiles(
        PUBLISH_ROUTES.filter((route) => now.routes.includes(route)),
      );
      const pictures = await fitPictures(now);
      const form = formOf(now, found);
      const current = source.current();
      const aiHints: AiHints = {
        helperChanges: helperChangesIn(
          await historyPoints(
            (globalThis as { msm?: { history?: Parameters<typeof historyPoints>[0] } }).msm
              ?.history,
          ),
        ),
        pictures: await notedPictures(current, source.pictures.readAsset),
      };
      const local: PublishCheck[] = [
        ...pictures.problems,
        ...licenceChecks(current),
        aiQuestionCheck(),
      ];
      if (form === null) {
        local.push({ id: 'where.find', level: 'blocks', sentence: W.findFirst });
      }
      const checks =
        form === null
          ? local
          : [
              ...local,
              ...publishChecks({
                form,
                target,
                built,
                licence: chosenLicence(now),
                licenceLink: now.licenceLink,
                taken,
                icon: pictures.icon,
                gallery: pictures.gallery,
                modrinthGameVersions: gameVersions,
                slugFree:
                  slugCheck.kind === 'done' && slugCheck.value.slug === now.slug.trim()
                    ? slugCheck.value.free
                    : null,
                member: found.kind === 'done' ? (found.value?.member ?? null) : null,
                ...(source.jarOptions === undefined ? {} : { jarOptions: source.jarOptions }),
              }),
            ];
      const ready: Prepared = {
        kind: 'ready',
        revision: at,
        project: current,
        built,
        checks: [
          ...checks.filter((check) => check.level === 'blocks'),
          ...checks.filter((check) => check.level === 'says'),
        ],
        aiHints,
        icon: pictures.icon,
        gallery: pictures.gallery,
        fitted: pictures.fitted,
      };
      if (live.current) setPrepared(ready);
      return ready;
    } catch (problem) {
      const failed: Prepared = { kind: 'failed', revision: at, message: errorText(problem) };
      if (live.current) setPrepared(failed);
      return failed;
    }
  };

  const freshAgainst = (entry: { revision: number; project: Project }): boolean =>
    entry.revision === revision && entry.project === project;
  const preparedFresh = prepared.kind === 'ready' && freshAgainst(prepared);
  const dryRunFresh = dryRun.kind === 'ready' && freshAgainst(dryRun);

  const makeDryRun = async (): Promise<void> => {
    const at = latest.current.revision;
    setDryRun({ kind: 'making', revision: at });
    const ready =
      prepared.kind === 'ready' && preparedFresh && prepared.revision === at
        ? prepared
        : await prepare();
    if (!live.current) return;
    if (ready.kind !== 'ready') {
      setDryRun({
        kind: 'failed',
        revision: at,
        message: ready.kind === 'failed' ? ready.message : W.blocked,
      });
      return;
    }
    if (publishBlocked(ready.checks, answered)) {
      setDryRun({ kind: 'blocked', revision: at });
      return;
    }
    const now = latest.current.draft;
    const form = formOf(now, found);
    if (form === null) {
      setDryRun({ kind: 'blocked', revision: at });
      return;
    }
    const current = source.current();
    const plan = buildPublishPlan({
      form,
      target,
      modId: currentModId(current),
      modName: modNameOf(current),
      built: ready.built,
      icon: ready.icon,
      gallery: ready.gallery,
    });
    if (!plan.ok) {
      setDryRun({ kind: 'failed', revision: at, message: plan.reason });
      return;
    }
    const answer = await platform.dryRun({ plan: plan.plan }).catch((problem: unknown) => ({
      ok: false as const,
      message: errorText(problem),
    }));
    if (!live.current) return;
    setDryRun(
      answer.ok
        ? { kind: 'ready', revision: at, project: ready.project, plan: plan.plan, answer }
        : { kind: 'failed', revision: at, message: answer.message },
    );
  };

  const canPublish =
    dryRunFresh &&
    token?.set === true &&
    sending.kind === 'idle' &&
    prepared.kind === 'ready' &&
    !publishBlocked(prepared.checks, answered);

  const pageOf = (answer: PublishSendAnswer): { ref: string; title: string } | null => {
    const sent = answer.ok ? answer.answer : answer.sent;
    const now = latest.current.draft;
    if (now.where === 'new') {
      const ref = sent?.slug ?? sent?.projectId ?? null;
      return ref === null ? null : { ref, title: now.title.trim() };
    }
    if (now.where === 'recorded' && record.modrinth !== undefined) {
      return { ref: record.modrinth.slug, title: record.modrinth.title };
    }
    return found.kind === 'done' && found.value !== null
      ? { ref: found.value.slug, title: found.value.title }
      : null;
  };

  const publish = async (): Promise<void> => {
    if (!canPublish || dryRun.kind !== 'ready') return;
    const { plan, answer: dry } = dryRun;
    setSending({ kind: 'sending', progress: null, stopping: false });
    const stopListening = platform.onProgress((progress) => {
      if (progress.hash !== dry.hash || !live.current) return;
      setSending((current) => (current.kind === 'sending' ? { ...current, progress } : current));
    });
    let answer: PublishSendAnswer;
    try {
      answer = await platform.send({ hash: dry.hash, files: await publishFileDigests(plan) });
    } catch (problem) {
      answer = {
        ok: false,
        code: 'bad-answer',
        message: errorText(problem),
        retryAfterSeconds: null,
        missingScope: null,
        sent: null,
      };
    } finally {
      stopListening();
    }
    const page = pageOf(answer);
    let recordError: string | null = null;
    const sent = answer.ok ? answer.answer : answer.sent;
    if (sent !== null && (sent.projectId !== null || sent.versions.length > 0)) {
      try {
        const now = latest.current.draft;
        const things = source
          .current()
          .namespaces.flatMap((ns) => ns.elements)
          .filter((element) => !FRAME_KINDS.has(element.kind))
          .map((element) => ({ id: element.id, kind: element.kind }));
        const next = await recordPublish(record, {
          answer: sent,
          plan,
          title: page?.title ?? now.title.trim(),
          slug: now.where === 'new' ? now.slug.trim() : (page?.ref ?? record.modrinth?.slug ?? ''),
          things,
          publishedAt: new Date().toISOString(),
        });
        await source.writeRecord(publishRecordJson(next));
        if (sent.versions.length > 0) await source.markPublished(now.number.trim());
      } catch (problem) {
        recordError = errorText(problem);
      }
    }
    if (live.current) setSending({ kind: 'done', answer, plan, page, recordError });
  };

  const stop = async (): Promise<void> => {
    setSending((current) =>
      current.kind === 'sending' ? { ...current, stopping: true } : current,
    );
    await platform.cancel().catch(() => {});
  };

  const saveList = async (): Promise<string | null> => {
    if (dryRun.kind !== 'ready' || source.dialogs === undefined) return null;
    return source.dialogs.saveFile({
      title: W.saveListTitle,
      defaultName: W.saveListName,
      filters: [{ name: 'Text', extensions: ['txt'] }],
      data: new TextEncoder().encode(`${dryRun.answer.lines.join('\n')}\n`),
    });
  };

  return {
    draft,
    update,
    revision,
    token,
    record,
    recordProblem: recordRead.state === 'invalid' ? BROKEN_RECORD : null,
    forgetRecord,
    routes,
    modName: modNameOf(project),
    found,
    findProject,
    slugCheck,
    checkName,
    categories,
    chooseCategories,
    gameVersions,
    candidates,
    loadCandidates,
    addFromComputer,
    prepared,
    prepare,
    answered,
    tick,
    aiAnswer,
    answerAi: setAiAnswer,
    preparedFresh,
    dryRun,
    makeDryRun,
    dryRunFresh,
    canPublish,
    publish,
    stop,
    saveList,
    sending,
    target,
    source,
  };
}
