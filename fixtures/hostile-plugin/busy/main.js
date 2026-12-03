// The busy probe (B862): S7's row "timers that keep running after a call returns", and a
// command that never answers. A hand-written classic script, as the sandbox runs a bundle.
//
// - `hostile.busy.after` answers at once, then works forever on a timer: the idle heartbeat
//   (`sandbox/host.ts`, ADR 0137 D7) finds it busy and stops it ("This plugin is busy").
// - `hostile.busy.never` never answers: "Working… Stop" shows after a second; Stop drops the
//   request and the heartbeat then stops the plugin, which is still busy.
//
// The e2e `plugins-safety-path` runs both and checks that the window stays usable.

defineMsmPlugin({
  id: 'hostile.busy',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [
      {
        id: 'hostile.busy.after',
        title: 'Busy probe: keep working after answering',
        run() {
          globalThis.setTimeout(() => {
            for (;;) {
              // Busy, with nothing asked of it.
            }
          }, 100);
          return undefined;
        },
      },
      {
        id: 'hostile.busy.never',
        title: 'Busy probe: never answer',
        run() {
          for (;;) {
            // Never answers.
          }
        },
      },
    ],
  },
});
