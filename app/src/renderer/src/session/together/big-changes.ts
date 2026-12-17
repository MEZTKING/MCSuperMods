/**
 * Big changes while working together (ADR 0162 D5 and D-l, brief B1477): ADR 0153 D3's list of
 * actions that make a history point before they run, which is every
 * `applyChangeset(…, { history: { before } })` (the AI helper's Apply, a plugin's changes, the
 * Creator's Update, bringing one thing back, Add to my open mod), a version move and going back,
 * plus **Rename with references** (`ProjectSession.renameElement`) and any changeset given
 * `{ big: true }`. An action added later joins by the same option.
 *
 * While one runs on this copy its local changes go out marked big: the host's order makes the
 * others' changes wait (`HostOrder.beginBig`), and a guest's is sent only after the host's
 * **Allow** (the runner holds it, B1479).
 *
 * @packageDocumentation
 */

/** The big changes running on this copy; one nested in another (bringing back) counts once. */
export class BigChanges {
  #depth = 0;
  readonly #listeners = new Set<(label: string | null) => void>();

  /** Whether a big change is running. */
  get running(): boolean {
    return this.#depth > 0;
  }

  /**
   * Runs `run` as a big change labelled `label`; a promise it returns ends the change when it
   * settles.
   */
  run<T>(label: string, run: () => T): T {
    if (this.#depth++ === 0) this.#tell(label);
    let result: T;
    try {
      result = run();
    } catch (error) {
      this.#end();
      throw error;
    }
    if (result instanceof Promise) return result.finally(() => this.#end()) as T;
    this.#end();
    return result;
  }

  /** Called with the label when a big change starts and with `null` when it ends. */
  on(listener: (label: string | null) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #end(): void {
    if (--this.#depth === 0) this.#tell(null);
  }

  #tell(label: string | null): void {
    for (const listener of [...this.#listeners]) {
      try {
        listener(label);
      } catch {
        // A runner's listener never stops the change.
      }
    }
  }
}
