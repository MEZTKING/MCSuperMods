/**
 * **Adds** (ADR 0151 D8; B1248): the things of the mod's own namespaces by kind, each by its name
 * from the mod's own language files with its picture, every one opening its element; a block's
 * look and its item's look are one thing that opens both.
 *
 * @packageDocumentation
 */

import { LineList } from '../lines';
import { countWords } from '../model';
import type { WhatsInModPart, WhatsInModPartProps } from '.';

function Adds({ model, host }: WhatsInModPartProps) {
  return (
    <div className="flex flex-col gap-3">
      {model.adds.map((group) => (
        <section key={group.key} aria-label={group.label} className="flex flex-col gap-1">
          <h4 className="font-medium text-sm" data-testid="whats-in-mod-group">
            {group.label}{' '}
            <span className="text-muted text-xs">({countWords(group.lines.length, 'thing')})</span>
          </h4>
          <LineList lines={group.lines} host={host} testId={`whats-in-mod-adds-${group.key}`} />
        </section>
      ))}
    </div>
  );
}

export const part: WhatsInModPart = {
  id: 'adds',
  order: 10,
  title: 'Adds',
  shows: (model) => model.adds.length > 0,
  Part: Adds,
};
