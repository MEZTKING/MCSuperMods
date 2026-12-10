import type { Element } from '@msm/plugin-api';

/**
 * The project's elements by id, read by id and kind (ADR 0156 D6). Two elements of Minecraft's
 * own file kinds may share an id (a block state and an item definition, a block tag and an item
 * tag), so a rule's subject or slot is looked up among the kinds it may name, never by id alone.
 */
export interface ElementIndex {
  /**
   * The element with this id whose kind is one of `kinds`; without kinds, the element when the
   * id is held once and the first by kind order when it is shared.
   */
  get(id: string, kinds?: readonly string[]): Element | undefined;
  /** Whether an element of this id and kind is in the project. */
  has(id: string, kind: string): boolean;
  /**
   * `{ elementKind }` of an element whose id another element shares, else nothing: a patch or an
   * origin names its kind only where the id alone is not enough (ADR 0156 D6), so the patches of
   * a project whose ids are unique stay as they were.
   */
  kindIfShared(element: Element): { elementKind?: string };
}

/** Indexes elements by id; each id's holders are kept in kind order. */
export function elementIndex(elements: readonly Element[]): ElementIndex {
  const holders = new Map<string, Element[]>();
  for (const element of elements) {
    const list = holders.get(element.id);
    if (list === undefined) holders.set(element.id, [element]);
    else list.push(element);
  }
  for (const list of holders.values()) {
    if (list.length > 1) list.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
  }
  return {
    get(id, kinds) {
      const list = holders.get(id);
      if (list === undefined) return undefined;
      return kinds === undefined ? list[0] : list.find((element) => kinds.includes(element.kind));
    },
    has(id, kind) {
      return holders.get(id)?.some((element) => element.kind === kind) ?? false;
    },
    kindIfShared(element) {
      return (holders.get(element.id)?.length ?? 0) > 1 ? { elementKind: element.kind } : {};
    },
  };
}
