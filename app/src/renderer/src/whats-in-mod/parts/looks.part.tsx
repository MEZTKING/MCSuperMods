/**
 * **Pictures, sounds and words** (ADR 0151 D8; B1248): the mod's pictures as small pictures,
 * each shown larger on a press; its sound events, each with **Play** (the app's one player: the
 * mod's own sounds always, Minecraft's once its folder is set up); its language files, each
 * opening the Names and translations Studio.
 *
 * @packageDocumentation
 */

import { useState } from 'react';
import { SoundPlayButton } from '../../audio/SoundPlayButton';
import { Button } from '../../components/ui/Button';
import { LineList, LinePicture } from '../lines';
import { countWords } from '../model';
import type { WhatsInModPart, WhatsInModPartProps } from '.';

/** Pictures shown before **Show all**. */
const PICTURES_SHOWN = 48;

function Looks({ model, host }: WhatsInModPartProps) {
  const [all, setAll] = useState(false);
  const [big, setBig] = useState<string | null>(null);
  const pictures = all ? model.pictures : model.pictures.slice(0, PICTURES_SHOWN);
  return (
    <div className="flex flex-col gap-3">
      {model.pictures.length > 0 && (
        <section aria-label="Pictures" className="flex flex-col gap-1">
          <h4 className="font-medium text-sm">
            Pictures{' '}
            <span className="text-muted text-xs">
              ({countWords(model.pictures.length, 'picture')})
            </span>
          </h4>
          <ul
            className="m-0 flex list-none flex-wrap gap-1 p-0"
            data-testid="whats-in-mod-pictures"
          >
            {pictures.map((line) => (
              <li key={line.key}>
                <button
                  type="button"
                  title={line.name}
                  aria-label={line.name}
                  aria-pressed={big === line.picture}
                  data-testid="whats-in-mod-picture"
                  className="cursor-pointer rounded border border-border p-0.5"
                  onClick={() =>
                    setBig((before) => (before === line.picture ? null : (line.picture ?? null)))
                  }
                >
                  {line.picture !== undefined && (
                    <LinePicture path={line.picture} host={host} size={32} />
                  )}
                </button>
              </li>
            ))}
          </ul>
          {!all && model.pictures.length > PICTURES_SHOWN && (
            <Button className="self-start" onClick={() => setAll(true)}>
              Show all {model.pictures.length.toLocaleString('en-GB')}
            </Button>
          )}
          {big !== null && (
            <div data-testid="whats-in-mod-picture-big">
              <LinePicture path={big} host={host} size={128} />
            </div>
          )}
        </section>
      )}
      {(model.sounds.length > 0 || model.soundFiles > 0) && (
        <section aria-label="Sounds" className="flex flex-col gap-1">
          <h4 className="font-medium text-sm">Sounds</h4>
          {model.soundFiles > 0 && (
            <p className="text-muted text-xs">
              It holds {countWords(model.soundFiles, 'sound file')}.
            </p>
          )}
          <LineList
            lines={model.sounds}
            host={host}
            testId="whats-in-mod-sounds"
            extra={(line) =>
              line.soundEvent === undefined ? null : (
                <SoundPlayButton event={line.soundEvent} project={host.project} />
              )
            }
          />
        </section>
      )}
      {model.words.length > 0 && (
        <section aria-label="Words" className="flex flex-col gap-1">
          <h4 className="font-medium text-sm">Words</h4>
          <LineList lines={model.words} host={host} testId="whats-in-mod-words" />
        </section>
      )}
    </div>
  );
}

export const part: WhatsInModPart = {
  id: 'looks',
  order: 60,
  title: 'Pictures, sounds and words',
  shows: (model) =>
    model.pictures.length > 0 ||
    model.sounds.length > 0 ||
    model.soundFiles > 0 ||
    model.words.length > 0,
  Part: Looks,
};
