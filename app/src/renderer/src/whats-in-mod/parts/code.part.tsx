/**
 * **Its code**, a part of the page **What this mod does** (ADR 0151 D10; B1250), found by the
 * page's parts registry (`parts/index.ts`'s glob, B1248): a brought-in mod's code listed by name,
 * never read. The entry points by kind (when each runs, or which other mod reads it) with their
 * class names; each Mixin configuration with the classes its Mixins change, in words
 * (`bring-in/mixin-words.ts`: "Changes how zombies work"; the targets read from each Mixin
 * class's `@Mixin` annotation by main's bring-in process, never a method body); the access
 * widener's name; the jars inside it by name and size (never opened); and the line that says its
 * code is not shown, with **See its source code** when the mod names a source link. MSM ships no
 * decompiler and never decompiles (vetoable default 5).
 *
 * What the part shows is the jar's own, read once from the copy of the original
 * (`mod.part.tsx`'s {@link readModFile}); it changes only when the mod is brought in again.
 *
 * @packageDocumentation
 */

import type { ModMeta } from '@msm/interop';
import type { BringInMixinConfig, BringInMixinSide } from '../../../../shared/bring-in';
import { entryKindWords, isOwnEntryKind } from '../../bring-in/loaders';
import { mixinSentences, simpleClassName } from '../../bring-in/mixin-words';
import type { ModFileInfo } from '../../bring-in/mod-things';
import { MoreOptions } from '../../components/ui/MoreOptions';
import type { WhatsInModPart, WhatsInModPartProps } from '.';
import { type ModFileState, modRecordOf, useModFile, webLink } from './mod.part';

/** The part's place on the page (B1248's table: 80 to 89). */
export const CODE_PART = Object.freeze({ id: 'mod-code', title: 'Its code', order: 84 });

/** The line every mod's code part says (D10). */
export const CODE_NOT_SHOWN_WORDS =
  'What its code does is not shown: MSM does not read or decompile Java code.';

const headingClass = 'm-0 font-semibold text-sm';

/** A size in words: `640 bytes`, `12 KB`, `3.4 MB`. */
export function sizeWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 10 ? Math.round(kb) : kb.toFixed(1).replace(/\.0$/, '')} KB`;
  const mb = kb / 1024;
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1).replace(/\.0$/, '')} MB`;
}

/** Where a Mixin configuration's changes apply, in words. */
function sideWords(environment: string | null, side: BringInMixinSide): string | undefined {
  const where = side === 'both' ? environment : side;
  if (where === 'client') return 'On players’ computers only';
  if (where === 'server') return 'On servers only';
  return undefined;
}

/** One configuration's changes in words, by where they apply. */
export interface MixinGroupWords {
  readonly where: string | undefined;
  readonly sentences: readonly string[];
}

/** A Mixin configuration's changes in words, grouped by side (both sides first). */
export function mixinGroups(config: BringInMixinConfig): MixinGroupWords[] {
  const out: MixinGroupWords[] = [];
  for (const side of ['both', 'client', 'server'] as const) {
    const targets = config.classes
      .filter((each) => each.side === side)
      .flatMap((each) => each.targets ?? []);
    if (targets.length === 0) continue;
    out.push({ where: sideWords(config.environment, side), sentences: mixinSentences(targets) });
  }
  return out;
}

/** The last segment of a path in a jar. */
function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** The first source link the mod's descriptions name, as a web address. */
export function sourceLinkOf(metas: readonly ModMeta[]): string | null {
  for (const meta of metas) {
    const link = webLink(meta.contact.sources);
    if (link !== null) return link;
  }
  return null;
}

function EntryPoints(props: { metas: readonly ModMeta[] }) {
  const entries = props.metas.flatMap((meta) => meta.entrypoints);
  if (entries.length === 0) return null;
  const sorted = [...entries].sort(
    (a, b) => Number(isOwnEntryKind(b.kind)) - Number(isOwnEntryKind(a.kind)),
  );
  return (
    <div className="flex flex-col gap-1" data-testid="mod-code-entries">
      <h4 className={headingClass}>Where its code starts</h4>
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm">
        {sorted.map((entry) => (
          <li key={entry.kind} data-testid="mod-code-entry">
            {entryKindWords(entry.kind)}:{' '}
            <span className="text-muted">
              {entry.classNames
                .map((name) => simpleClassName(name.split('::')[0] ?? name))
                .join(', ')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Mixins(props: { info: ModFileInfo }) {
  const { mixins, mixinsCut } = props.info.mod;
  if (mixins.length === 0) return null;
  const count = mixins.reduce((sum, config) => sum + config.classes.length, 0);
  return (
    <div className="flex flex-col gap-1" data-testid="mod-code-mixins">
      <h4 className={headingClass}>What it changes in Minecraft’s code</h4>
      <p className="m-0 text-muted text-sm">
        {count === 1 ? '1 Mixin' : `${count.toLocaleString('en-GB')} Mixins`} in{' '}
        {mixins.length === 1 ? '1 Mixin file' : `${mixins.length} Mixin files`}: each names the
        classes it changes, not how it changes them.
      </p>
      {mixins.map((config) => {
        const groups = mixinGroups(config);
        const unread = config.classes.filter((each) => each.targets === null).length;
        return (
          <div key={config.config} className="flex flex-col gap-0.5" data-testid="mod-code-mixin">
            {config.unreadable ? (
              <p className="m-0 text-sm">
                The Mixin file {fileName(config.config)} could not be read.
              </p>
            ) : null}
            {groups.map((group) => (
              <div key={group.where ?? 'both'} className="flex flex-col gap-0.5">
                {group.where === undefined ? null : (
                  <span className="text-muted text-xs">{group.where}:</span>
                )}
                <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5 text-sm">
                  {group.sentences.map((sentence) => (
                    <li key={sentence} data-testid="mod-code-change">
                      {sentence}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {unread === 0 ? null : (
              <p className="m-0 text-muted text-xs">
                {unread === 1
                  ? '1 Mixin could not be read for what it changes.'
                  : `${unread} Mixins could not be read for what they change.`}
              </p>
            )}
          </div>
        );
      })}
      {mixinsCut ? (
        <p className="m-0 text-muted text-xs">It has more Mixins than are listed here.</p>
      ) : null}
    </div>
  );
}

/** The part for a mod's jar state (exported for the tests). */
export function ModCode(props: { readonly file: ModFileState }) {
  const { file } = props;
  if (file.state === 'none') return null;
  const info = file.state === 'read' ? file.info : null;
  const metas = info?.mod.meta ?? [];
  const source = sourceLinkOf(metas);
  const widener = metas.find((meta) => meta.accessWidener !== null)?.accessWidener ?? null;
  return (
    <section
      aria-label={CODE_PART.title}
      className="flex flex-col gap-2"
      data-testid="mod-code"
      data-state={file.state}
    >
      <p className="m-0 text-sm" data-testid="mod-code-not-shown">
        {CODE_NOT_SHOWN_WORDS}
      </p>
      {source === null ? null : (
        <a
          href={source}
          target="_blank"
          rel="noreferrer"
          className="self-start text-accent text-sm underline-offset-2 hover:underline"
          data-testid="mod-code-source"
        >
          See its source code
        </a>
      )}
      {file.state === 'reading' ? (
        <p className="m-0 text-muted text-sm">Reading the names in its code…</p>
      ) : info === null ? (
        <p className="m-0 text-muted text-sm" data-testid="mod-code-unread">
          {file.state === 'no-copy'
            ? 'No copy of the original was kept, so its code cannot be listed.'
            : 'Its code could not be listed.'}
        </p>
      ) : (
        <>
          <p className="m-0 text-muted text-sm" data-testid="mod-code-classes">
            {info.classes === 0
              ? 'It holds no Java classes: everything it does is in its files.'
              : `It holds ${info.classes === 1 ? '1 Java class' : `${info.classes.toLocaleString('en-GB')} Java classes`}.`}
            {info.otherFiles === 0
              ? ''
              : ` Beside them, ${info.otherFiles === 1 ? '1 file' : `${info.otherFiles.toLocaleString('en-GB')} files`} its code reads.`}
          </p>
          <EntryPoints metas={metas} />
          <Mixins info={info} />
          {widener === null ? null : (
            <p className="m-0 text-sm" data-testid="mod-code-widener">
              It opens parts of Minecraft’s code that are usually closed to mods, as its file{' '}
              {fileName(widener)} lists.
            </p>
          )}
          {info.nested.length === 0 ? null : (
            <div className="flex flex-col gap-1" data-testid="mod-code-nested">
              <h4 className={headingClass}>Mods and libraries inside it</h4>
              <p className="m-0 text-muted text-xs">Listed by name only: MSM never opens them.</p>
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm">
                {info.nested.map((jar) => (
                  <li key={jar.path} data-testid="mod-code-nested-jar">
                    {fileName(jar.path)} <span className="text-muted">({sizeWords(jar.size)})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <MoreOptions storageKey="mod-code" autoOpen={false}>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0 font-mono text-muted text-xs">
              {metas.flatMap((meta) =>
                meta.entrypoints.flatMap((entry) =>
                  entry.classNames.map((name) => (
                    <li key={`entry ${entry.kind} ${name}`} className="break-all">
                      {entry.kind}: {name}
                    </li>
                  )),
                ),
              )}
              {info.mod.mixins.flatMap((config) => [
                <li key={`config ${config.config}`} className="break-all">
                  {config.config}
                </li>,
                ...config.classes.map((each) => (
                  <li key={`mixin ${config.config} ${each.name}`} className="break-all pl-3">
                    {each.name} → {(each.targets ?? []).join(', ') || '?'}
                  </li>
                )),
              ])}
              {widener === null ? null : <li className="break-all">{widener}</li>}
              {info.nested.map((jar) => (
                <li key={`jar ${jar.path}`} className="break-all">
                  {jar.path}
                </li>
              ))}
            </ul>
          </MoreOptions>
        </>
      )}
    </section>
  );
}

function ModCodeOnPage(props: WhatsInModPartProps) {
  const file = useModFile(props.host);
  return <ModCode file={file} />;
}

export const part: WhatsInModPart = {
  ...CODE_PART,
  shows: (_model, host) => modRecordOf(host.project) !== undefined,
  Part: ModCodeOnPage,
};
