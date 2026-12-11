/**
 * The "Export Java project" dialog (ADR 0033): says what the eject writes, with the scripts
 * (listed by id when the project has any) and the rules that need a script going in with a copy of
 * MCSuperMods' script engine (ADR 0142 D10, B1013; worded by B1016), then hands over to the
 * host, which
 * asks for a folder and runs `session.exportJavaProject()`. Presentational: the host owns the
 * session and the export.
 *
 * @packageDocumentation
 */

import { bookRuleEntries, type RulesView } from '../session/rules-view';
import { LicenceShareLines } from './bring-in/LicenceShareLines';
import { Modal } from './NewElementDialog';
import { MoreOptions } from './ui/MoreOptions';
import { CheckOtherVersionsLine } from './upgrade/CheckOtherVersionsLine';

/** The dialog's first line: what it does, in the user's words (ADR 0130 D2). */
export const JAVA_PROJECT_DIALOG_INTRO =
  'Turns your mod into Java code in a new folder, for a programmer to keep working on. It is one way: changes made there do not come back into MCSuperMods.';

/** The plain line when the mod has scripts: how many go in with the script engine (names below). */
export function javaProjectScriptsCount(count: number): string {
  return count === 1
    ? '1 script goes in too, with a copy of MCSuperMods’ script engine to run it.'
    : `${count} scripts go in too, with a copy of MCSuperMods’ script engine to run them.`;
}

/** What the eject writes and that it is one-way. */
export const JAVA_PROJECT_DIALOG_NOTE =
  'Writes a standalone Fabric Gradle project with generated Java into a new folder. It does not depend on msm_runtime. Edits you make there do not come back into MCSuperMods. Scripts go in with a copy of MCSuperMods’ script engine (MIT) and Rhino.';

/** The second note, when the project has scripts: which ones go into the Java project. */
export function javaProjectScriptsNote(scripts: readonly string[]): string {
  const noun = scripts.length === 1 ? 'This script goes' : 'These scripts go';
  return `${noun} into the Java project: ${scripts.join(', ')}.`;
}

/** A rule that needs a script, which goes into the Java project as that script. */
export interface RuleNotInEject {
  bookId: string;
  /** The rule's key. */
  key: string;
  /** The rule's name, or its key when it has none. */
  label: string;
}

/**
 * The enabled rules that run in a generated script, book by book (books in id order): they go
 * into the eject as their scripts, while plain rules go in as events (ADR 0082 D10, ADR 0142 D10).
 */
export function rulesNotInEject(view: RulesView): RuleNotInEject[] {
  const books = [...view.books].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return books.flatMap((book) => {
    const keys = view.scriptRuleKeys(book.id);
    if (keys.size === 0) return [];
    return bookRuleEntries(book)
      .filter((entry) => entry.enabled && keys.has(entry.key))
      .map((entry) => ({ bookId: book.id, key: entry.key, label: entry.name ?? entry.key }));
  });
}

/** The note above the list of rules that go into the Java project as their scripts. */
export function javaProjectRulesNote(count: number): string {
  return count === 1
    ? 'This rule needs a script, which goes into the Java project with your scripts. Rules without logic are in it as events.'
    : 'These rules need a script, which goes into the Java project with your scripts. Rules without logic are in it as events.';
}

/** The toast after a successful export. */
export function javaProjectWrittenMessage(location: string): string {
  return `Java project written to ${location}`;
}

/** The label of the toast's action that reveals the written folder. */
export const JAVA_PROJECT_REVEAL_LABEL = 'Reveal';

/** The problem code of a target folder that already holds files (ADR 0033 D4). */
export const FOLDER_NOT_EMPTY_CODE = 'export.folder-not-empty';

export interface ExportJavaProjectDialogProps {
  /** The ids of the project's scripts, which go into the Java project. */
  scripts: readonly string[];
  /** The rules that go in as their scripts ({@link rulesNotInEject}). */
  rules?: readonly RuleNotInEject[];
  /** Asks for the folder and runs the export. */
  onExport(): void;
  onClose(): void;
  /** Opens **Move to another Minecraft version** at its other versions (ADR 0136 D7). */
  onCheckOtherVersions?(): void;
}

export function ExportJavaProjectDialog({
  scripts,
  rules = [],
  onExport,
  onClose,
  onCheckOtherVersions,
}: ExportJavaProjectDialogProps) {
  return (
    <Modal
      title="Export Java project"
      error={null}
      size="medium"
      testId="java-project-dialog"
      submitLabel="Choose folder…"
      onCancel={onClose}
      onSubmit={onExport}
    >
      <p className="text-sm" data-testid="java-project-dialog-intro">
        {JAVA_PROJECT_DIALOG_INTRO}
      </p>
      {scripts.length > 0 && (
        <p className="text-muted text-sm" data-testid="java-project-scripts-count">
          {javaProjectScriptsCount(scripts.length)}
        </p>
      )}
      {rules.length > 0 && (
        <div className="flex flex-col gap-1 text-sm" data-testid="java-project-rules-note">
          <p className="text-muted">{javaProjectRulesNote(rules.length)}</p>
          <ul className="list-disc pl-5">
            {rules.map((rule) => (
              <li key={`${rule.bookId}#${rule.key}`} data-testid={`java-project-rule-${rule.key}`}>
                {rule.label}
              </li>
            ))}
          </ul>
        </div>
      )}
      <LicenceShareLines testId="java-project-licence" />
      <MoreOptions storageKey="dialog-java-project">
        <p className="text-muted text-sm" data-testid="java-project-note">
          {JAVA_PROJECT_DIALOG_NOTE}
        </p>
        {scripts.length > 0 && (
          <p className="text-muted text-sm" data-testid="java-project-scripts-note">
            {javaProjectScriptsNote(scripts)}
          </p>
        )}
        {rules.length > 0 && (
          <p className="text-muted text-sm" data-testid="java-project-rule-books">
            {`Rule books: ${[...new Set(rules.map((rule) => rule.bookId))].join(', ')}.`}
          </p>
        )}
        {onCheckOtherVersions && (
          <CheckOtherVersionsLine
            onOpen={onCheckOtherVersions}
            testId="java-project-other-versions"
          />
        )}
      </MoreOptions>
    </Modal>
  );
}
