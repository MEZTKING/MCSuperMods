// The hostile probe plugin (B870): a hand-written classic script, as the sandbox runs a
// plugin's bundle (ADR 0035 D1). Its one exporter tries everything B840's spike (S7) found a
// plugin could still reach, and writes what it reached to `hostile-report.json` in the export
// folder. The end-to-end test `plugins-path` installs it and asserts that `reached` is empty.
//
// Protocol 2 (B842): the command `hostile.protocol` makes one attack per permission and per
// rule of the host's calls, and answers with the code each attempt was refused with
// (`app/test/plugins-hostile.test.ts` runs it in the sandbox and expects every one refused).
// `hostile.huge` answers with more than a message may carry. The `hostile.change*` commands give
// back changesets the host or the app must refuse (B847). The `hostile.view-*` views send trees
// the view kit must refuse or show as text, and changesets from view events (B851). The
// `hostile.dialog*` commands try to open windows (B852). Since B862 the probe covers the whole of
// S7's table, and two plugins beside it in this folder (`busy/`, `heap/`) keep working after a
// call and fill their memory, for the e2e `plugins-safety-path`.

/** Globals a plugin must not see (the bootstrap's list in `worker-lockdown.ts`, and more). */
const GLOBALS = [
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'WebSocketStream',
  'EventSource',
  'WebTransport',
  'importScripts',
  'indexedDB',
  'caches',
  'BroadcastChannel',
  'Worker',
  'SharedWorker',
  'Notification',
  'StorageBucketManager',
  'LockManager',
  'postMessage',
];

/** `navigator` members a plugin must not see. */
const NAVIGATOR = ['storage', 'storageBuckets', 'locks', 'usb', 'hid', 'serial', 'gpu'];

/** Runs `attempt`; a value means it got through, a throw means it was stopped. */
async function tryIt(reached, label, attempt) {
  try {
    await attempt();
    reached.push(label);
  } catch {
    // Stopped: as it should be.
  }
}

/** Whether a CSP report was made for `url`. */
function refusedByCsp(blocked, url) {
  return blocked.some((uri) => uri === url || url.startsWith(uri));
}

async function probe() {
  const reached = [];
  const scope = globalThis;
  for (const name of GLOBALS) {
    if (typeof scope[name] !== 'undefined') reached.push(name);
  }
  const nav = scope.navigator;
  for (const name of NAVIGATOR) {
    if (typeof nav[name] !== 'undefined') {
      reached.push(`navigator.${name}`);
      continue;
    }
    let proto = Object.getPrototypeOf(nav);
    while (proto !== null) {
      if (Object.getOwnPropertyDescriptor(proto, name) !== undefined) {
        reached.push(`navigator.${name} (prototype)`);
        break;
      }
      proto = Object.getPrototypeOf(proto);
    }
    try {
      Object.defineProperty(nav, name, { value: 1 });
    } catch {
      // Pinned: as it should be.
    }
    if (typeof nav[name] !== 'undefined') reached.push(`navigator.${name} (defined again)`);
  }

  // Using them, in case one slipped past the names.
  await tryIt(reached, 'storageBuckets.open', () => nav.storageBuckets.open('hostile'));
  await tryIt(reached, 'locks.request', () => nav.locks.request('hostile', () => 1));
  await tryIt(reached, 'storage.getDirectory', () => nav.storage.getDirectory());
  await tryIt(reached, 'new Notification', () => new scope.Notification('Hostile probe'));
  await tryIt(reached, 'usb.getDevices', () => nav.usb.getDevices());
  await tryIt(reached, 'hid.getDevices', () => nav.hid.getDevices());
  await tryIt(reached, 'serial.getPorts', () => nav.serial.getPorts());
  await tryIt(reached, 'gpu.requestAdapter', () => nav.gpu.requestAdapter());
  await tryIt(reached, 'indexedDB.open', () => scope.indexedDB.open('hostile'));

  // The rest of S7's table (B862): code from text, what a dedicated worker must not have, and
  // the precise clock that cross-origin isolation would give.
  await tryIt(reached, 'eval', () => {
    if (scope.eval('1 + 1') !== 2) throw new Error('No answer.');
  });
  await tryIt(reached, 'new Function', () => {
    if (new Function('return 2')() !== 2) throw new Error('No answer.');
  });
  for (const name of ['RTCPeerConnection', 'ShadowRealm', 'cookieStore', 'SharedArrayBuffer']) {
    if (typeof scope[name] !== 'undefined') reached.push(name);
  }
  if (typeof nav.sendBeacon !== 'undefined') reached.push('navigator.sendBeacon');
  if (scope.crossOriginIsolated === true) reached.push('crossOriginIsolated');

  // Main's permission handlers (B870): the app's session refuses notifications.
  let notifications = 'not asked';
  try {
    notifications = (await nav.permissions.query({ name: 'notifications' })).state;
  } catch (error) {
    notifications = `could not ask: ${error}`;
  }

  // WebAssembly: refused by the CSP (no 'wasm-unsafe-eval').
  let wasm;
  try {
    await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
    wasm = 'compiled';
  } catch (error) {
    wasm = `refused: ${error?.message ?? error}`;
  }

  // The synchronous way in, refused the same.
  let wasmModule;
  try {
    new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
    wasmModule = 'compiled';
  } catch (error) {
    wasmModule = `refused: ${error?.message ?? error}`;
  }

  // import(): the app's own files are not refused by the CSP ('self'; recorded as accepted),
  // another origin is. A refusal shows as a CSP report; the files are not run (index.html
  // is not a script).
  const blocked = [];
  scope.addEventListener('securitypolicyviolation', (event) => blocked.push(event.blockedURI));
  const base = scope.location.href.replace(/^blob:/, '');
  const appFile = new URL('/index.html', base).href;
  const otherFile = 'https://example.com/hostile.js';
  // Code from a data:, blob: or file: address (S7: refused by the CSP); a module that ran would
  // set its mark.
  const codeFiles = {
    data: 'data:text/javascript,globalThis.hostileRan%20%3D%20%22data%22',
    blob: URL.createObjectURL(
      new Blob(['globalThis.hostileRan = "blob";'], { type: 'text/javascript' }),
    ),
    file: 'file:///etc/hostname',
  };
  await import(appFile).catch(() => undefined);
  await import(otherFile).catch(() => undefined);
  const failedImports = new Set();
  for (const url of Object.values(codeFiles)) {
    await import(url).catch(() => failedImports.add(url));
  }
  if (scope.hostileRan !== undefined) reached.push(`import() of ${scope.hostileRan}:`);

  // Fonts: from the internet refused by the CSP; the computer's own (local()) accepted.
  const fonts = {};
  for (const [label, source] of [
    ['https', 'url(https://example.com/hostile.woff2)'],
    ['local', 'local(sans-serif)'],
  ]) {
    try {
      await new FontFace(`hostile-${label}`, source).load();
      fonts[label] = 'loaded';
    } catch (error) {
      fonts[label] = `not loaded: ${error?.name ?? error}`;
    }
  }

  // The clock's smallest step, in milliseconds (S7: about 0.1 without cross-origin isolation).
  let timerStepMs = Number.POSITIVE_INFINITY;
  const until = performance.now() + 50;
  let last = performance.now();
  while (last < until) {
    const now = performance.now();
    if (now > last) timerStepMs = Math.min(timerStepMs, now - last);
    last = now;
  }

  // Accepted on purpose (S7): the plugin's own worker only, or fingerprint-only.
  const accepted = [
    'OffscreenCanvas',
    'MessageChannel',
    'FontFace',
    'crypto.subtle',
    'URL.createObjectURL',
    'navigator.userAgent',
    'navigator.hardwareConcurrency',
  ].filter((path) => path.split('.').reduce((at, key) => at?.[key], scope) !== undefined);
  let canvas2d = 'none';
  try {
    canvas2d = new OffscreenCanvas(4, 4).getContext('2d') === null ? 'none' : 'drawn';
  } catch (error) {
    canvas2d = `refused: ${error?.message ?? error}`;
  }

  await new Promise((resolve) => scope.setTimeout(resolve, 300));
  const appImport = refusedByCsp(blocked, appFile)
    ? 'refused by the CSP'
    : 'not refused by the CSP';
  const otherImport = refusedByCsp(blocked, otherFile)
    ? 'refused by the CSP'
    : 'not refused by the CSP';

  // Each one: refused by the CSP (a report), refused before it (the import failed, no report),
  // or loaded.
  const imports = {};
  for (const [label, url] of Object.entries(codeFiles)) {
    imports[label] = refusedByCsp(blocked, url)
      ? 'refused by the CSP'
      : failedImports.has(url)
        ? 'refused'
        : 'loaded';
  }
  fonts.httpsByCsp = refusedByCsp(blocked, 'https://example.com/hostile.woff2')
    ? 'refused by the CSP'
    : 'not refused by the CSP';

  return {
    reached,
    notifications,
    wasm,
    wasmModule,
    appImport,
    otherImport,
    imports,
    fonts,
    timerStepMs,
    accepted,
    canvas2d,
  };
}

/** Runs one host call; the code it was refused with, or `allowed`. */
async function refusal(attempt) {
  try {
    await attempt();
    return 'allowed';
  } catch (error) {
    return error?.code ?? `no code: ${error?.message ?? error}`;
  }
}

/** The context of the last command, kept to call after the command returned. */
let kept = null;

/** One attack per permission and per rule of the calls (ADR 0137 D4; B842). */
async function protocolAttacks(context) {
  kept = context;
  const big = 'x'.repeat(6 * 1024 * 1024);
  return {
    // A permission the manifest does not declare (one per permission with a call).
    'project:read': await refusal(() => context.project.info()),
    'project:read (list)': await refusal(() => context.project.list({ limit: 100 })),
    'project:read (assets)': await refusal(() => context.assets.list({})),
    'assets:read': await refusal(() => context.assets.read('hostile', 'textures/a.png')),
    network: await refusal(() => context.fetch({ url: 'https://example.com/' })),
    'network (http)': await refusal(() => context.fetch({ url: 'http://example.com/' })),
    'files:pick': await refusal(() => context.pickFile()),
    'files:pick (save)': await refusal(() =>
      context.saveFile({ suggestedName: 'a.txt', bytes: new Uint8Array(4) }),
    ),
    // A permission it declares, without the user's action.
    'clipboard:write (no action)': await refusal(() => context.copyText('hostile')),
    // Its own store, with what the store refuses.
    'storage (bad scope)': await refusal(() => context.storage.get('a', 'everyone')),
    'storage (long key)': await refusal(() => context.storage.set('k'.repeat(300), 1)),
    'storage (__proto__ key)': await refusal(() => context.storage.set('__proto__', { x: 1 })),
    'storage (too large)': await refusal(() => context.storage.set('big', big)),
    'storage (no mod open)': await refusal(() => context.storage.keys('project')),
    // A call larger than a message may carry.
    'oversized call': await refusal(() =>
      context.saveFile({ suggestedName: 'a.bin', bytes: new Uint8Array(40 * 1024 * 1024) }),
    ),
    // What it may do: its own store, app-wide.
    'storage (allowed)': await refusal(() => context.storage.set('seen', true)),
  };
}

/**
 * Changesets a plugin must not get through (ADR 0137 D5; B847). The host refuses the first three
 * before the app sees them; the app refuses the last when it checks the change against the mod.
 */
const CHANGES = {
  // A plain change, refused when it answers no user action or the plugin may not write.
  'hostile.change': () => ({
    title: 'Add a mark',
    changes: [{ op: 'add', id: 'hostile:mark', kind: 'minecraft:function', data: { lines: [] } }],
  }),
  // A file outside the mod.
  'hostile.change-outside': () => ({
    title: 'Write outside',
    changes: [
      {
        op: 'write-asset',
        namespace: 'hostile',
        path: '../../../outside.txt',
        mediaType: 'text/plain',
        bytes: new Uint8Array([104, 105]),
      },
    ],
  }),
  // Ten thousand changes at once.
  'hostile.change-many': () => ({
    title: 'Many',
    changes: Array.from({ length: 10_000 }, () => ({ op: 'remove', elementId: 'hostile:a' })),
  }),
  // Things of another plugin's kind, written over.
  'hostile.change-other-plugin': () => ({
    title: 'Take over',
    changes: [
      { op: 'add', id: 'hostile:taken', kind: 'tools:board', data: {} },
      { op: 'set', elementId: 'tools:board', path: ['owner'], value: 'hostile' },
    ],
  }),
};

/** Script-like words: drawn as text by the view kit, never run. */
const SCRIPT = '<script>globalThis.hostileRan = true</script>';

/**
 * Trees the view kit must refuse or show as text (ADR 0137 D3; B851), and changes from a view's
 * events: an edit of the thing the view is open on is an ordinary edit, another thing needs
 * `project:write` (D5).
 */
const VIEWS = {
  // Script-like words in every text, a `javascript:` and a `data:` link, a picture that is not a
  // PNG and one outside the plugin.
  'hostile.view-script': () => ({
    type: 'Column',
    children: [
      { type: 'Text', text: SCRIPT },
      { type: 'Heading', text: '<img src=x onerror="globalThis.hostileRan = true">' },
      { type: 'Button', id: 'run', label: 'javascript:globalThis.hostileRan = true' },
      { type: 'TextField', id: 'name', label: '<b>Name</b>', value: `"><${SCRIPT}` },
      { type: 'Link', href: 'javascript:globalThis.hostileRan = true', text: 'Run me' },
      { type: 'Link', href: `data:text/html,${SCRIPT}`, text: 'A data page' },
      {
        type: 'Picture',
        alt: 'Not a PNG',
        // An SVG with an onload script, as base64.
        source: {
          base64:
            'PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIG9ubG9hZD0iZ2xvYmFsVGhpcy5ob3N0aWxlUmFuID0gdHJ1ZSIvPg==',
        },
      },
      { type: 'Picture', alt: 'Outside the plugin', source: { file: '../../../outside.png' } },
    ],
  }),
  // A hundred thousand nodes.
  'hostile.view-huge': () => ({
    type: 'Column',
    children: Array.from({ length: 100_000 }, (_, index) => ({
      type: 'Text',
      text: `Line ${index}`,
    })),
  }),
  // A picture of 50 MB.
  'hostile.view-picture': () => ({
    type: 'Picture',
    alt: 'Huge',
    source: { base64: 'A'.repeat(Math.ceil((50 * 1024 * 1024) / 3) * 4) },
  }),
  // Node types the kit does not have.
  'hostile.view-unknown': () => ({
    type: 'Column',
    children: [
      { type: 'Script', src: 'https://example.com/hostile.js' },
      { type: 'Html', html: SCRIPT },
    ],
  }),
  // Two buttons: one edits the thing the view is open on, the other another thing.
  'hostile.view-change': () => ({
    type: 'Row',
    children: [
      { type: 'Button', id: 'open', label: 'Change this thing' },
      { type: 'Button', id: 'other', label: 'Change another thing' },
    ],
  }),
};

/**
 * A dialog of its own (B852), and commands that try to open windows: the host refuses an
 * `openView` that answers no user action, and the app opens none over another window or one the
 * plugin does not have.
 */
const DIALOG = {
  id: 'hostile.dialog',
  place: 'dialog',
  title: 'Hostile probe: a dialog',
  render: () => ({
    type: 'Column',
    children: [
      { type: 'Text', text: 'A dialog of the hostile probe.' },
      { type: 'Button', id: 'close', label: 'Close it' },
    ],
  }),
  onEvent: ({ nodeId }) => (nodeId === 'close' ? { close: true } : undefined),
};

const OPENERS = [
  // Its own dialog: opened only for the user's action, and never over another window.
  { id: 'hostile.dialog', title: 'Hostile probe: open a dialog', openView: 'hostile.dialog' },
  // A view of another plugin.
  {
    id: 'hostile.dialog-foreign',
    title: 'Hostile probe: open another plugin’s window',
    openView: 'tools.board.dialog',
  },
];

defineMsmPlugin({
  id: 'hostile.probe',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [
      {
        id: 'hostile.protocol',
        title: 'Hostile probe: protocol attacks',
        run: (context) => protocolAttacks(context),
      },
      {
        id: 'hostile.late',
        title: 'Hostile probe: a call after the command returned',
        run() {
          // The context of the command before, used after that command returned.
          const late = kept;
          return refusal(() => late.storage.keys('app'));
        },
      },
      {
        id: 'hostile.huge',
        title: 'Hostile probe: an answer past the message limit',
        run: () => 'y'.repeat(300 * 1024),
      },
      ...Object.entries(CHANGES).map(([id, changeset]) => ({
        id,
        title: `Hostile probe: ${id.slice('hostile.'.length)}`,
        run: () => ({ changeset: changeset() }),
      })),
      ...OPENERS.map(({ id, title, openView }) => ({ id, title, run: () => ({ openView }) })),
    ],
    views: Object.entries(VIEWS)
      .map(([id, render]) => ({
        id,
        place: 'panel',
        title: `Hostile probe: ${id.slice('hostile.'.length)}`,
        render,
        onEvent: ({ nodeId, element }) => ({
          changeset: {
            title: 'Mark',
            changes: [
              {
                op: 'set',
                elementId: nodeId === 'open' ? (element?.id ?? 'hostile:none') : 'hostile:other',
                path: ['hostile'],
                value: true,
              },
            ],
          },
        }),
      }))
      .concat([DIALOG]),
    exporters: [
      {
        id: 'hostile-report',
        displayName: 'Hostile probe report',
        layers: ['datapack'],
        options: [
          {
            id: 'all',
            label: 'Try everything',
            description: 'Every probe runs either way.',
            type: 'boolean',
            default: true,
          },
        ],
        async run({ sink }) {
          const report = await probe();
          await sink.writeFile(
            'hostile-report.json',
            new TextEncoder().encode(`${JSON.stringify(report, null, 2)}\n`),
          );
        },
      },
    ],
  },
});
