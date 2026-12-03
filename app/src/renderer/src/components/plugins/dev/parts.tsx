/**
 * The inspector's sections (B859), drawn from an {@link InspectorReport}. Each is a `<details>`
 * with a test id `inspector-<section>`; the messages list marks slow and late ones.
 *
 * @packageDocumentation
 */

import type { ReactNode } from 'react';
import { Button } from '../../ui/Button';
import { type InspectorReport, messageLine, nodeCount, treeOutline } from './report';

function Section(props: { id: string; title: string; count?: number; children: ReactNode }) {
  return (
    <details open className="flex flex-col gap-1" data-testid={`inspector-${props.id}`}>
      <summary className="cursor-pointer font-medium text-xs">
        {props.title}
        {props.count === undefined ? '' : ` (${props.count})`}
      </summary>
      <div className="flex flex-col gap-0.5 pt-1 pl-3 text-xs">{props.children}</div>
    </details>
  );
}

const None = () => <p className="m-0 text-muted">None.</p>;

const time = (at: number): string => new Date(at).toLocaleTimeString();

/** Every section of one plugin's report. */
export function InspectorSections(props: {
  report: InspectorReport;
  storageError: string | null;
  onReadStorage(): void;
}) {
  const { report } = props;
  return (
    <>
      <p className="m-0 text-xs" data-testid="inspector-state">
        {report.name} {report.version} · {report.state}
        {report.beingBuilt ? ' · being built' : ''}
        {report.path === undefined ? '' : ` · ${report.path}`}
      </p>

      <Section id="found" title="Contributions found" count={report.found.length}>
        {report.found.length === 0 ? (
          <None />
        ) : (
          report.found.map((point) => (
            <p key={point.point} className="m-0">
              <span className="font-mono">{point.point}</span>
              {point.experimental ? ' (experimental)' : ''}: {point.ids.join(', ')}
            </p>
          ))
        )}
      </Section>

      <Section id="refused" title="Contributions refused" count={report.refused.length}>
        {report.refused.length === 0 ? (
          <None />
        ) : (
          report.refused.map((problem, index) => (
            <p key={index} className="m-0 text-error">
              <span className="font-mono">{problem.code}</span>: {problem.message}
            </p>
          ))
        )}
      </Section>

      {report.beingBuilt && (
        <Section id="restarts" title="Starts after a change" count={report.restarts.length}>
          {report.restarts.length === 0 ? (
            <p className="m-0 text-muted">Save a file of the plugin and it starts again here.</p>
          ) : (
            report.restarts
              .slice()
              .reverse()
              .map((restart, index) => (
                <p key={index} className={`m-0 ${restart.ok ? '' : 'text-error'}`}>
                  {time(restart.changedAt)}: {restart.ok ? 'started again' : 'did not start'}{' '}
                  {Math.round(restart.ms)} ms after the save
                  {restart.events > 1 ? ` (${restart.events} file events, one start)` : ''}
                  {restart.message === undefined ? '' : `: ${restart.message}`}
                </p>
              ))
          )}
        </Section>
      )}

      <Section id="messages" title="Messages" count={report.messages.length}>
        <p className="m-0 text-muted">
          Each request with its time against its deadline. A view’s answer over 100 ms is slow.
          {report.slow > 0 ? ` ${report.slow} slow.` : ''}
          {report.late > 0 ? ` ${report.late} late.` : ''}
        </p>
        {report.messages.length === 0 ? (
          <None />
        ) : (
          <ol
            className="m-0 flex list-none flex-col p-0 font-mono"
            data-testid="inspector-message-list"
          >
            {report.messages
              .slice()
              .reverse()
              .map((line, index) => (
                <li
                  key={`${line.at}-${index}`}
                  data-slow={line.slow ? 'true' : undefined}
                  data-late={line.late ? 'true' : undefined}
                  className={
                    !line.ok || line.late ? 'text-error' : line.slow ? 'text-warning' : undefined
                  }
                >
                  {messageLine(line)}
                </li>
              ))}
          </ol>
        )}
      </Section>

      <Section id="permissions" title="Permissions used and denied">
        {report.permissions.length === 0 ? (
          <None />
        ) : (
          report.permissions.map((row) => (
            <p key={row.permission} className="m-0">
              <span className="font-mono">{row.permission}</span>:{' '}
              {row.granted ? 'granted' : 'not granted'}, used {row.used}
              {row.denied > 0 ? <span className="text-error">, denied {row.denied}</span> : ''}
            </p>
          ))
        )}
        {report.denied.length > 0 && (
          <ol className="m-0 flex list-none flex-col p-0 font-mono" data-testid="inspector-denied">
            {report.denied
              .slice()
              .reverse()
              .map((call, index) => (
                <li key={`${call.at}-${index}`} className="text-error">
                  {time(call.at)} {call.name}: {call.code}
                </li>
              ))}
          </ol>
        )}
      </Section>

      <Section id="views" title="View trees" count={report.views.length}>
        {report.views.length === 0 ? (
          <p className="m-0 text-muted">
            No view of this plugin has drawn since the inspector started.
          </p>
        ) : (
          report.views.map((view) => (
            <details key={view.instance} className="flex flex-col">
              <summary className="cursor-pointer font-mono">
                {view.viewId} · {view.held === null ? 0 : nodeCount(view.held.tree)} nodes ·
                revision {view.held?.revision ?? '–'}
              </summary>
              {view.lost !== undefined && (
                <p className="m-0 text-error">Not followed: {view.lost}</p>
              )}
              <pre className="m-0 overflow-auto whitespace-pre font-mono text-xs">
                {treeOutline(view.held?.tree ?? null).join('\n')}
              </pre>
            </details>
          ))
        )}
      </Section>

      <Section id="storage" title="Storage">
        {props.storageError !== null && <p className="m-0 text-error">{props.storageError}</p>}
        {report.storage === null ? (
          <p className="m-0 text-muted">Not read yet.</p>
        ) : (
          <>
            <p className="m-0">This computer: {Object.keys(report.storage.app).length} keys</p>
            <pre className="m-0 max-h-32 overflow-auto font-mono text-xs">
              {JSON.stringify(report.storage.app, null, 2)}
            </pre>
            <p className="m-0">
              This mod:{' '}
              {report.storage.project === null
                ? 'no mod is open'
                : `${Object.keys(report.storage.project).length} keys`}
            </p>
            {report.storage.project !== null && (
              <pre className="m-0 max-h-32 overflow-auto font-mono text-xs">
                {JSON.stringify(report.storage.project, null, 2)}
              </pre>
            )}
          </>
        )}
        <div>
          <Button data-testid="inspector-storage-read" onClick={props.onReadStorage}>
            Read again
          </Button>
        </div>
      </Section>

      <Section
        id="problems"
        title="Problems"
        count={report.problems.length + report.hookLines.length}
      >
        {report.problems.length === 0 && report.hookLines.length === 0 ? (
          <None />
        ) : (
          <>
            {report.problems.map((problem, index) => (
              <p
                key={`p${index}`}
                className={`m-0 ${problem.severity === 'error' ? 'text-error' : ''}`}
              >
                <span className="font-mono">{problem.code}</span>: {problem.message}
              </p>
            ))}
            {report.hookLines.map((line, index) => (
              <p key={`h${index}`} className="m-0">
                {time(line.at)} {line.on} <span className="font-mono">{line.id}</span>{' '}
                {line.outcome}: {line.line}
              </p>
            ))}
          </>
        )}
      </Section>

      <Section id="api" title="Experimental and deprecated members used">
        {report.experimental.length === 0 && report.deprecated.length === 0 ? (
          <None />
        ) : (
          <>
            {report.deprecated.map((entry) => (
              <p key={entry.name} className="m-0 text-warning">
                Deprecated: <span className="font-mono">{entry.name}</span>. {entry.note}
              </p>
            ))}
            {report.experimental.length > 0 && (
              <p className="m-0">
                Experimental (may change in a minor version):{' '}
                <span className="font-mono">{report.experimental.join(', ')}</span>
              </p>
            )}
          </>
        )}
        {!report.sourcesRead && (
          <p className="m-0 text-muted">
            Only a plugin being built has its sources read; this one shows the points it uses.
          </p>
        )}
      </Section>
    </>
  );
}
