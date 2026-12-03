import type { PictureNode } from '@msm/plugin-api';
import { useEffect, useState } from 'react';
import { base64Bytes, type CheckedPicture, checkPicture, VIEW_LIMITS } from '../limits';
import { finite, type NodeProps, testIdOf, text } from './kit';

/** A shown side: the node's, or the picture's own, at most the limit. */
function side(value: unknown, own: number): number {
  const number = finite(value);
  return Math.min(VIEW_LIMITS.pictureSide, Math.max(1, Math.round(number ?? own)));
}

/**
 * `Picture`: the plugin's PNG, decoded and checked in the host (`checkPicture`) and shown from a
 * `data:` URL; a file of the plugin's package is read through the host. Anything that is not a
 * small PNG is shown as its words.
 */
export function Picture({ node, kit, path }: NodeProps<PictureNode>) {
  const source = (node.source ?? {}) as { file?: unknown; base64?: unknown };
  const file = typeof source.file === 'string' ? source.file : null;
  const [fromFile, setFromFile] = useState<CheckedPicture | null>(null);
  useEffect(() => {
    if (file === null) return undefined;
    let live = true;
    setFromFile(null);
    kit.readFile(file).then(
      (bytes) => {
        if (live) {
          setFromFile(
            bytes === null
              ? { ok: false, reason: 'It is not in the plugin.' }
              : checkPicture(bytes),
          );
        }
      },
      () => live && setFromFile({ ok: false, reason: 'It could not be read.' }),
    );
    return () => {
      live = false;
    };
  }, [file, kit]);
  const alt = text(node.alt);
  let picture: CheckedPicture | null;
  if (file !== null) picture = fromFile;
  else {
    const bytes = base64Bytes(source.base64);
    picture =
      bytes === null ? { ok: false, reason: 'It is not a PNG picture.' } : checkPicture(bytes);
  }
  const id = testIdOf(node, path);
  if (picture === null) {
    return (
      <span className="text-muted text-sm" data-testid={id}>
        {alt}
      </span>
    );
  }
  if (!picture.ok) {
    return (
      <span className="text-muted text-sm" data-testid={id} data-refused={picture.reason}>
        {alt === '' ? 'A picture' : alt} (not shown: {picture.reason.toLowerCase()})
      </span>
    );
  }
  return (
    <img
      src={picture.url}
      alt={alt}
      width={side(node.width, picture.width)}
      height={side(node.height, picture.height)}
      className={node.pixelated === true ? '[image-rendering:pixelated]' : undefined}
      data-testid={id}
    />
  );
}
