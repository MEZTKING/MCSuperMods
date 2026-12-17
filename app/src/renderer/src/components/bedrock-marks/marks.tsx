/**
 * **Works on Bedrock** (ADR 0160 D2, D3; B1435), loaded only in a mod made for Bedrock or both:
 *
 * - The Add dialog's mark on each template, **Goes to Bedrock**, **Goes with changes** or **Java
 *   only** with the kind's sentence: by the kind's `bedrockSupport` and, for a `partial` kind,
 *   the template's own Bedrock lowering, checked once a target and kept. Java-only templates are
 *   folded under **Java only** at the bottom and can still be added.
 * - The Creator's flows: the ones that leave nothing out (the library's marks,
 *   `@msm/plugin-library/bedrock-marks`) first, the rest under **Java only** with the reason.
 * - New project: the **Works on Bedrock** starters first.
 *
 * Test ids: `template-mark-<template id>`, `template-group-java-only`, `creator-java-only`,
 * `starter-group-bedrock`.
 *
 * @packageDocumentation
 */

import type { Element } from '@msm/core';
import type {
  BedrockAddonFacts,
  BedrockLowering,
  ElementKind,
  ElementTemplate,
  ProjectStarter,
  TargetFacts,
} from '@msm/plugin-api';
import {
  type BedrockMarks,
  bedrockMarks,
  starterMarkKey,
  worksOnBedrock,
} from '@msm/plugin-library/bedrock-marks';
import { type ComponentType, type ReactNode, useEffect, useState } from 'react';

/**
 * A kind's Bedrock support with the plugin API's documented default (`bedrockSupportOf`):
 * written here so the chunk's own imports stay type-only and few.
 */
function bedrockSupportOf(kind: Partial<ElementKind>): 'full' | 'partial' | 'none' {
  return kind.bedrockSupport ?? (kind.lowerBedrock === undefined ? 'none' : 'partial');
}

/** The heading Java-only things are folded under. */
export const JAVA_ONLY = 'Java only';

/** The marks' words. */
export const MARK_WORDS = {
  goes: 'Goes to Bedrock',
  changes: 'Goes with changes',
  'java-only': JAVA_ONLY,
} as const;

/** The sentence of a kind Bedrock has nothing like, when the kind gives none (the exporter's). */
export const NO_BEDROCK_SENTENCE =
  'This kind stays in the Java edition: Bedrock add-ons have nothing like it.';

/** A Creator flow none of whose kinds Bedrock takes. */
export const FLOW_NOTHING_LIKE = 'Bedrock add-ons have nothing like it.';

/** A Creator flow Bedrock takes part of. */
export const FLOW_PART_LEFT_OUT = 'Bedrock leaves out some of what it makes.';

/** What a template makes on Bedrock. */
export interface TemplateMark {
  readonly mark: keyof typeof MARK_WORDS;
  /** For Java only, why; for changes, what changes, in words. */
  readonly words?: string;
}

/** What working out a template's mark needs. */
export interface TemplateMarkDeps {
  kindOf(kind: string): ElementKind | undefined;
  /**
   * Why a third-party plugin's kind is left out (its Bedrock lowering is not called yet), or
   * `undefined` for a kind that is not a plugin's.
   */
  pluginKindWords(kind: string): string | undefined;
  /** The template's element as the Add dialog would make it (its id and data). */
  element(template: ElementTemplate, target: TargetFacts): Promise<Element>;
  /** The add-on facts of a target. */
  facts(targetId: string): Promise<BedrockAddonFacts>;
  /** The element's Bedrock identifier by the facts' rule. */
  bedrockId(id: string, facts: BedrockAddonFacts): string;
}

const checked = new Map<string, Promise<TemplateMark>>();

/** Forgets the templates checked so far (tests). */
export function clearTemplateMarks(): void {
  checked.clear();
}

/** A template's mark by its kind alone; `undefined` for a `partial` kind, which is checked. */
export function kindMark(
  kind: ElementKind | undefined,
  pluginWords: string | undefined,
): TemplateMark | undefined {
  if (pluginWords !== undefined) return { mark: 'java-only', words: pluginWords };
  if (kind === undefined) return { mark: 'java-only', words: NO_BEDROCK_SENTENCE };
  const support = bedrockSupportOf(kind);
  if (support === 'full') return { mark: 'goes' };
  if (support === 'none') {
    return { mark: 'java-only', words: kind.bedrockLeftOut ?? NO_BEDROCK_SENTENCE };
  }
  return undefined;
}

/**
 * A lowering's mark: the whole element left out, parts beyond its name changed, or whole. A
 * template that starts from Minecraft's own model, picture or sound (`not-checked`: the user's
 * own takes its place) goes with changes, not Java only, as the kind takes the user's own.
 */
export function loweringMark(lowering: BedrockLowering): TemplateMark {
  const whole = lowering.leftOut.find(
    (line) => line.part === undefined && line.reason !== 'not-checked',
  );
  if (whole !== undefined) return { mark: 'java-only', words: whole.words };
  const parts = lowering.leftOut.filter((line) => line.section !== 'name');
  if (parts.length === 0) return { mark: 'goes' };
  return { mark: 'changes', words: [...new Set(parts.map((line) => line.words))].join(' ') };
}

async function lowerTemplate(
  template: ElementTemplate,
  kind: ElementKind,
  target: TargetFacts,
  deps: TemplateMarkDeps,
): Promise<TemplateMark> {
  try {
    const lower = kind.lowerBedrock;
    if (lower === undefined) return { mark: 'java-only', words: NO_BEDROCK_SENTENCE };
    const facts = await deps.facts(target.id);
    const element = await deps.element(template, target);
    return loweringMark(
      await lower.call(kind, element, {
        facts,
        target,
        bedrockId: deps.bedrockId(element.id, facts),
        pictureOf: () => undefined,
        projectElement: () => undefined,
      }),
    );
  } catch {
    // Not known without the mod's own data: the kind takes part of what it holds.
    return { mark: 'changes' };
  }
}

/**
 * A template's mark on a target: by its kind's support, or for a `partial` kind by the template's
 * own Bedrock lowering, worked out once a target and template and kept.
 */
export function templateMark(
  template: ElementTemplate,
  target: TargetFacts,
  deps: TemplateMarkDeps,
): Promise<TemplateMark> {
  const kind = deps.kindOf(template.kind);
  const known = kindMark(kind, deps.pluginKindWords(template.kind));
  if (known !== undefined) return Promise.resolve(known);
  const key = `${target.id}\n${template.id}`;
  let pending = checked.get(key);
  if (pending === undefined) {
    pending = lowerTemplate(template, kind as ElementKind, target, deps);
    checked.set(key, pending);
  }
  return pending;
}

/** The templates in the order shown: Java-only ones last, each part in its order. */
export function foldTemplates(
  templates: readonly ElementTemplate[],
  marks: ReadonlyMap<string, TemplateMark>,
): { shown: ElementTemplate[]; javaOnly: ElementTemplate[] } {
  const javaOnly = (template: ElementTemplate) => marks.get(template.id)?.mark === 'java-only';
  return {
    shown: templates.filter((template) => !javaOnly(template)),
    javaOnly: templates.filter(javaOnly),
  };
}

/** Templates by category, groups in order of first appearance (as the Add dialog groups them). */
function groupsOf(templates: readonly ElementTemplate[]): [string, ElementTemplate[]][] {
  const groups = new Map<string, ElementTemplate[]>();
  for (const template of templates) {
    groups.set(template.category, [...(groups.get(template.category) ?? []), template]);
  }
  return [...groups];
}

/** What the Add dialog reads in a mod made for Bedrock. */
export interface AddMarks {
  readonly marks: ReadonlyMap<string, TemplateMark>;
  /** The groups to show: the usual ones, then **Java only**. */
  groups(visible: readonly ElementTemplate[]): [string, ElementTemplate[]][];
  /** The line under a template's sentence. */
  badge(templateId: string): ReactNode;
}

/** The words of a mark, as the template's line says them. */
export function markWords(mark: TemplateMark): string {
  return mark.mark === 'java-only' && mark.words !== undefined
    ? `${JAVA_ONLY}: ${mark.words}`
    : MARK_WORDS[mark.mark];
}

/** Every template's mark, and the dialog's groups and lines over them. */
export async function addMarks(
  templates: readonly ElementTemplate[],
  target: TargetFacts,
  deps: TemplateMarkDeps,
): Promise<AddMarks> {
  const marks = new Map<string, TemplateMark>();
  await Promise.all(
    templates.map(async (template) => {
      marks.set(template.id, await templateMark(template, target, deps));
    }),
  );
  return {
    marks,
    groups(visible) {
      const { shown, javaOnly } = foldTemplates(visible, marks);
      const groups = groupsOf(shown);
      if (javaOnly.length > 0) groups.push([JAVA_ONLY, javaOnly]);
      return groups;
    },
    badge(templateId) {
      const mark = marks.get(templateId);
      if (mark === undefined) return null;
      return (
        <span
          className={`text-sm ${mark.mark === 'goes' ? '' : 'text-muted'}`}
          data-testid={`template-mark-${templateId}`}
          {...(mark.mark === 'changes' && mark.words !== undefined ? { title: mark.words } : {})}
        >
          {markWords(mark)}
        </span>
      );
    },
  };
}

/** {@link addMarks} over the window's session and channels (loaded on first use). */
export async function windowAddMarks(
  templates: readonly ElementTemplate[],
  target: TargetFacts,
): Promise<AddMarks> {
  const { windowMarkDeps } = await import('./window-deps');
  return addMarks(templates, target, await windowMarkDeps());
}

/** A Creator flow under **Java only**, with its reason. */
export interface JavaOnlyFlow<F> {
  readonly flow: F;
  readonly reason: string;
}

/**
 * The Creator's flows in a mod made for Bedrock: the ones the library's marks say leave nothing
 * out, then the rest with the reason (none of the flow's kinds goes, or some of what it makes is
 * left out).
 */
export function splitFlows<F extends { readonly starter: ProjectStarter }>(
  flows: readonly F[],
  targetId: string,
  kindOf: (kind: string) => unknown,
  marks: BedrockMarks = bedrockMarks,
): { goes: F[]; javaOnly: JavaOnlyFlow<F>[] } {
  const goes: F[] = [];
  const javaOnly: JavaOnlyFlow<F>[] = [];
  for (const flow of flows) {
    if (worksOnBedrock(starterMarkKey(flow.starter.id), targetId, marks)) {
      goes.push(flow);
      continue;
    }
    const nothing = flow.starter.requiresKinds.every((id) => {
      const kind = kindOf(id) as ElementKind | undefined;
      return kind === undefined || bedrockSupportOf(kind) === 'none';
    });
    javaOnly.push({ flow, reason: nothing ? FLOW_NOTHING_LIKE : FLOW_PART_LEFT_OUT });
  }
  return { goes, javaOnly };
}

/** The picker's own card grid, handed in so the chunk carries no layout of its own. */
export type FlowGrid = ComponentType<{
  rows: 'all';
  cards: number;
  label: string;
  children: ReactNode;
}>;

/** The Creator's **Java only** section: each card drawn by the picker, with its reason. */
export function JavaOnlyFlows<F extends { readonly starter: ProjectStarter }>(props: {
  flows: readonly JavaOnlyFlow<F>[];
  Grid: FlowGrid;
  cards: number;
  card(flow: F, first: boolean, sentence: string): ReactNode;
}) {
  if (props.flows.length === 0) return null;
  const { Grid } = props;
  return (
    <section
      aria-labelledby="creator-java-only-heading"
      data-testid="creator-java-only"
      className="flex flex-col gap-3"
    >
      <h3 id="creator-java-only-heading" className="font-semibold text-xl">
        {JAVA_ONLY}
      </h3>
      <p className="max-w-[72ch] text-muted">
        Bedrock leaves these out. You can still make them for the Java edition.
      </p>
      <Grid rows="all" cards={props.cards} label={JAVA_ONLY}>
        {props.flows.map((entry) => (
          <li key={entry.flow.starter.id} className="flex">
            {props.card(entry.flow, false, entry.reason)}
          </li>
        ))}
      </Grid>
    </section>
  );
}

/**
 * The Creator's picker in a mod made for Bedrock: the flows that leave nothing out drawn by the
 * picker's own `render`, then **Java only**.
 */
export function CreatorMarksView<F extends { readonly starter: ProjectStarter }>(props: {
  flows: readonly F[];
  session: {
    readonly target: { readonly id: string };
    readonly registry: { get(kind: string): unknown };
  };
  Grid: FlowGrid;
  cards: number;
  card(flow: F, first: boolean, sentence?: string): ReactNode;
  render(shown: readonly F[], extra: ReactNode): ReactNode;
}) {
  const { registry } = props.session;
  const split = splitFlows(props.flows, props.session.target.id, (kind) => registry.get(kind));
  return (
    <>
      {props.render(
        split.goes,
        <JavaOnlyFlows
          flows={split.javaOnly}
          Grid={props.Grid}
          cards={props.cards}
          card={props.card}
        />,
      )}
    </>
  );
}

/**
 * The Add dialog's groups in a mod made for Bedrock: the dialog's own `view`, first without
 * marks, then with them once worked out (Java-only templates last, each with its line).
 */
export function AddMarksView(props: {
  templates: readonly ElementTemplate[];
  target: TargetFacts;
  visible: readonly ElementTemplate[];
  view(groups: [string, ElementTemplate[]][], badge?: (id: string) => ReactNode): ReactNode;
}) {
  const [marks, setMarks] = useState<AddMarks | null>(null);
  const { templates, target } = props;
  // By the templates' ids: the host makes a new list on each of its own renders.
  const ids = templates.map((template) => template.id).join('\n');
  useEffect(() => {
    let live = true;
    void windowAddMarks(templates, target).then((next) => {
      if (live) setMarks(next);
    });
    return () => {
      live = false;
    };
  }, [ids, target]);
  return (
    <>
      {marks === null
        ? props.view(groupsOf(props.visible))
        : props.view(marks.groups(props.visible), marks.badge)}
    </>
  );
}

/** New project's heading of the starters that work on Bedrock. */
export const WORKS_ON_BEDROCK = 'Works on Bedrock';

/**
 * New project in a mod made for Bedrock: the starters the marks say work on Bedrock on the
 * target, in their order, and the rest.
 */
export function bedrockFirst<O extends { readonly id: string }>(
  options: readonly O[],
  targetId: string,
  marks: BedrockMarks = bedrockMarks,
): { works: O[]; rest: O[] } {
  const works = (option: O) => worksOnBedrock(starterMarkKey(option.id), targetId, marks);
  return { works: options.filter(works), rest: options.filter((option) => !works(option)) };
}
