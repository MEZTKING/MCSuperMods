// The app path's coded section (B862): a hand-written classic script, as the sandbox runs a
// bundle. The Welcome kit (`fixtures/sample-app-plugin`) shows its Studio section from data only,
// so `plugins-app-path.spec.ts` adds this plugin beside it for a section drawn by a view (ADR
// 0137 D2 `studioSections` with `view`, Tier 3): on every item, a word and **Stamp it**, which
// keeps the word in the plugin's own bag on the item. That is an ordinary edit of the open
// item, so the plugin asks for no permission.

const PLUGIN_ID = 'e2e.stamp';

function stampOf(element) {
  const bag = element?.meta?.plugins?.[PLUGIN_ID];
  return bag !== null && typeof bag === 'object' && typeof bag.stamp === 'string' ? bag.stamp : '';
}

defineMsmPlugin({
  id: PLUGIN_ID,
  apiVersion: '^1.31.0',
  contributes: {
    studioSections: [
      { id: 'e2e.stamp.on-items', kind: 'msm:item', title: 'Stamp', view: 'e2e.stamp.section' },
    ],
    views: [
      {
        id: 'e2e.stamp.section',
        place: 'section',
        title: 'Stamp',
        render: ({ element, values }) => {
          const stamp = stampOf(element);
          return {
            type: 'Column',
            children: [
              {
                type: 'Text',
                id: 'stamped',
                text: stamp === '' ? 'Not stamped yet.' : `Stamped: ${stamp}`,
              },
              {
                type: 'TextField',
                id: 'word',
                label: 'Stamp word',
                value: typeof values.word === 'string' ? values.word : '',
              },
              { type: 'Button', id: 'stamp', label: 'Stamp it' },
            ],
          };
        },
        onEvent: ({ nodeId, element, values }) => {
          if (nodeId !== 'stamp' || element === undefined) return undefined;
          const word = typeof values.word === 'string' ? values.word.trim() : '';
          if (word === '') return undefined;
          return {
            changeset: {
              title: 'Stamp the item',
              changes: [
                { op: 'set', elementId: element.id, where: 'meta', path: ['stamp'], value: word },
              ],
            },
          };
        },
      },
    ],
  },
});
