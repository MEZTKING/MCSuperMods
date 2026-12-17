/**
 * The field notes' views (ADR 0160 D3; B1436), one lazy chunk loaded only in a mod made for
 * Bedrock or for both (its default export is the editor's and Things to fix's one door):
 *
 * - **the Studio** ({@link BedrockStudio}): the open element's notes (`notes.ts` over the
 *   project's plan, `use-bedrock-plan.ts`) given to the schema forms inside it, which say each at
 *   its field; a section's note once at that section's head; the Name section's notes with
 *   **Fix it** and a Bedrock id field kept to Bedrock's rules as the user types; and at the
 *   Studio's head whole elements, parts with no place, and every note whose field or section is
 *   not on the screen (a Studio of its own controls, a folded group), following the Studio as it
 *   opens and folds;
 * - {@link FieldNote}, for a Studio that draws its own fields;
 * - **Things to fix** ({@link BedrockThings}): the band with Bedrock's lines and **Fix it**.
 *
 * A Java mod never loads it.
 *
 * @packageDocumentation
 */

import type { Element, Problem, Project } from '@msm/core';
import { projectEdition } from '@msm/core/edition';
import type { BedrockIdentifierFacts } from '@msm/plugin-api';
import {
  type ComponentType,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { BedrockExportPlatform } from '../../../shared/bedrock-export';
import { bedrockFacts } from '../components/bedrock-export/gather';
import type { ThingsToFixProps } from '../components/ThingsToFix';
import { Button } from '../components/ui/Button';
import { InMore } from '../components/ui/MoreOptions';
import { FormNotesContext } from '../forms/context';
import { IdInput } from '../forms/IdInput';
import { displayNameOf, findProjectElement, wordsOfId } from '../session/plain-problems';
import { useUiStore } from '../store/ui-store';
import {
  BEDROCK_RENAME_FIX_LABEL,
  type BedrockNotesSession,
  bedrockProblems,
  bedrockSafeId,
  type ElementNotes,
  elementNotes,
  keepToBedrockName,
  renameForBedrock,
} from './notes';
import { planElement, useBedrockPlan } from './use-bedrock-plan';

/** The Name section's test id (`EditorArea`'s `NameSection`). */
const NAME_SECTION_ID = 'thing-name';

/** The identifier rules of the mod's version, once main has given its Bedrock facts. */
function useIdentifierRules(session: BedrockNotesSession): BedrockIdentifierFacts | undefined {
  const [rules, setRules] = useState<BedrockIdentifierFacts>();
  const targetId = session.target.id;
  useEffect(() => {
    const platform = (globalThis as { msm?: { bedrockExport?: BedrockExportPlatform } }).msm
      ?.bedrockExport;
    if (platform === undefined) return undefined;
    let live = true;
    bedrockFacts(platform, targetId).then(
      (facts) => {
        if (live) setRules(facts.identifiers);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [targetId]);
  return rules;
}

/** Shows an error sentence in the status bar. */
function say(text: string): void {
  useUiStore.getState().setMessage({ kind: 'error', text });
}

/** Whether a field's note is on the screen: a form shows its pointer, or a Studio its note. */
function shownAt(studio: HTMLElement, at: string): boolean {
  for (const note of studio.querySelectorAll<HTMLElement>('[data-bedrock-note]')) {
    if (note.dataset.bedrockNote === at) return true;
  }
  for (const form of studio.querySelectorAll<HTMLElement>('[data-bedrock-base]')) {
    const base = form.dataset.bedrockBase ?? '';
    if (at === base || !at.startsWith(`${base}/`)) continue;
    const local = at.slice(base.length);
    for (const field of form.querySelectorAll<HTMLElement>('[data-pointer]')) {
      if (field.dataset.pointer === local && field.closest('[data-bedrock-base]') === form) {
        return true;
      }
    }
  }
  return false;
}

/** A Studio section by its test id (`Section`'s `<section data-testid>`), under `root`. */
function sectionIn(root: ParentNode | null | undefined, id: string): HTMLElement | null {
  for (const section of root?.querySelectorAll<HTMLElement>('section[data-testid]') ?? []) {
    if (section.dataset.testid === id) return section;
  }
  return null;
}

/** What the Studio's notes find on the screen. */
interface OnScreen {
  /** The head's lines. */
  readonly lines: readonly string[];
  /** The sections that say their own note, by section id. */
  readonly sections: ReadonlyMap<string, HTMLElement>;
  /** The Name section, when its notes have one to go to. */
  readonly name: HTMLElement | null;
}

/**
 * Where each note goes on the screen now: a field or section shown says its own; the rest, with
 * the whole element's and the parts with no place, are the head's lines.
 */
export function onScreen(notes: ElementNotes, studio: HTMLElement | null): OnScreen {
  const lines = notes.head.map((note) => note.headText);
  for (const [at, list] of notes.places) {
    if (studio !== null && shownAt(studio, at)) continue;
    for (const note of list) lines.push(note.headText);
  }
  const sections = new Map<string, HTMLElement>();
  for (const [id, list] of notes.sections) {
    const section = sectionIn(studio, id);
    if (section === null) lines.push(...list);
    else sections.set(id, section);
  }
  const name =
    notes.name.length === 0
      ? null
      : sectionIn(studio?.closest('[data-testid="editor-form"]'), NAME_SECTION_ID);
  if (name === null) lines.push(...notes.name.map((note) => note.text));
  return { lines: [...new Set(lines)], sections, name };
}

function sameScreen(a: OnScreen, b: OnScreen): boolean {
  return (
    a.name === b.name &&
    a.lines.join('\n') === b.lines.join('\n') &&
    a.sections.size === b.sections.size &&
    [...a.sections].every(([id, section]) => b.sections.get(id) === section)
  );
}

/**
 * A place at a section's head (after its title and why, before its body) for a note drawn from
 * here: a `div` put into the section's own element while the note shows.
 */
function AtSectionHead(props: { section: HTMLElement; children: ReactNode }) {
  const { section } = props;
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const div = document.createElement('div');
    div.dataset.bedrockSection = section.dataset.testid ?? '';
    const body = [...section.children].find((child) => child.tagName === 'DIV') ?? null;
    section.insertBefore(div, body);
    setSlot(div);
    return () => {
      div.remove();
      setSlot(null);
    };
  }, [section]);
  return slot === null ? null : createPortal(props.children, slot);
}

/**
 * The Name section's notes (ADR 0160 D3 as found): the element's name on Bedrock changed or
 * refused, **Fix it** through the rename with references when a name Bedrock takes is free, and
 * under More options a Bedrock id field kept to Bedrock's rules as the user types. Gone once the
 * name keeps the rule.
 */
export function BedrockNameNotes(props: {
  notes: ElementNotes;
  session: BedrockNotesSession;
  element: Pick<Element, 'id' | 'kind'>;
}) {
  const { notes, session, element } = props;
  const state = useBedrockPlan(session);
  const rules = useIdentifierRules(session);
  const project = session.snapshot.project;
  const planned = planElement(state, element);
  const safe =
    state.kind === 'ready' && planned !== undefined && project !== null
      ? bedrockSafeId(element, planned, state.plan, project, rules)
      : undefined;
  const rename = (newId: string): void => {
    const error = renameForBedrock(session, element, newId);
    if (error !== null) say(error);
  };
  return (
    <div
      data-testid="bedrock-name-notes"
      className="flex flex-col gap-1 rounded border border-warning px-2 py-1 text-xs"
    >
      {notes.name.map((note) => (
        <p key={note.text} data-testid="bedrock-name-note">
          {note.text}
        </p>
      ))}
      {safe !== undefined && (
        <Button
          className="self-start"
          data-testid="bedrock-name-fix"
          title={`Its id becomes ${safe}; everything that uses it changes too.`}
          onClick={() => rename(safe)}
        >
          Fix it: {BEDROCK_RENAME_FIX_LABEL}
        </Button>
      )}
      {rules !== undefined && (
        <InMore fallbackKey="bedrock-name">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span aria-hidden>Id on Bedrock</span>
            <IdInput
              value={safe ?? element.id}
              label="Id on Bedrock"
              testId="bedrock-name-input"
              keep={(text) => keepToBedrockName(text, rules)}
              onCommit={rename}
            />
          </div>
          <p className="text-muted text-xs">
            It keeps to Bedrock's rules as you type: lower-case letters, digits and{' '}
            {rules.replacement}. Everything that uses it changes too.
          </p>
        </InMore>
      )}
    </div>
  );
}

/**
 * The Studio with Bedrock's notes (see the module comment): `children` is the Studio, given the
 * element's notes; the head, the sections' and the Name section's notes follow the plan and the
 * screen.
 */
export function BedrockStudio(props: {
  session: BedrockNotesSession;
  element: Pick<Element, 'id' | 'kind' | 'data'>;
  children?: ReactNode;
}) {
  const { session, element } = props;
  const state = useBedrockPlan(session);
  const planned = planElement(state, element);
  const notes = useMemo(() => elementNotes(element, planned), [element, planned]);
  const [studio, setStudio] = useState<HTMLElement | null>(null);
  const [screen, setScreen] = useState<OnScreen | null>(null);
  useLayoutEffect(() => {
    if (notes === null) {
      setScreen(null);
      return undefined;
    }
    const update = (): void => {
      const next = onScreen(notes, studio);
      setScreen((now) => (now !== null && sameScreen(now, next) ? now : next));
    };
    update();
    if (studio === null || typeof MutationObserver === 'undefined') return undefined;
    const observer = new MutationObserver(update);
    observer.observe(studio, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [notes, studio]);
  const shown = notes === null ? null : screen;
  return (
    <>
      {shown !== null && shown.lines.length > 0 && (
        <aside
          aria-label="On Bedrock"
          data-testid="bedrock-head-notes"
          className="mb-2 flex flex-col gap-0.5 rounded border border-warning bg-note px-2 py-1 text-sm"
        >
          <b>On Bedrock</b>
          <ul className="flex flex-col gap-0.5 text-xs">
            {shown.lines.map((line) => (
              <li key={line} data-testid="bedrock-head-note">
                {line}
              </li>
            ))}
          </ul>
        </aside>
      )}
      {notes !== null &&
        [...(shown?.sections ?? [])].map(([id, section]) => (
          <AtSectionHead key={id} section={section}>
            <ul className="text-warning text-xs" data-testid={`bedrock-section-${id}`}>
              {(notes.sections.get(id) ?? []).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </AtSectionHead>
        ))}
      {notes !== null && shown !== null && shown.name !== null && (
        <AtSectionHead section={shown.name}>
          <BedrockNameNotes notes={notes} session={session} element={element} />
        </AtSectionHead>
      )}
      <div ref={setStudio}>
        <FormNotesContext.Provider value={notes}>{props.children}</FormNotesContext.Provider>
      </div>
    </>
  );
}

/**
 * A note at a Studio's own field (ADR 0160 D3), for a Studio that draws its fields itself: the
 * open element's notes at `at`, or nothing. The Studio's head then leaves them out.
 */
export function FieldNote({ at }: { at: string }) {
  const notes = useContext(FormNotesContext)?.fields.get(at);
  if (notes === undefined) return null;
  return (
    <ul className="text-warning text-xs" data-bedrock-note={at}>
      {notes.map((note) => (
        <li key={note.message}>{note.message}</li>
      ))}
    </ul>
  );
}

/** A Bedrock name's **Fix it** in Things to fix, ready to run. */
export interface BedrockFix {
  readonly label: string;
  readonly title?: string;
  run(): void;
}

/** The display name of a thing in the mod. */
function thingNameIn(project: Project) {
  return (element: { readonly id: string; readonly kind: string }): string => {
    const found = findProjectElement(project, element.id, element.kind);
    return found === undefined ? wordsOfId(element.id) : displayNameOf(found);
  };
}

/**
 * Things to fix with Bedrock's lines (ADR 0160 D3): `band` drawn over the problems it was given
 * and the plan's lines, with each name's **Fix it**; it follows each plan.
 */
export function BedrockThings(props: {
  session: BedrockNotesSession;
  band: ComponentType<ThingsToFixProps>;
  props: ThingsToFixProps;
}) {
  const { session, band: Band, props: given } = props;
  const { project } = given;
  const state = useBedrockPlan(session);
  const rules = useIdentifierRules(session);
  const lines = useMemo(() => {
    const edition = project === null ? 'java' : projectEdition(project.settings);
    const problems: Problem[] = [];
    const fixes = new Map<Problem, BedrockFix>();
    if (state.kind !== 'ready' || project === null || edition === 'java') {
      return { problems, fixes };
    }
    const findings = bedrockProblems({
      project,
      plan: state.plan,
      edition,
      rules,
      thingName: thingNameIn(project),
    });
    for (const { problem, fix } of findings) {
      problems.push(problem);
      if (fix === undefined) continue;
      fixes.set(problem, {
        label: BEDROCK_RENAME_FIX_LABEL,
        title: `Its id becomes ${fix.newId}; everything that uses it changes too.`,
        run: () => {
          const error = renameForBedrock(session, fix.element, fix.newId);
          if (error !== null) say(error);
        },
      });
    }
    return { problems, fixes };
  }, [state, project, rules, session]);
  return (
    <Band {...given} problems={[...given.problems, ...lines.problems]} bedrockFixes={lines.fixes} />
  );
}

/** What the editor and Things to fix ask of this chunk, by slot. */
export type BedrockNotesProps =
  | ({ slot: 'studio' } & Parameters<typeof BedrockStudio>[0])
  | ({ slot: 'things' } & Parameters<typeof BedrockThings>[0]);

/** The chunk's one door: the Studio with its notes, and Things to fix with Bedrock's lines. */
export default function BedrockNotes(props: BedrockNotesProps) {
  return props.slot === 'studio' ? <BedrockStudio {...props} /> : <BedrockThings {...props} />;
}
