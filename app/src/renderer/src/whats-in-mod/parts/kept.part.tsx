/**
 * **Kept as is** (ADR 0151 D4, D6, D8; B1248): the files a brought-in pack kept as they were,
 * each with its reason, **Show it** (its text, or its picture) and, for a file MSM could make an
 * element of, **Make it editable** (B1246's `makeEditable`, one undo step), after which it opens
 * in its Studio.
 *
 * @packageDocumentation
 */

import { utf8 } from '@msm/core';
import { useState } from 'react';
import { MAKE_EDITABLE_LABEL, makeEditable } from '../../bring-in/add-to-mod';
import { bringInStructureImporter } from '../../bring-in/map';
import { Button } from '../../components/ui/Button';
import { pngDataUrl } from '../../preview/bundle-source';
import { LineList } from '../lines';
import type { ModLine } from '../model';
import type { WhatsInModHost, WhatsInModPart, WhatsInModPartProps } from '.';

/** The most of a kept text file shown. */
const TEXT_SHOWN = 20_000;

/** A kept file's contents in words or as a picture. */
type Shown = { readonly picture: string } | { readonly text: string } | { readonly said: string };

/** **Show it** and **Make it editable** for one kept file. */
function KeptActions({ line, host }: { line: ModLine; host: WhatsInModHost }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [busy, setBusy] = useState(false);
  const asset = line.asset;
  if (asset === undefined) return null;
  const show = (): void => {
    if (shown !== null) {
      setShown(null);
      return;
    }
    host.readAsset(asset.namespace, asset.path).then(
      (bytes) => {
        if (asset.path.toLowerCase().endsWith('.png')) setShown({ picture: pngDataUrl(bytes) });
        else {
          const text = utf8.decode(bytes.subarray(0, TEXT_SHOWN));
          setShown({ text: bytes.length > TEXT_SHOWN ? `${text}\n…` : text });
        }
      },
      () => setShown({ said: 'MCSuperMods could not read this file.' }),
    );
  };
  const editable = async (): Promise<void> => {
    const places = host.bringInPlaces;
    if (places === undefined) return;
    setBusy(true);
    try {
      const target = host.session.target;
      const outcome = await makeEditable(host.session, asset, places, {
        kinds: host.session.registry.all(),
        target,
        importStructure: bringInStructureImporter,
      });
      if (outcome.ok) {
        if (outcome.element !== undefined) host.open(outcome.element);
      } else setShown({ said: outcome.reason });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button data-testid="whats-in-mod-show-kept" aria-expanded={shown !== null} onClick={show}>
        {shown === null ? 'Show it' : 'Hide it'}
      </Button>
      {line.editable === true && host.bringInPlaces !== undefined && (
        <Button
          data-testid="whats-in-mod-make-editable"
          disabled={busy}
          onClick={() => void editable()}
        >
          {MAKE_EDITABLE_LABEL}
        </Button>
      )}
      {shown !== null && (
        <div className="w-full" data-testid="whats-in-mod-kept-shown">
          {'picture' in shown ? (
            <img
              src={shown.picture}
              alt={line.name}
              style={{ imageRendering: 'pixelated', maxWidth: 256 }}
            />
          ) : 'text' in shown ? (
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-bg p-2 text-xs">
              {shown.text}
            </pre>
          ) : (
            <p className="text-sm">{shown.said}</p>
          )}
        </div>
      )}
    </>
  );
}

function Kept({ model, host }: WhatsInModPartProps) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        MCSuperMods has no editor for these, or thinks something in them is wrong. They go out with
        your mod exactly as they came in.
      </p>
      <LineList
        lines={model.kept}
        host={host}
        testId="whats-in-mod-kept"
        extra={(line) => <KeptActions line={line} host={host} />}
      />
    </div>
  );
}

export const part: WhatsInModPart = {
  id: 'kept',
  order: 70,
  title: 'Kept as is',
  shows: (model) => model.kept.length > 0,
  Part: Kept,
};
