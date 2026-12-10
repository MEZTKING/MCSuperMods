/**
 * The line list of one of Minecraft's text files (ADR 0150 D5; B1227), the picker's step for
 * **Change this in Minecraft** (or **Open my change**) on a `.txt` file of `texts/`: the title
 * screen's splash lines as a list, each line to edit or take out, **Add a line**, **Start again
 * from Minecraft's**, and the line being edited drawn as the title screen draws a splash. **Save
 * my lines** writes the whole file at Minecraft's own path in the `minecraft` namespace as one
 * undo step, as the painter's Save does for a picture; nothing is written before it.
 *
 * Test ids: `texts-step`, `texts-count`, `texts-find`, `texts-line-<n>`, `texts-out-<n>`,
 * `texts-add`, `texts-again`, `texts-save`, `texts-back`.
 *
 * @packageDocumentation
 */

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { GameTextSources } from '../../../liveviews/looks/words/game-text';
import type { MinecraftEntry } from '../../../minecraft-files/catalogue';
import { assetPathOf } from '../../../minecraft-files/copy-model';
import { textureChange } from '../../ai-pictures/texture-write';
import { fieldClass } from '../../NewElementDialog';
import { Button, primaryButtonClass } from '../../ui/Button';
import { type MinecraftFilesHost, projectChanges, readOne } from '../use-minecraft-files';
import { fileOf, isSplashes, linesDiff, linesOf, sameLines } from './lines';
import { SplashDrawing } from './SplashDrawing';

/** The namespace a change is written in. */
const MINECRAFT = 'minecraft';

/** Props of {@link TextLinesStep}. */
export interface TextLinesStepProps {
  readonly host: MinecraftFilesHost;
  readonly entry: MinecraftEntry;
  /** Reads a project file by its path (`assets/<ns>/...`), or `null`. */
  readonly readProject: ((path: string) => Promise<Uint8Array | null>) | undefined;
  readonly sources: GameTextSources;
  readonly busy: boolean;
  /** Runs the save (the dialog shows its error and closes after it). */
  onSave(save: () => Promise<void>): void;
  onBack(): void;
}

type Loaded =
  | { readonly state: 'loading' }
  | { readonly state: 'missing' }
  | { readonly state: 'ready'; readonly minecraft: string[]; readonly start: string[] };

/** The step. */
export function TextLinesStep(props: TextLinesStepProps) {
  const { host, entry, readProject, sources } = props;
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [lines, setLines] = useState<string[]>([]);
  const [selected, setSelected] = useState(0);
  const [find, setFind] = useState('');
  const findId = useId();
  const path = assetPathOf(entry);
  const changed = projectChanges(entry, host.project);

  // Read once a pick: the project changing under the open step does not reset the user's edit.
  const first = useRef({ host, readProject, changed });
  useEffect(() => {
    const { host: reader, readProject: readOwn, changed: own } = first.current;
    let live = true;
    void (async () => {
      const minecraft = await readOne(reader, entry.path);
      const yours = own
        ? ((await readOwn?.(`assets/${MINECRAFT}/${path}`).catch(() => null)) ?? null)
        : null;
      if (!live) return;
      if (minecraft === null && yours === null) {
        setLoaded({ state: 'missing' });
        return;
      }
      const theirs = minecraft === null ? [] : linesOf(minecraft);
      const start = yours === null ? theirs : linesOf(yours);
      setLoaded({ state: 'ready', minecraft: theirs, start });
      setLines(start);
    })();
    return () => {
      live = false;
    };
  }, [entry.path, path]);

  const shown = useMemo(() => {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    return lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => words.every((word) => line.toLowerCase().includes(word)));
  }, [lines, find]);

  if (loaded.state === 'loading') return <p className="text-muted text-sm">Reading it…</p>;
  if (loaded.state === 'missing') {
    return (
      <p role="status" className="text-muted text-sm">
        This file could not be read from your Minecraft.
      </p>
    );
  }
  const diff = linesDiff(loaded.minecraft, lines);
  const edited = !sameLines(lines, loaded.start);
  const splash = isSplashes(entry);
  const save = async (): Promise<void> => {
    const bytes = fileOf(lines.filter((line) => line.trim() !== ''));
    const change = textureChange(host.project, MINECRAFT, path, bytes);
    await host.apply(
      {
        items: change.items,
        writes: change.writes,
        opens: { asset: { namespace: MINECRAFT, path } },
        label: `Change Minecraft's ${entry.name}`,
      },
      'Your lines are in your mod: the game uses them. Undo takes them back.',
    );
  };
  const setLine = (index: number, text: string) =>
    setLines((before) => before.map((line, at) => (at === index ? text : line)));

  return (
    <section
      aria-label={`The lines of ${entry.name}`}
      data-testid="texts-step"
      className="flex min-h-0 flex-col gap-2"
    >
      {splash && (
        <>
          <p className="text-muted text-xs">
            The title screen shows one of these at random, in yellow beside the game&apos;s name.
          </p>
          <SplashDrawing text={lines[selected] ?? ''} sources={sources} />
        </>
      )}
      <p className="text-muted text-xs" data-testid="texts-count">
        {`${lines.length === 1 ? '1 line' : `${lines.length} lines`}: ${diff.added} added, ${diff.takenOut} taken out.`}
      </p>
      <label htmlFor={findId} className="sr-only">
        Find a line
      </label>
      <input
        id={findId}
        type="search"
        data-testid="texts-find"
        className={fieldClass}
        placeholder="Find a line"
        value={find}
        onChange={(event) => setFind(event.target.value)}
      />
      <ul className="m-0 flex max-h-72 list-none flex-col gap-1 overflow-auto p-0">
        {shown.map(({ line, index }) => (
          <li key={index} className="flex items-center gap-1">
            <input
              aria-label={`Line ${index + 1}`}
              data-testid={`texts-line-${index}`}
              className={`${fieldClass} min-w-0 flex-1`}
              value={line}
              onFocus={() => setSelected(index)}
              onChange={(event) => {
                setSelected(index);
                setLine(index, event.target.value);
              }}
            />
            <Button
              data-testid={`texts-out-${index}`}
              aria-label={`Take line ${index + 1} out`}
              onClick={() => {
                setLines((before) => before.filter((_, at) => at !== index));
                setSelected((at) => Math.max(0, at > index ? at - 1 : at));
              }}
            >
              Take it out
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          data-testid="texts-add"
          onClick={() => {
            setLines((before) => [...before, '']);
            setSelected(lines.length);
            setFind('');
          }}
        >
          Add a line
        </Button>
        <Button
          data-testid="texts-again"
          disabled={sameLines(lines, loaded.minecraft)}
          onClick={() => {
            setLines(loaded.minecraft);
            setSelected(0);
          }}
        >
          Start again from Minecraft&apos;s
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="texts-save"
          className={primaryButtonClass}
          disabled={props.busy || (!edited && changed)}
          onClick={() => props.onSave(save)}
        >
          Save my lines
        </button>
        <Button data-testid="texts-back" onClick={props.onBack}>
          Back
        </Button>
      </div>
      <p className="text-muted text-xs">
        This changes Minecraft itself, in every world that uses your pack or mod.
      </p>
    </section>
  );
}
