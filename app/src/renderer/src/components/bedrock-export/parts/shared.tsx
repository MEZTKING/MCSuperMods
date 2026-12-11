/**
 * What every part view of the **On Bedrock** tab takes (ADR 0155 D12; B1313), the project
 * pictures they read, and the existing geo model view they draw in.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { BedrockLowering } from '@msm/plugin-api';
import { lazy, type ReactNode, Suspense, useEffect, useState } from 'react';
import type { BedrockExportPreviewAnswer } from '../../../../../shared/bedrock-export';
import type { GeoScene } from '../../../preview/geo/subject';
import type { ResourceFolders } from '../../../preview/model-chain';
import { assetParts, ON_BEDROCK_WORDS } from '../on-bedrock-model';

const GeoCanvas = lazy(() => import('../../../preview/geo/GeoCanvas'));

/** Reads a project file (`path` relative to `assets/<namespace>/`), or `null` when absent. */
export type ReadProjectAsset = (namespace: string, path: string) => Promise<Uint8Array | null>;

/** What a part view is given. */
export interface PartProps {
  readonly project: Project;
  readonly element: Element;
  /** Main's answer for the element. */
  readonly answer: Extract<BedrockExportPreviewAnswer, { ok: true }>;
  /** The element's own Bedrock lowering, as the window gathered it (its shared lines). */
  readonly lowering: BedrockLowering | undefined;
  readonly readProjectAsset: ReadProjectAsset;
  readonly folders: ResourceFolders;
  readonly webgl: boolean;
  /** The In Java view, for a structure. */
  readonly java?: ReactNode;
}

/** Reads a project file by its path in the project (`assets/<ns>/…`). */
export async function readAssetPath(
  read: ReadProjectAsset,
  path: string | undefined,
): Promise<Uint8Array | null> {
  const parts = path === undefined ? null : assetParts(path);
  if (parts === null) return null;
  return await read(parts.namespace, parts.path).catch(() => null);
}

/** An object URL of a project picture, revoked when it changes. */
export function usePictureUrl(
  read: ReadProjectAsset,
  path: string | undefined,
): string | undefined {
  const [url, setUrl] = useState<string | undefined>();
  useEffect(() => {
    let made: string | undefined;
    let live = true;
    void readAssetPath(read, path).then((bytes) => {
      if (!live || bytes === null || typeof URL.createObjectURL !== 'function') return;
      made = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }));
      setUrl(made);
    });
    return () => {
      live = false;
      setUrl(undefined);
      if (made !== undefined) URL.revokeObjectURL(made);
    };
  }, [read, path]);
  return url;
}

/** A heading of a part view. */
export function PartHeading(props: { children: ReactNode }) {
  return <h3 className="text-sm font-semibold">{props.children}</h3>;
}

/** A list of sentences. */
export function Sentences(props: { lines: readonly string[]; testId: string; empty: string }) {
  if (props.lines.length === 0) {
    return (
      <p className="text-sm text-muted" data-testid={props.testId}>
        {props.empty}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-0.5 text-sm" data-testid={props.testId}>
      {props.lines.map((line, index) => (
        <li key={index}>{line}</li>
      ))}
    </ul>
  );
}

/** The existing geo model view (ADR 0029 D5) drawing a scene, or why it cannot. */
export function GeoView(props: {
  scene: GeoScene;
  subjectId: string;
  folders: ResourceFolders;
  readProjectAsset: ReadProjectAsset;
  webgl: boolean;
}) {
  const [lost, setLost] = useState(false);
  if (!props.scene.ok) {
    return (
      <p role="status" className="text-sm text-muted" data-testid="on-bedrock-geo-message">
        {props.scene.message}
      </p>
    );
  }
  if (!props.webgl || lost) {
    return (
      <p role="status" className="text-sm text-muted" data-testid="on-bedrock-no-webgl">
        {ON_BEDROCK_WORDS.noWebgl}
      </p>
    );
  }
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading preview…</p>}>
      <GeoCanvas
        scene={props.scene}
        subjectId={props.subjectId}
        folders={props.folders}
        readProjectAsset={props.readProjectAsset}
        onWebGLUnavailable={() => setLost(true)}
      />
    </Suspense>
  );
}

/** What cannot be shown (ADR 0155 D12), under a drawn block or mob. */
export function CannotShow() {
  return <p className="text-xs text-muted">{ON_BEDROCK_WORDS.cannotShow}</p>;
}
