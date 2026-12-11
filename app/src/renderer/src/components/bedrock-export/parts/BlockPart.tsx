/**
 * A block on Bedrock (ADR 0155 D12; B1313): drawn from its Bedrock geometry and material
 * instances in the existing geo model view. Bedrock's built-in full block is drawn as a cube
 * whose faces read their pictures from a strip made here, one 16-pixel tile a picture; a
 * geometry of the block's own is drawn as the add-on writes it, with its every-side picture.
 * Its pictures and its moving pictures are named under it.
 *
 * @packageDocumentation
 */

import { useEffect, useMemo, useState } from 'react';
import type { GeoScene } from '../../../preview/geo/subject';
import {
  type BlockFace,
  blockLook,
  definition,
  FACES,
  FULL_BLOCK,
  facePictures,
  flipbooksOf,
  fullBlockGeometry,
  geometryFile,
  nameWords,
  ON_BEDROCK_WORDS,
  picturesOf,
} from '../on-bedrock-model';
import { FlipbookView } from './FlipbookView';
import {
  CannotShow,
  GeoView,
  PartHeading,
  type PartProps,
  type ReadProjectAsset,
  readAssetPath,
} from './shared';

/** The namespace the drawn picture is read under, which no project picture is read from. */
const PICTURE_NAMESPACE = 'msm-on-bedrock';

/** The face words of the list under the block. */
const FACE_WORDS: Readonly<Record<BlockFace, string>> = {
  up: 'Top',
  down: 'Bottom',
  north: 'North',
  south: 'South',
  east: 'East',
  west: 'West',
};

/** The pictures laid side by side as 16-pixel tiles, as PNG bytes (`null` without a canvas). */
async function strip(pictures: readonly (Uint8Array | null)[]): Promise<Uint8Array | null> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, pictures.length) * 16;
  canvas.height = 16;
  const context = canvas.getContext('2d');
  if (context === null) return null;
  context.imageSmoothingEnabled = false;
  for (const [index, bytes] of pictures.entries()) {
    if (bytes === null) continue;
    try {
      const image = await createImageBitmap(new Blob([bytes as BlobPart], { type: 'image/png' }));
      // A moving picture's first frame: the square at its top.
      const side = Math.min(image.width, image.height);
      context.drawImage(image, 0, 0, side, side, index * 16, 0, 16, 16);
      image.close();
    } catch {
      // Not a picture: the tile stays clear.
    }
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob === null ? null : new Uint8Array(await blob.arrayBuffer());
}

/** The block's picture bytes for the view: a strip for a full block, else its one picture. */
function usePicture(
  read: ReadProjectAsset,
  paths: readonly (string | undefined)[],
  full: boolean,
): { bytes: Uint8Array | null; revision: number } {
  const [state, setState] = useState<{ bytes: Uint8Array | null; revision: number }>({
    bytes: null,
    revision: 0,
  });
  // The paths by value: a new answer with the same pictures reads nothing again.
  const key = JSON.stringify([full, paths]);
  useEffect(() => {
    let live = true;
    const [whole, wanted] = JSON.parse(key) as [boolean, (string | null)[]];
    void Promise.all(wanted.map((path) => readAssetPath(read, path ?? undefined)))
      .then((pictures) => (whole ? strip(pictures) : (pictures[0] ?? null)))
      .then((bytes) => {
        if (live) setState((last) => ({ bytes, revision: last.revision + 1 }));
      });
    return () => {
      live = false;
    };
  }, [read, key]);
  return state;
}

/** A block: its look on Bedrock, its pictures and its moving pictures. */
export default function BlockPart(props: PartProps) {
  const { answer, lowering } = props;
  const look = useMemo(() => blockLook(definition(answer.files, 'minecraft:block')), [answer]);
  const pictures = useMemo(() => picturesOf(lowering), [lowering]);
  const names = useMemo(() => (look === null ? [] : facePictures(look)), [look]);
  const full = look?.geometry === FULL_BLOCK;
  const model = useMemo(
    () =>
      look === null
        ? undefined
        : full
          ? fullBlockGeometry(look, names)
          : geometryFile(answer.files, look.geometry),
    [look, names, full, answer],
  );
  const picture = usePicture(
    props.readProjectAsset,
    (full ? names : names.slice(0, 1)).map((name) => pictures.get(name)),
    full,
  );
  const read = useMemo<ReadProjectAsset>(
    () => async (namespace, path) =>
      namespace === PICTURE_NAMESPACE
        ? picture.bytes
        : await props.readProjectAsset(namespace, path),
    [picture.bytes, props.readProjectAsset],
  );
  if (look === null) return null;
  const scene: GeoScene =
    model === undefined
      ? { ok: false, message: 'Its shape is not in the add-on.' }
      : {
          ok: true,
          modelId: props.element.id,
          model,
          textureId: picture.bytes === null ? '' : `${PICTURE_NAMESPACE}:p${picture.revision}`,
          animations: null,
          initialAnimation: null,
          scale: 1,
          notices: [],
        };
  const flipbooks = flipbooksOf(lowering);
  return (
    <div className="flex flex-col gap-3" data-testid="on-bedrock-block">
      <GeoView
        scene={scene}
        subjectId={props.element.id}
        folders={props.folders}
        readProjectAsset={read}
        webgl={props.webgl}
      />
      <CannotShow />
      <PartHeading>{ON_BEDROCK_WORDS.faces}</PartHeading>
      <ul className="flex flex-col gap-0.5 text-sm" data-testid="on-bedrock-faces">
        {new Set(FACES.map((face) => look.faces[face])).size === 1 ? (
          <li>
            {ON_BEDROCK_WORDS.everyFace}: {nameWords(look.faces.up ?? '')}
          </li>
        ) : (
          FACES.map((face) => (
            <li key={face}>
              {FACE_WORDS[face]}: {nameWords(look.faces[face] ?? '')}
            </li>
          ))
        )}
      </ul>
      {flipbooks.map((flipbook) => (
        <FlipbookView
          key={flipbook.name}
          java={flipbook.java}
          readProjectAsset={props.readProjectAsset}
        />
      ))}
    </div>
  );
}
