/**
 * **What this pack is made of** (ADR 0151 D4 to D6): B1242's report as the review shows it. The
 * groups the files come in as, with their counts (and how many change Minecraft's own), the plain
 * sentences under them, **Kept as is** and **Left out** with their reasons. No id or path shows by
 * default: the other mods' names and every kept or left-out file's path are under **More
 * options** (ADR 0130 D3).
 *
 * Test ids: `bring-in-made-of`, `bring-in-made-of-group-<id>`, `bring-in-made-of-sentences`,
 * `bring-in-kept`, `bring-in-left-out`.
 *
 * @packageDocumentation
 */

import type { MadeOfReason, MadeOfReport } from '../../bring-in/report';
import { filesWords } from '../../bring-in/report';
import { MoreOptions } from '../ui/MoreOptions';

const headingClass = 'm-0 font-semibold text-sm';

/** One reason's line: its words and how many files. */
function ReasonLine<Id extends string>(props: { reason: MadeOfReason<Id> }) {
  return (
    <li className="text-sm">
      {props.reason.words} <span className="text-muted">({filesWords(props.reason.count)})</span>
    </li>
  );
}

/** A reason's files, under More options. */
function ReasonFiles<Id extends string>(props: { reason: MadeOfReason<Id> }) {
  return (
    <li className="flex flex-col gap-0.5">
      <span className="text-sm">{props.reason.words}</span>
      <ul className="m-0 list-none p-0 font-mono text-muted text-xs">
        {props.reason.paths.map((path) => (
          <li key={path} className="break-all">
            {path}
          </li>
        ))}
      </ul>
    </li>
  );
}

/** The report. `isMod` names a mod as a mod in the heading. */
export function MadeOf(props: { report: MadeOfReport; isMod: boolean }) {
  const { report } = props;
  const thing = props.isMod ? 'mod' : 'pack';
  return (
    <section
      className="flex flex-col gap-2"
      aria-label={`What this ${thing} is made of`}
      data-testid="bring-in-made-of"
    >
      <h4 className={headingClass}>What this {thing} is made of</h4>
      {report.groups.length === 0 ? (
        <p className="m-0 text-muted text-sm">Nothing in it becomes something you can change.</p>
      ) : (
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-4 gap-y-1 p-0">
          {report.groups.map((group) => (
            <li
              key={group.id}
              className="flex items-baseline justify-between gap-2 border-border border-b py-0.5 text-sm"
              data-testid={`bring-in-made-of-group-${group.id}`}
            >
              <span>{group.label}</span>
              <span className="text-muted tabular-nums">
                {group.count.toLocaleString('en-GB')}
                {group.changesMinecraft > 0
                  ? `, ${group.changesMinecraft.toLocaleString('en-GB')} of them Minecraft’s own`
                  : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      {report.sentences.length > 0 && (
        <ul
          className="m-0 flex list-disc flex-col gap-0.5 pl-5 text-sm"
          data-testid="bring-in-made-of-sentences"
        >
          {report.sentences.map((sentence) => (
            <li key={sentence}>{sentence}</li>
          ))}
        </ul>
      )}
      {report.keptCount > 0 && (
        <div className="flex flex-col gap-1" data-testid="bring-in-kept">
          <h5 className={headingClass}>Kept as is ({filesWords(report.keptCount)})</h5>
          <p className="m-0 text-muted text-xs">
            These come along unchanged and go back into the pack when you export it.
          </p>
          <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5">
            {report.kept.map((reason) => (
              <ReasonLine key={reason.words} reason={reason} />
            ))}
          </ul>
        </div>
      )}
      {report.leftOutCount > 0 && (
        <div className="flex flex-col gap-1" data-testid="bring-in-left-out">
          <h5 className={headingClass}>Left out ({filesWords(report.leftOutCount)})</h5>
          <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5">
            {report.leftOut.map((reason) => (
              <ReasonLine key={reason.words} reason={reason} />
            ))}
          </ul>
        </div>
      )}
      {(report.keptCount > 0 || report.leftOutCount > 0 || report.otherMods.length > 0) && (
        <MoreOptions storageKey="bring-in-files" label="Show the files" autoOpen={false}>
          {report.otherMods.length > 0 && (
            <div className="flex flex-col gap-0.5" data-testid="bring-in-other-mods">
              <span className="text-sm">Things of other mods it changes</span>
              <ul className="m-0 list-none p-0 font-mono text-muted text-xs">
                {report.otherMods.map((mod) => (
                  <li key={mod.namespace}>
                    {mod.namespace}: {filesWords(mod.count)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {[...report.kept, ...report.leftOut].map((reason) => (
              <ReasonFiles key={`${reason.id} ${reason.words}`} reason={reason} />
            ))}
          </ul>
        </MoreOptions>
      )}
    </section>
  );
}
