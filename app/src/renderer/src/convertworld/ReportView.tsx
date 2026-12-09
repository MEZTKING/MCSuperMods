/**
 * The end of a conversion (ADR 0146 D6 as amended by A6; B1146): the counts by dimension, **The
 * same block under Bedrock's name**, **Became another block**, **Left out**, the lines true of
 * every such run, **Open the new world's folder** and **Open the report**; or, for a run that
 * did not finish, main's words and the converter's last lines under **More options**. A lazy chunk
 * of its own inside the dialog's, loaded when a run ends. A Java
 * result in a game folder gets its top-down map (`ResultMap.tsx`, a lazy chunk).
 *
 * @packageDocumentation
 */

import { lazy, Suspense } from 'react';
import type {
  ConvertWorldPlan,
  ConvertWorldPlatform,
  ConvertWorldReport,
} from '../../../shared/convert-world';
import type { CopyBuildingPlatform } from '../../../shared/copy-building';
import { Button } from '../components/ui/Button';
import { MoreOptions } from '../components/ui/MoreOptions';
import {
  countWords,
  plannedRoute,
  type ReportLine,
  refusalTitle,
  reportView,
} from './dialog-model';

const ResultMap = lazy(() => import('./ResultMap'));

function Lines(props: { lines: readonly ReportLine[] }) {
  return (
    <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5 text-sm">
      {props.lines.map((line, index) => (
        <li key={`${line.text}-${index}`}>
          {line.text}
          {line.count === undefined ? '' : `: ${countWords(line.count)}`}
          {line.detail !== undefined && <Lines lines={line.detail} />}
        </li>
      ))}
    </ul>
  );
}

export default function ReportView(props: {
  platform: ConvertWorldPlatform;
  copyBuilding?: CopyBuildingPlatform | undefined;
  targetId: string | null;
  run: string;
  plan: ConvertWorldPlan;
  report: ConvertWorldReport;
}) {
  const { report } = props;
  if (report.state === 'running') return null;
  if (report.state !== 'done') {
    return (
      <section className="flex flex-col gap-2 text-sm" data-testid="convert-world-report">
        <p className="m-0" role="alert">
          <strong>{refusalTitle(report.code)}.</strong> {report.message}
        </p>
        <p className="m-0 text-muted">
          Your world was not changed, and no half-made world was left behind.
        </p>
        {report.lastLines.length > 0 && (
          <MoreOptions
            storageKey="convert-world-last-lines"
            label="What the converter said last"
            autoOpen={false}
          >
            <pre className="m-0 max-h-40 overflow-auto whitespace-pre-wrap rounded border border-border bg-bg p-2 text-xs">
              {report.lastLines.join('\n')}
            </pre>
          </MoreOptions>
        )}
      </section>
    );
  }
  const view = reportView(report.summary);
  const route = plannedRoute(props.plan);
  const open = (what: 'folder' | 'report'): void =>
    void props.platform.openResult({ run: props.run, what }).catch(() => {});
  const withMap =
    route?.edition === 'java' &&
    report.result.kind === 'folder' &&
    props.plan.where?.kind === 'saves' &&
    props.copyBuilding !== undefined &&
    props.targetId !== null;
  return (
    <section className="flex flex-col gap-3 text-sm" data-testid="convert-world-report">
      <p className="m-0">
        Made <strong>{report.result.name}</strong>
        {view === null ? '.' : `: ${view.from} to ${view.to}.`}
        {report.backup === null ? '' : ' Your world was backed up first.'}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <Button data-testid="convert-world-open-folder" onClick={() => open('folder')}>
          {report.result.kind === 'folder'
            ? 'Open the new world’s folder'
            : 'Show the .mcworld file'}
        </Button>
        <Button data-testid="convert-world-open-report" onClick={() => open('report')}>
          Open the report
        </Button>
      </div>
      {withMap && props.copyBuilding !== undefined && props.targetId !== null && (
        <Suspense fallback={null}>
          <ResultMap
            platform={props.copyBuilding}
            targetId={props.targetId}
            folder={report.result.path}
            place={props.plan.where?.name ?? null}
          />
        </Suspense>
      )}
      {view === null ? (
        <pre className="m-0 max-h-80 overflow-auto whitespace-pre-wrap text-xs">{report.text}</pre>
      ) : (
        <>
          {view.method !== '' && <p className="m-0 text-muted">{view.method}</p>}
          {[...view.dimensions, { dimension: 'world', name: 'The whole world', counts: view.world }]
            .filter((entry) => entry.counts.length > 0)
            .map((entry) => (
              <table key={entry.dimension} className="w-full table-fixed border-collapse text-sm">
                <caption className="text-left font-semibold">{entry.name}</caption>
                <thead>
                  <tr className="text-muted">
                    <th className="w-1/2 text-left font-normal" scope="col">
                      &nbsp;
                    </th>
                    <th className="text-right font-normal" scope="col">
                      Before
                    </th>
                    <th className="text-right font-normal" scope="col">
                      After
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {entry.counts.map((count) => (
                    <tr key={count.label}>
                      <th className="text-left font-normal" scope="row">
                        {count.label}
                      </th>
                      <td className="text-right tabular-nums">{countWords(count.source)}</td>
                      <td className="text-right tabular-nums">{countWords(count.result)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          {view.groups
            .filter((group) => group.lines.length > 0)
            .map((group) => (
              <div
                key={group.key}
                className="flex flex-col gap-1"
                data-testid={`convert-world-report-${group.key}`}
              >
                <h3 className="m-0 font-semibold text-sm">{group.title}</h3>
                <Lines lines={group.lines} />
              </div>
            ))}
          {view.notes.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="m-0 font-semibold text-sm">Good to know</h3>
              <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5 text-sm">
                {view.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
