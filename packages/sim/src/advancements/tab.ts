/**
 * What a player's advancements screen gets of a tab (B742, K30, measured on both targets): a step
 * is shown once it, its parent or its grandparent is done; a hidden step only once it is done, and
 * a step below a hidden step not done is not shown either (K30: "beat the guard" came only with
 * the hidden "find the key", though the step before that was done); nothing of the tab before its
 * first done advancement. Pure; the app's Story Studio draws it.
 */

/** One advancement of a tab: its id, its parent and whether it is hidden until done. */
export interface TabNode {
  readonly id: string;
  readonly parent: string | undefined;
  readonly hidden: boolean;
}

/** The ids the screen shows of a tab's advancements, given the ones done. */
export function shownInTab(nodes: readonly TabNode[], done: ReadonlySet<string>): Set<string> {
  const shown = new Set<string>();
  if (!nodes.some((node) => done.has(node.id))) return shown;
  const parentOf = new Map(nodes.map((node) => [node.id, node.parent]));
  const hiddenOf = new Map(nodes.map((node) => [node.id, node.hidden]));
  for (const node of nodes) {
    // From the step up to its grandparent: the first done one shows it, the first hidden one
    // not done hides it.
    let at: string | undefined = node.id;
    for (let depth = 0; depth <= 2 && at !== undefined; depth += 1) {
      if (done.has(at)) {
        shown.add(node.id);
        break;
      }
      if (hiddenOf.get(at) === true) break;
      at = parentOf.get(at);
    }
  }
  return shown;
}
