/**
 * "New" (ADR 0083 D6, ADR 0130 D5): a mod by its name only, in `<parent>/<name>`. Split from
 * `NewProjectDialog.tsx` (B1379) so the window's first paint holds it without the starter dialog,
 * which the window loads on first use.
 *
 * @packageDocumentation
 */

import type { ProjectLoader } from '@msm/core';
import { Dialog } from 'radix-ui';
import { type FormEvent, lazy, Suspense, useId, useState } from 'react';
import { Button } from './ui/Button';
import { DialogContent, DialogRoot } from './ui/DialogContent';
import { MoreOptions } from './ui/MoreOptions';
import type { LoaderFacts } from './wizard/loader-choice';

/** **Which mod loader is it for?**, loaded when More options opens (ADR 0159 D6). */
const NewModLoaders = lazy(() => import('./wizard/LoaderChoice'));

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
  /**
   * The version a new mod is made for, for More options' **Which mod loader is it for?** (ADR
   * 0159 D6); the question is hidden when absent.
   */
  loaderFacts?: LoaderFacts | undefined;
  /**
   * Creates the mod in `folder`, with `loaders` when the user chose NeoForge or Both (absent for
   * Fabric); rejects or resolves with an error message to show.
   */
  onCreate(folder: string, name: string, loaders?: ProjectLoader[]): Promise<string | null>;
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
  // The loaders chosen in More options; `undefined` is Fabric, which writes no setting.
  const [loaders, setLoaders] = useState<ProjectLoader[]>();
  const nameId = useId();
  const facts = props.loaderFacts;

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const problem = modNameError(name);
    if (problem !== null) {
      setError(problem);
      return;
    }
    setBusy(true);
    (loaders === undefined
      ? props.onCreate(modFolder(parent, name), name.trim())
      : props.onCreate(modFolder(parent, name), name.trim(), loaders)
    ).then(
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
            {(props.onChooseFolder !== undefined || facts !== undefined) && (
              <MoreOptions storageKey="new-mod">
                {facts !== undefined && (
                  <Suspense fallback={null}>
                    <NewModLoaders facts={facts} loaders={loaders} onChange={setLoaders} />
                  </Suspense>
                )}
                {props.onChooseFolder !== undefined && (
                  <button
                    type="button"
                    data-testid="new-mod-choose-folder"
                    className="self-start cursor-pointer text-accent text-xs underline-offset-2 hover:underline"
                    onClick={props.onChooseFolder}
                  >
                    Use a folder of my own…
                  </button>
                )}
                {props.onChooseFolder !== undefined && (
                  <p className="text-muted text-xs">
                    Pick an empty folder; the mod is named after it, and so are the names Minecraft
                    uses inside.
                  </p>
                )}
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
