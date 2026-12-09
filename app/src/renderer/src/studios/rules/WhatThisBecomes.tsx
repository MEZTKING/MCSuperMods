/**
 * "What this becomes" (ADR 0082 D7 (a), Advanced only): the events the book's rules add to their
 * things and the script it needs, read-only, compiled here with `compileRuleBooks` exactly as the
 * expander compiles them on export (every book of the project together, so shared events match).
 *
 * Under them, what each enabled rule does where MSM's Fabric mod is not (ADR 0144 D10, B1104):
 * "On a Paper server: …" and "In a data pack or a Map: …", from `ruleRoutes` asked for each
 * host, the one answer the lowering, the sidecar and the exporters share. The Fabric lines above
 * are as they were. The Studio shows this drawer under **More options**, so routes may be named.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import {
  compileRuleBooks,
  DATAPACK_NEEDS,
  RULES_KIND,
  type RuleRoute,
  ruleRoutes,
} from '@msm/plugin-rules';
import { useMemo } from 'react';

/** What a book compiles to: its patches by thing, and its script lines. */
export interface BookOutput {
  readonly patches: readonly { elementId: string; path: string; value: string }[];
  readonly script: readonly string[] | null;
}

/** One enabled rule of the book on the hosts without MSM's Fabric mod. */
export interface RuleOnHosts {
  readonly key: string;
  /** The rule in plain words. */
  readonly sentence: string;
  /** What follows "On a Paper server: ". */
  readonly paper: string;
  /** What follows "In a data pack or a Map: ". */
  readonly dataPack: string;
}

/** The words of the host lines. */
export const HOST_WORDS = Object.freeze({
  heading: 'Without MSM’s Fabric mod',
  paper: 'On a Paper server',
  dataPack: 'In a data pack or a Map',
  none: 'No rule is turned on.',
  byPlugin: 'runs by the plugin, as a script.',
  byEvent: 'runs by the plugin, as its command’s event.',
  asFunction: 'plays as a data pack function, even without the plugin.',
  inPack: 'plays as a data pack function, with no mod and no plugin.',
  leftOut: 'left out.',
});

const curly = (text: string): string => text.replaceAll("'", '’');

/** What follows "On a Paper server: " for a rule's row on the host `paper`. */
export function paperLine(row: RuleRoute): string {
  if (!row.runs) return `${HOST_WORDS.leftOut} ${curly(row.needs ?? '')}`.trim();
  if (row.route === 'function') return HOST_WORDS.asFunction;
  return row.route === 'event' ? HOST_WORDS.byEvent : HOST_WORDS.byPlugin;
}

/** What follows "In a data pack or a Map: " for a rule's row on the host `vanilla`. */
export function dataPackLine(row: RuleRoute): string {
  return row.runs
    ? HOST_WORDS.inPack
    : `${HOST_WORDS.leftOut} ${curly(row.needs ?? DATAPACK_NEEDS)}`;
}

/** Book `bookId`'s enabled rules on a Paper server and in a data pack, in rule order. */
export function bookOnHosts(project: Project, bookId: string, target: TargetFacts): RuleOnHosts[] {
  const elements: Element[] = project.namespaces.flatMap((namespace) => namespace.elements);
  const books = elements
    .filter((element) => element.kind === RULES_KIND)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const id = bookId as Element['id'];
  const onPaper = ruleRoutes(books, elements, target, 'paper').byBook.get(id) ?? [];
  const inPack = ruleRoutes(books, elements, target, 'vanilla').byBook.get(id) ?? [];
  return onPaper.map((row, index) => ({
    key: row.key,
    sentence: curly(row.sentence),
    paper: paperLine(row),
    // Both answers list the same enabled rules in the same order.
    dataPack: dataPackLine(inPack[index] ?? { ...row, runs: false }),
  }));
}

/** Compiles the project's books and keeps book `bookId`'s part. */
export function bookOutput(project: Project, bookId: string, target: TargetFacts): BookOutput {
  const elements: Element[] = project.namespaces.flatMap((namespace) => namespace.elements);
  const books = elements
    .filter((element) => element.kind === RULES_KIND)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const result = compileRuleBooks(books, elements, target);
  return {
    patches: result.patches
      .filter((patch) => patch.origin.elementId === bookId)
      .map((patch) => ({
        elementId: patch.elementId,
        path: patch.path.join('/'),
        value: JSON.stringify(patch.value, null, 2),
      })),
    script: result.scripts.get(bookId as Element['id']) ?? null,
  };
}

/** The read-only drawer. */
export function WhatThisBecomes(props: { project: Project; bookId: string; target: TargetFacts }) {
  const output = useMemo(() => {
    try {
      return bookOutput(props.project, props.bookId, props.target);
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error));
    }
  }, [props.project, props.bookId, props.target]);
  const hosts = useMemo(() => {
    try {
      return bookOnHosts(props.project, props.bookId, props.target);
    } catch {
      // A book the compiler refuses is said above; the host lines wait for it to be mended.
      return null;
    }
  }, [props.project, props.bookId, props.target]);
  return (
    <details className="rounded border border-border p-2" data-testid="rules-what-this-becomes">
      <summary className="cursor-pointer font-semibold">What this becomes</summary>
      {output instanceof Error ? (
        <p className="text-error">The rules could not be compiled: {output.message}</p>
      ) : (
        <div className="mt-2 flex flex-col gap-2 text-xs">
          <p className="text-muted">
            Made from the rules when the mod is exported; edit the rules, not these.
          </p>
          {output.patches.length === 0 ? (
            <p className="text-muted">No events: no rule is on one of your things yet.</p>
          ) : (
            output.patches.map((patch) => (
              <section
                key={`${patch.elementId}#${patch.path}`}
                aria-label={`${patch.elementId} ${patch.path}`}
              >
                <p className="font-mono">
                  {patch.elementId} · {patch.path}
                </p>
                <pre className="max-h-64 overflow-auto rounded bg-panel p-1.5 font-mono">
                  {patch.value}
                </pre>
              </section>
            ))
          )}
          {output.script === null ? (
            <p className="text-muted" data-testid="rules-no-script">
              No script: every rule here becomes plain events.
            </p>
          ) : (
            <section aria-label="Generated script">
              <p className="font-semibold">Script</p>
              <pre
                className="max-h-96 overflow-auto rounded bg-panel p-1.5 font-mono"
                data-testid="rules-script"
              >
                {output.script.join('\n')}
              </pre>
            </section>
          )}
          {hosts !== null && (
            <section
              aria-label={HOST_WORDS.heading}
              className="flex flex-col gap-1"
              data-testid="rules-on-hosts"
            >
              <p className="font-semibold">{HOST_WORDS.heading}</p>
              {hosts.length === 0 ? (
                <p className="text-muted">{HOST_WORDS.none}</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {hosts.map((rule, index) => (
                    // A hand-edited book may repeat a key; the place in the list is the rule's.
                    <li key={index} data-testid="rules-on-hosts-rule">
                      <p>{rule.sentence}</p>
                      <p className="text-muted" data-testid="rules-on-paper">
                        {HOST_WORDS.paper}: {rule.paper}
                      </p>
                      <p className="text-muted" data-testid="rules-in-data-pack">
                        {HOST_WORDS.dataPack}: {rule.dataPack}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}
    </details>
  );
}
