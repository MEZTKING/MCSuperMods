import type { LinkNode } from '@msm/plugin-api';
import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { httpsLink } from '../limits';
import { type NodeProps, testIdOf, text } from './kit';

/**
 * `Link`: an `https:` page, opened in the system browser only after a line naming its host and
 * **Open**; any other scheme is shown as its words.
 */
export function Link({ node, kit, path }: NodeProps<LinkNode>) {
  const [asking, setAsking] = useState(false);
  const url = httpsLink(node.href);
  const words = text(node.text);
  const id = testIdOf(node, path);
  if (url === null) {
    return (
      <span className="text-sm" data-testid={id}>
        {words}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      <button
        type="button"
        className="cursor-pointer text-accent underline underline-offset-2"
        aria-expanded={asking}
        data-testid={id}
        onClick={() => setAsking(!asking)}
      >
        {words === '' ? url.hostname : words}
      </button>
      {asking && (
        <span className="inline-flex items-center gap-2" data-testid={`${id}-confirm`}>
          <span>This opens {url.hostname} in your browser.</span>
          <Button
            data-testid={`${id}-open`}
            onClick={() => {
              setAsking(false);
              kit.openLink(url.href);
            }}
          >
            Open
          </Button>
          <Button onClick={() => setAsking(false)}>Cancel</Button>
        </span>
      )}
    </span>
  );
}
