import { createHash } from 'node:crypto';
import {
  createPoint,
  type ElementKindRegistry,
  elementBodyBytes,
  type HistoryPoint,
  type HistoryPointKind,
  type PointFile,
  type Project,
  projectFilesOf,
  summaryOf,
  utf8,
} from '../../src/index';

export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** A point's file entry for these bytes, with the body hash of an element file. */
export function fileOf(path: string, bytes: Uint8Array): PointFile {
  const file: PointFile = { sha256: sha256(bytes), size: bytes.byteLength };
  if (path.startsWith('content/')) {
    const body = elementBodyBytes(bytes);
    if (body !== undefined) file.bodySha256 = sha256(body);
  }
  return file;
}

export interface MadePoint {
  point: HistoryPoint;
  /** Every file's bytes, by path (the project's files and the assets given). */
  bytes: Map<string, Uint8Array>;
}

/**
 * Makes a point of a made-up project as the host would: core's writer for the project's own
 * files, the given asset bytes as they are on disk.
 */
export function makePoint(
  project: Project,
  registry: ElementKindRegistry,
  assets: Record<string, string | Uint8Array> = {},
  options: {
    sequence?: number;
    kind?: HistoryPointKind;
    createdAt?: string;
    name?: string;
    label?: string;
  } = {},
): MadePoint {
  const bytes = projectFilesOf(project, registry);
  for (const [path, value] of Object.entries(assets)) {
    bytes.set(path, typeof value === 'string' ? utf8.encode(value) : value);
  }
  const files: Record<string, PointFile> = {};
  for (const [path, value] of bytes) files[path] = fileOf(path, value);
  const sequence = options.sequence ?? 1;
  const point = createPoint(
    {
      id: `p${sequence}`,
      sequence,
      createdAt: options.createdAt ?? '2026-12-10T12:00:00.000Z',
      kind: options.kind ?? 'save',
      label: options.label ?? 'Saved',
      ...(options.name === undefined ? {} : { name: options.name }),
      project: summaryOf(project),
      files,
    },
    registry,
  );
  return { point, bytes };
}
