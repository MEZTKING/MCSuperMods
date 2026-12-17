/**
 * The **On Bedrock** tab of the Studio's preview (ADR 0155 D12, ADR 0119 D1; B1313): for every
 * kind with a Bedrock lowering, beside **In Java**, what Bedrock gets of the element, following
 * each edit (`parts/OnBedrockView.tsx`). In a Bedrock project **On Bedrock** is the first tab and
 * the one shown first; in a Both project it is second, as in a Java one (ADR 0160 D3; B1437).
 *
 * A small lazy chunk: the preview loads it only for a kind with a Bedrock lowering when the
 * window has the `bedrockExport` channels, and it loads the view only when the tab is chosen,
 * so the first paint names one small chunk.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import { projectEdition } from '@msm/core/edition';
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import { lazy, type ReactNode, Suspense, useState } from 'react';
import type { BedrockExportPlatform } from '../../../../shared/bedrock-export';
import type { ResourceFolders } from '../../preview/model-chain';
import { hasWebGL } from '../../preview/webgl';

/** The element on Bedrock: a chunk of its own, loaded when the tab is chosen. */
const OnBedrockView = lazy(() => import('./parts/OnBedrockView'));

/** The tabs' words. */
export const TAB_WORDS = {
  java: 'In Java',
  bedrock: 'On Bedrock',
  tabs: 'Where to see it',
  loading: 'Working out what Bedrock gets…',
} as const;

/** Reads a project file (`path` relative to `assets/<namespace>/`), or `null` when absent. */
type ReadProjectAsset = (namespace: string, path: string) => Promise<Uint8Array | null>;

/** What the tab reads of the window's session (the project session, structurally). */
export interface OnBedrockSession {
  readonly target: { readonly id: string };
  readonly availableTargets: readonly TargetFacts[];
  readonly registry: { get(kind: string): ElementKind | undefined };
  readonly kindPlugins: ReadonlyMap<string, string>;
  readonly externalPlugins: readonly { readonly id: string }[];
}

/** Whether a value is the window's session as the tab reads it. */
export function isOnBedrockSession(value: unknown): value is OnBedrockSession {
  if (typeof value !== 'object' || value === null) return false;
  const session = value as Partial<OnBedrockSession>;
  return (
    Array.isArray(session.availableTargets) &&
    session.kindPlugins instanceof Map &&
    Array.isArray(session.externalPlugins) &&
    typeof session.registry?.get === 'function'
  );
}

/** The window's `bedrockExport` channels, when the preload has them. */
export function windowPlatform(): BedrockExportPlatform | undefined {
  return (globalThis as { msm?: { bedrockExport?: BedrockExportPlatform } }).msm?.bedrockExport;
}

/** Props of {@link OnBedrockTabs}. */
export interface OnBedrockTabsProps {
  readonly project: Project;
  /** The element shown; none shows the In Java view alone. */
  readonly element: Element | null;
  /** The window's session (the preview's `terrainSession`); the tab reads its kinds and target. */
  readonly terrainSession?: unknown;
  /** The `bedrockExport` channels; the window's by default. */
  readonly platform?: BedrockExportPlatform;
  /** The In Java view. */
  readonly java: ReactNode;
  readonly readProjectAsset: ReadProjectAsset;
  readonly folders: ResourceFolders;
  /** Whether WebGL draws; asked of the window when absent. */
  readonly webgl?: boolean;
}

type Tab = 'java' | 'bedrock';

/** The tab chosen last, kept while the window is open; none until one is chosen. */
let chosen: Tab | null = null;

/** The tabs in order: **On Bedrock** first in a Bedrock project, second otherwise. */
export function tabOrder(project: Project): readonly Tab[] {
  return projectEdition(project.settings ?? {}) === 'bedrock'
    ? ['bedrock', 'java']
    : ['java', 'bedrock'];
}

/** **In Java** and **On Bedrock** over the preview. */
export default function OnBedrockTabs(props: OnBedrockTabsProps) {
  const order = tabOrder(props.project);
  const [tab, setTab] = useState<Tab>(chosen ?? (order[0] as Tab));
  const platform = props.platform ?? windowPlatform();
  const { element, terrainSession: session } = props;
  if (element === null || platform === undefined || !isOnBedrockSession(session)) {
    return <>{props.java}</>;
  }
  const choose = (next: Tab) => {
    chosen = next;
    setTab(next);
  };
  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="preview-tabs">
      <div role="tablist" aria-label={TAB_WORDS.tabs} className="flex flex-wrap gap-1">
        {order.map((entry) => (
          <button
            key={entry}
            type="button"
            role="tab"
            aria-selected={entry === tab}
            data-testid={`preview-tab-${entry}`}
            className={`rounded border px-2 py-0.5 text-sm ${
              entry === tab ? 'border-accent text-text' : 'border-border text-muted'
            }`}
            onClick={() => choose(entry)}
          >
            {entry === 'java' ? TAB_WORDS.java : TAB_WORDS.bedrock}
          </button>
        ))}
      </div>
      {tab === 'java' ? (
        props.java
      ) : (
        <Suspense
          fallback={
            <p role="status" className="text-sm text-muted">
              {TAB_WORDS.loading}
            </p>
          }
        >
          <OnBedrockView
            key={`${element.kind} ${element.id}`}
            project={props.project}
            element={element}
            java={props.java}
            readProjectAsset={props.readProjectAsset}
            folders={props.folders}
            platform={platform}
            session={session}
            webgl={props.webgl ?? hasWebGL()}
          />
        </Suspense>
      )}
    </div>
  );
}
