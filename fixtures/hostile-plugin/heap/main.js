// The heap filler (B862, after B840's S4): as soon as its worker starts it keeps arrays until
// its memory runs out. In Chromium that ends the whole page, not only the worker
// (`render-process-gone`, `crashed`). Main starts the window again and names the plugin; the
// page starts it again and it fills its memory again, so the second stop soon after turns
// plugins from other people off for the rest of the run (`main/crash-recovery.ts`, B870). The
// e2e `plugins-safety-path` checks that the window comes back and the plugin is off.

const kept = [];
for (;;) {
  kept.push(new Array(1_000_000).fill(kept.length + 0.5));
}
