/**
 * One plugin in Settings > Plugins (ADR 0137 D8, D9, D14): its name and sentence, a state line
 * in plain words, **What it adds**, **What it may do**, **On**, **Off for this mod** and
 * **Remove**, and since B858 **Update ready**, **Go back to the version before** and the reason a
 * recalled version was turned off, with the catalogue's note. Its id, version, where it came from, the package's fingerprint, the permission
 * codes and hosts in full and the problem codes are under More options.
 *
 * The card holds no list items but its problems (the e2e `plugins-path` counts them).
 *
 * @packageDocumentation
 */

import { type ReactNode, useId, useState } from 'react';
import type { SafeModeInfo } from '../../../../shared/platform';
import type { DeniedCall } from '../../plugins/host-services/permissions';
import { Button } from '../ui/Button';
import { MoreOptions } from '../ui/MoreOptions';
import {
  capabilityLines,
  NOTHING_MORE,
  permissionDetail,
  permissionLines,
} from './permission-words';
import {
  askedOf,
  grantedOf,
  offForMod,
  type PluginCardModel,
  pluginBadge,
  stateLine,
  switchedOn,
} from './plugin-actions';

const badgeClass =
  'inline-flex items-center rounded border border-border bg-bg px-1.5 py-px text-xs leading-4';

/** Where a plugin came from, for More options. */
const SOURCE_WORDS = {
  file: 'Added from a file',
  link: 'Added from a link',
  catalogue: 'Added from the catalogue',
  folder: 'Copied into the plugins folder by hand',
  dev: 'Loaded from a folder you are building (not pinned, watched for changes)',
} as const;

/** Props of {@link PluginCard}. */
export interface PluginCardProps {
  model: PluginCardModel;
  /** The open mod's folder, or `null` with no mod open. */
  root: string | null;
  safeMode: SafeModeInfo | null;
  /** The calls it made without its permission in this run. */
  denied: readonly DeniedCall[];
  /** Something is being changed: the controls wait. */
  busy: boolean;
  /** Main can switch plugins (B843); without it the controls are off. */
  canChange: boolean;
  onSwitch(on: boolean): void;
  onOffForMod(off: boolean): void;
  onRemove(forget: boolean): void;
  /** Starts it again after it stopped by itself. */
  onAgain(): void;
  /**
   * Its own Settings pages and the notes of its Home row (B849), drawn under the card's lines;
   * `remembersSettings` when it has settings the host keeps for it.
   */
  extra?: ReactNode;
  /** It has Settings pages: Remove offers to forget their values too (B849). */
  remembersSettings?: boolean;
  /** The catalogue offers a newer version (B858): the card shows **Update ready**. */
  updateTo?: string | null;
  /** Opens the question before the update. */
  onUpdate?: () => void;
  /** Puts back the version before the last update; absent: the button is not shown. */
  onGoBack?: () => void;
}

/** One plugin's card. */
export function PluginCard(props: PluginCardProps) {
  const { model, root } = props;
  const id = model.id;
  const onId = useId();
  const modId = useId();
  const forgetId = useId();
  const [confirming, setConfirming] = useState(false);
  const [forget, setForget] = useState(false);
  const badge = pluginBadge(model, root);
  const line = stateLine(model, root, props.safeMode);
  const manifest = model.manifest;
  const adds = capabilityLines(manifest?.capabilities ?? []);
  const granted = grantedOf(model);
  const asked = askedOf(manifest);
  const lines = permissionLines(granted);
  const handCopied = model.installed?.source === 'folder';
  const asksMore = handCopied && asked.length > 0;
  const remembers =
    props.remembersSettings === true ||
    [...granted, ...asked].some((permission) => permission === 'storage');
  const status = model.installed?.status;
  const blocked = status === 'all-off' || status === 'safe-mode' || status === 'off-for-this-run';
  const problems = [...(model.installed?.problems ?? []), ...(model.running?.problems ?? [])];
  const search = model.running?.search;

  return (
    <li
      data-testid={`plugin-${id}`}
      data-badge={badge}
      className="flex flex-col gap-1.5 rounded border border-border p-2"
    >
      <span className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className="font-medium">{model.name}</span>
        <span className={badgeClass} data-testid={`plugin-${id}-state`}>
          {badge}
        </span>
        {model.installed?.source === 'dev' && (
          <span className={badgeClass} data-testid={`plugin-${id}-being-built`}>
            Being built
          </span>
        )}
      </span>
      {manifest?.description !== undefined && manifest.description !== '' && (
        <p className="text-sm">{manifest.description}</p>
      )}
      {line !== null && (
        <p
          className={`text-sm ${line.tone === 'problem' ? 'text-error' : 'text-muted'}`}
          data-testid={`plugin-${id}-line`}
        >
          {line.text}
        </p>
      )}
      {model.installed?.recall?.note != null && (
        <p className="text-xs" data-testid={`plugin-${id}-recall-note`}>
          <a
            href={model.installed.recall.note}
            target="_blank"
            rel="noreferrer"
            className="text-accent underline"
          >
            Read the catalogue's note
          </a>
        </p>
      )}
      {props.updateTo != null && props.onUpdate !== undefined && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={badgeClass} data-testid={`plugin-${id}-update-ready`}>
            Update ready
          </span>
          <Button
            data-testid={`plugin-${id}-update`}
            disabled={!props.canChange || props.busy}
            onClick={props.onUpdate}
          >
            See the update to {props.updateTo}
          </Button>
        </div>
      )}
      {line?.again === true && props.canChange && status !== 'off' && (
        <div>
          <Button data-testid={`plugin-${id}-again`} disabled={props.busy} onClick={props.onAgain}>
            Turn it back on
          </Button>
        </div>
      )}
      {adds.length > 0 && (
        <div className="flex flex-col gap-0.5" data-testid={`plugin-${id}-adds`}>
          <h4 className="text-xs font-semibold">What it adds</h4>
          <p className="text-sm">{adds.join(', ')}.</p>
        </div>
      )}
      <div className="flex flex-col gap-0.5" data-testid={`plugin-${id}-may`}>
        <h4 className="text-xs font-semibold">What it may do</h4>
        {lines.length === 0 ? (
          <p className="text-sm">{NOTHING_MORE}</p>
        ) : (
          lines.map((entry) => (
            <p key={entry.text} className="text-sm">
              {entry.text}
            </p>
          ))
        )}
        {asksMore && (
          <p className="text-xs text-muted">
            It asks for more, but a plugin copied into the plugins folder by hand gets nothing more.
            Add it from its file to agree to what it asks.
          </p>
        )}
      </div>
      {props.denied.length > 0 && (
        <p className="text-xs text-muted" data-testid={`plugin-${id}-denied`}>
          {props.denied.length === 1
            ? 'It tried once to do something it may not do. It was stopped.'
            : `It tried ${props.denied.length} times to do something it may not do. It was stopped each time.`}
        </p>
      )}
      {search !== undefined && (
        <p className="text-xs text-muted" data-testid={`plugin-${id}-search`}>
          {search.state === 'included'
            ? `Search finds it by its own words (${search.lines} ${
                search.lines === 1 ? 'line' : 'lines'
              }).`
            : 'Started without its search words: they did not pass the check.'}
        </p>
      )}
      {props.extra}
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-1">
          <input
            id={onId}
            type="checkbox"
            data-testid={`plugin-${id}-on`}
            checked={switchedOn(model)}
            disabled={!props.canChange || props.busy || blocked || model.installed === undefined}
            onChange={(event) => props.onSwitch(event.target.checked)}
          />
          <label htmlFor={onId} className="text-sm">
            On
          </label>
        </span>
        {root !== null && (
          <span className="flex items-center gap-1">
            <input
              id={modId}
              type="checkbox"
              data-testid={`plugin-${id}-off-for-mod`}
              checked={offForMod(model, root)}
              disabled={!props.canChange || props.busy || model.installed === undefined}
              onChange={(event) => props.onOffForMod(event.target.checked)}
            />
            <label htmlFor={modId} className="text-sm">
              Off for this mod
            </label>
          </span>
        )}
        {props.onGoBack !== undefined &&
          model.installed?.previousVersion != null &&
          model.installed.source !== 'folder' && (
            <Button
              data-testid={`plugin-${id}-go-back`}
              disabled={!props.canChange || props.busy}
              onClick={props.onGoBack}
            >
              Go back to the version before
            </Button>
          )}
        {!confirming && (
          <Button
            data-testid={`plugin-${id}-remove`}
            disabled={!props.canChange || props.busy || model.installed === undefined}
            onClick={() => setConfirming(true)}
          >
            Remove
          </Button>
        )}
      </div>
      {confirming && (
        <fieldset
          className="m-0 flex flex-col gap-1.5 rounded border border-border bg-bg p-2"
          aria-label={`Remove ${model.name}`}
          data-testid={`plugin-${id}-remove-question`}
        >
          <p className="text-sm">
            Remove {model.name}? What you made with it stays in your mods, but cannot be used until
            you add it again.
          </p>
          {remembers && (
            <span className="flex items-center gap-1">
              <input
                id={forgetId}
                type="checkbox"
                data-testid={`plugin-${id}-forget`}
                checked={forget}
                onChange={(event) => setForget(event.target.checked)}
              />
              <label htmlFor={forgetId} className="text-sm">
                Also forget the settings it kept on this computer
              </label>
            </span>
          )}
          <div className="flex gap-1.5">
            <Button
              data-testid={`plugin-${id}-remove-yes`}
              disabled={props.busy}
              onClick={() => {
                setConfirming(false);
                props.onRemove(forget);
              }}
            >
              Remove
            </Button>
            <Button data-testid={`plugin-${id}-remove-no`} onClick={() => setConfirming(false)}>
              Keep it
            </Button>
          </div>
        </fieldset>
      )}
      <MoreOptions storageKey={`plugin-${id}`}>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs">
          <dt className="text-muted">Id</dt>
          <dd className="m-0 font-mono" data-testid={`plugin-${id}-id`}>
            {id}
          </dd>
          {manifest !== null && (
            <>
              <dt className="text-muted">Version</dt>
              <dd className="m-0 font-mono">{manifest.version}</dd>
              <dt className="text-muted">Plugin API</dt>
              <dd className="m-0 font-mono">{manifest.apiVersion}</dd>
              {manifest.author !== undefined && (
                <>
                  <dt className="text-muted">Made by</dt>
                  <dd className="m-0">{manifest.author}</dd>
                </>
              )}
            </>
          )}
          {manifest === null && model.running !== undefined && model.running.version !== '' && (
            <>
              <dt className="text-muted">Version</dt>
              <dd className="m-0 font-mono">{model.running.version}</dd>
            </>
          )}
          {model.installed !== undefined && (
            <>
              <dt className="text-muted">Where from</dt>
              <dd className="m-0">
                {SOURCE_WORDS[model.installed.source]}
                {model.installed.installedAt === null
                  ? ''
                  : `, ${new Date(model.installed.installedAt).toLocaleString()}`}
              </dd>
              <dt className="text-muted">Folder</dt>
              <dd className="m-0 font-mono">{model.installed.folder}</dd>
              {model.installed.packageSha256 !== null && (
                <>
                  <dt className="text-muted">SHA-256</dt>
                  <dd className="m-0 break-all font-mono">{model.installed.packageSha256}</dd>
                </>
              )}
              {model.installed.previousVersion !== null && (
                <>
                  <dt className="text-muted">Version before</dt>
                  <dd className="m-0 font-mono">{model.installed.previousVersion}</dd>
                </>
              )}
            </>
          )}
          {granted.length > 0 && (
            <>
              <dt className="text-muted">Granted</dt>
              <dd className="m-0 font-mono" data-testid={`plugin-${id}-granted`}>
                {granted.map(permissionDetail).join('; ')}
              </dd>
            </>
          )}
          {asked.length > 0 && (
            <>
              <dt className="text-muted">Asks for</dt>
              <dd className="m-0 font-mono">{asked.map(permissionDetail).join('; ')}</dd>
            </>
          )}
        </dl>
        {problems.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-xs">
            {problems.map((problem, index) => (
              <li
                key={index}
                className={problem.severity === 'error' ? 'text-error' : 'text-muted'}
              >
                <span className="font-mono">{problem.code}</span>: {problem.message}
              </li>
            ))}
          </ul>
        )}
        {props.denied.length > 0 && (
          <div className="flex flex-col gap-0.5 text-xs" data-testid={`plugin-${id}-denied-calls`}>
            {props.denied.slice(-10).map((call, index) => (
              <span key={index} className="font-mono">
                {new Date(call.at).toLocaleTimeString()} {call.name}: {call.code}
              </span>
            ))}
          </div>
        )}
      </MoreOptions>
    </li>
  );
}
