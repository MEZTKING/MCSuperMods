import sys, re
root = '/tmp/claude-0/s/250447040010/scratchpad/wt-b1471/'
group = sys.argv[1]
def edit(path, old, new, count=1):
    p = root + path
    s = open(p).read()
    assert old in s, (path, old[:60])
    s = s.replace(old, new, count)
    open(p, 'w').write(s)

if group == 'stack':
    edit('packages/core/src/commands/command-stack.ts', "  /** When the entry was last executed or merged into, from the stack's clock. */",
"""  /** Set when someone else's change touched what this step changes (working together). */
  marked?: boolean;
  /** When the entry was last executed or merged into, from the stack's clock. */""")
    edit('packages/core/src/commands/command-stack.ts', "  type: 'execute' | 'undo' | 'redo' | 'reset';", "  type: 'execute' | 'undo' | 'redo' | 'reset' | 'remote';\n  /** Who made a remote change. */\n  author?: string;")
    edit('packages/core/src/commands/command-stack.ts', """  undo(): boolean {
    const entry = this.#history[this.#position - 1];
    if (entry === undefined) return false;""", """  undo(): boolean {
    const entry = this.#history[this.#position - 1];
    if (entry === undefined || entry.marked === true) return false;""")
    edit('packages/core/src/commands/command-stack.ts', """  redo(): boolean {
    const entry = this.#history[this.#position];
    if (entry === undefined) return false;""", """  redo(): boolean {
    const entry = this.#history[this.#position];
    if (entry === undefined || entry.marked === true) return false;""")
    edit('packages/core/src/commands/command-stack.ts', "  /** Records the current state as saved. The next command starts a new undo step. */",
"""  /** Whether the step `undo` would revert (or with `redo`, the one redo would apply) is marked. */
  isMarked(which: 'undo' | 'redo' = 'undo'): boolean {
    const entry = this.#history[which === 'undo' ? this.#position - 1 : this.#position];
    return entry?.marked === true;
  }

  /**
   * Applies someone else's change, already addressed to this copy, without an undo step.
   *
   * @param patches - The RFC 6902 patch.
   * @param effects - Its effects, performed by the host.
   * @param options - The label and author, and the functions over the stored steps.
   */
  applyRemote(
    patches: readonly JsonPatchOperation[],
    effects: readonly CommandEffect[] = [],
    options: {
      label?: string;
      author?: string;
      repath?: (patches: readonly JsonPatchOperation[]) => JsonPatchOperation[];
      touches?: (patches: readonly JsonPatchOperation[]) => boolean;
    } = {},
  ): void {
    const immer: Patch[] = patches.map((patch) => ({
      op: patch.op,
      path: parseJsonPointer(patch.path).map((segment) =>
        /^(0|[1-9][0-9]*)$/.test(segment) ? Number(segment) : segment,
      ),
      ...(patch.op === 'remove' ? {} : { value: patch.value }),
    }));
    this.#state = applyPatches(this.#state, immer);
    this.#coalesceTarget = undefined;
    const version = this.#nextVersion++;
    for (const entry of this.#history) {
      if (options.repath !== undefined) {
        entry.forwardJson = options.repath(entry.forwardJson);
        entry.inverseJson = options.repath(entry.inverseJson);
        entry.forward = toImmer(entry.forwardJson);
        entry.inverse = toImmer(entry.inverseJson);
      }
      if (options.touches?.(entry.forwardJson) === true) entry.marked = true;
    }
    const current = this.#history[this.#position - 1];
    if (current === undefined) this.#baseVersion = version;
    else current.version = version;
    this.#emit({
      type: 'remote',
      ...(options.label === undefined ? {} : { label: options.label }),
      ...(options.author === undefined ? {} : { author: options.author }),
      state: this.#state,
      patches: [...patches],
      effects: Object.freeze([...effects]),
    });
  }

  /** Records the current state as saved. The next command starts a new undo step. */""")
    edit('packages/core/src/commands/command-stack.ts', "import { immerPatchesToJsonPatch, type JsonPatchOperation } from './json-pointer';",
"""import { immerPatchesToJsonPatch, type JsonPatchOperation, parseJsonPointer } from './json-pointer';

function toImmer(patches: readonly JsonPatchOperation[]): Patch[] {
  return patches.map((patch) => ({
    op: patch.op,
    path: parseJsonPointer(patch.path).map((s) => (/^(0|[1-9][0-9]*)$/.test(s) ? Number(s) : s)),
    ...(patch.op === 'remove' ? {} : { value: patch.value }),
  }));
}""")

elif group == 'session':
    p = 'app/src/renderer/src/session/project-session.ts'
    edit(p, "  /** Marks elements whose data changed (by structural identity) for validation. */\n  #onCommand(event: CommandEvent): void {",
"""  /** Working together (ADR 0162): the bridge, set while the mod is shared or joined. */
  #together: TogetherHook | null = null;

  /** Sets or clears the working-together bridge; its runners load lazily. */
  setTogether(hook: TogetherHook | null): void {
    this.#together = hook;
    this.#publish();
  }

  /** Whether this window holds a guest's copy (save asks the host, no history, no Publish). */
  get isGuest(): boolean {
    return this.#together?.role === 'guest';
  }

  /** Starts working together: the runners and the link are a lazy chunk. */
  async startTogether(role: 'host' | 'guest'): Promise<void> {
    const { startTogether } = await loadTogether();
    this.setTogether(await startTogether(this, role));
  }

  /** Marks elements whose data changed (by structural identity) for validation. */
  #onCommand(event: CommandEvent): void {
    if (event.type !== 'remote') this.#together?.sent(event);""")
    edit(p, "  async save(): Promise<void> {", """  async save(): Promise<void> {
    if (this.#together?.role === 'guest') {
      await this.#together.requestSave();
      return;
    }""")
    edit(p, "type UpgradeModules = ", """/** The bridge the session calls while working together (ADR 0162 D6, B1477). */
interface TogetherHook {
  readonly role: 'host' | 'guest';
  sent(event: CommandEvent): void;
  requestSave(): Promise<void>;
  bigChange(label: string): Promise<boolean>;
}

let togetherModule: Promise<typeof import('./together-scratch')> | null = null;
function loadTogether(): Promise<typeof import('./together-scratch')> {
  togetherModule ??= import('./together-scratch');
  return togetherModule;
}

type UpgradeModules = """)
    open(root + 'app/src/renderer/src/session/together-scratch.ts', 'w').write("""export async function startTogether(_session: unknown, role: 'host' | 'guest') {
  return { role, sent() {}, async requestSave() {}, async bigChange() { return true; } };
}
""")
    # big-change option in applyChangeset
    s = open(root + p).read()
    m = re.search(r"  async applyChangeset\(\n(.*?)\n  \): Promise<[^>]*> \{\n", s, re.S)
    assert m
    edit(p, m.group(0), m.group(0) + "    if (this.#together !== null && !(await this.#together.bigChange('Apply changes'))) {\n      throw new Error('The person who shares the mod did not allow this change.');\n    }\n")
    edit('app/src/renderer/src/session/history-points.ts', "  /** `fs`, noting the files written or removed through it (the pictures and sounds, for labels). */",
"""  readonly #authors = new Map<string, Set<string>>();

  /** Notes who changed a thing while working together, for the next point's label. */
  noteAuthor(thing: string, author: string): void {
    const set = this.#authors.get(thing) ?? new Set<string>();
    set.add(author);
    this.#authors.set(thing, set);
  }

  /** The words a point's label gains: "Ruby block changed by Ben". */
  authorWords(): string[] {
    const words = [...this.#authors].map(([thing, who]) => `${thing} changed by ${[...who].join(' and ')}`);
    this.#authors.clear();
    return words;
  }

  /** `fs`, noting the files written or removed through it (the pictures and sounds, for labels). */""")

elif group == 'presence':
    for p in ['app/src/renderer/src/components/ElementSidebar.tsx', 'app/src/renderer/src/components/EditorArea.tsx']:
        s = open(root + p).read()
        # an import of React's lazy and a lazily loaded badge
        s = s.replace("\nexport function", """
const PresenceBadge = lazy(() => import('./together/PresenceBadge'));

/** Who else has a thing open (working together, ADR 0162 D4), by element key. */
export type PresenceMarks = ReadonlyMap<string, readonly { initial: string; colour: string; name: string }[]>;

function Marks({ marks }: { marks: PresenceMarks | undefined; }) {
  return marks === undefined || marks.size === 0 ? null : (
    <Suspense fallback={null}>
      <PresenceBadge marks={marks} />
    </Suspense>
  );
}
export function""", 1)
        if "import { lazy" not in s and "lazy," not in s:
            s = "import { lazy, Suspense } from 'react';\n" + s
        open(root + p, 'w').write(s)
    import os
    os.makedirs(root + 'app/src/renderer/src/components/together', exist_ok=True)
    open(root + 'app/src/renderer/src/components/together/PresenceBadge.tsx', 'w').write("""export default function PresenceBadge({ marks }: { marks: ReadonlyMap<string, readonly { initial: string; colour: string; name: string }[]> }) {
  return <span>{[...marks.values()].flat().map((m) => <span key={m.name} title={m.name} style={{ background: m.colour }}>{m.initial}</span>)}</span>;
}
""")
    edit('app/src/renderer/src/components/EditorArea.tsx', """        <h2 className="truncate font-semibold text-xl" title={name} data-testid="editor-name">""",
"""        <Marks marks={(globalThis as { msmPresence?: PresenceMarks }).msmPresence} />
        <h2 className="truncate font-semibold text-xl" title={name} data-testid="editor-name">""")
    s = open(root + 'app/src/renderer/src/components/ElementSidebar.tsx').read()
    i = s.index('function ElementRow(props: {')
    j = s.index('return (', i)
    s = s[:j] + "const presence = (globalThis as { msmPresence?: PresenceMarks }).msmPresence;\n  " + s[j:]
    k = s.index('</li>', j)
    s = s[:k] + "<Marks marks={presence} />\n    " + s[k:]
    open(root + 'app/src/renderer/src/components/ElementSidebar.tsx', 'w').write(s)

elif group == 'toolbar':
    edit('app/src/renderer/src/components/Toolbar.tsx', """      <ToolButton
        label="Home\"""", """      {props.onWorkTogether !== undefined && (
        <ToolButton
          label={props.together === undefined ? 'Work together' : `Working together (${props.together})`}
          tip="Invite someone to work on this mod with you"
          testId="toolbar-together"
          show="icon"
          icon={<Users size={iconSize} aria-hidden />}
          onClick={props.onWorkTogether}
        />
      )}
      <ToolButton
        label="Home\"""")
    s = open(root + 'app/src/renderer/src/components/Toolbar.tsx').read()
    s = s.replace("export function Toolbar(props: ToolbarProps) {", "export function Toolbar(props: ToolbarProps & { onWorkTogether?: () => void; together?: string }) {", 1)
    s = re.sub(r"import \{([^}]*)\} from 'lucide-react';", lambda m: "import {" + m.group(1).rstrip() + " Users, } from 'lucide-react';" if 'Users' not in m.group(1) else m.group(0), s, 1)
    open(root + 'app/src/renderer/src/components/Toolbar.tsx', 'w').write(s)
    edit('app/src/renderer/src/components/StatusBar.tsx', "      {project !== null && <span>{snapshot.dirty ? 'Not saved yet' : 'Saved'}</span>}",
"""      {project !== null && <span>{snapshot.dirty ? 'Not saved yet' : 'Saved'}</span>}
      {project !== null && together !== undefined && (
        <button type="button" className="min-h-[24px] cursor-pointer text-accent hover:underline" data-testid="status-together" onClick={together.onOpen}>
          {together.people === 0 ? 'Shared, nobody joined yet' : `Working together with ${together.names}`}
        </button>
      )}""")
    edit('app/src/renderer/src/components/StatusBar.tsx', "  bedrock = null,\n}: {", "  bedrock = null,\n  together,\n}: {\n  together?: { people: number; names: string; onOpen: () => void };")

elif group == 'settings':
    edit('app/src/renderer/src/components/settings-catalogue.ts', "export const SETTINGS_CATALOGUE: readonly SettingsCatalogueEntry[] = [",
"""export const SETTINGS_CATALOGUE: readonly SettingsCatalogueEntry[] = [
  {
    id: 'together-name',
    title: 'Your name when working together',
    sentence: 'The name others see beside the things you have open.',
    section: 'Working together',
    words: ['work together', 'name', 'shown name', 'collaborate', 'co-op'],
  },
  {
    id: 'together-stun',
    title: 'Finding each other over the internet',
    sentence: 'A free public address check tells each computer its public address; None uses only the same network, a VPN or your relay.',
    section: 'Working together',
    words: ['stun', 'address check', 'internet', 'none', 'network'],
  },
  {
    id: 'together-relay',
    title: 'A relay of your own',
    sentence: 'When two networks refuse a direct link, a TURN relay you run or are given carries it.',
    section: 'Working together',
    words: ['relay', 'turn', 'coturn', 'only through my relay', 'password'],
  },""")

elif group == 'palette':
    edit('app/src/renderer/src/commands/built-in-commands.ts', """> = {
  newProject: {""", """> = {
  workTogether: {
    title: 'Work together…',
    sentence: 'Invite someone to work on this mod with you.',
    words: ['work together', 'share my mod with a friend', 'collaborate', 'co-op', 'invite', 'edit together'],
  },
  joinMod: {
    title: 'Join a mod…',
    sentence: "Join a friend's mod with the invite code they sent you.",
    words: ['join a mod', 'invite code', 'multiplayer editing', 'co-op'],
  },
  whoIsHere: {
    title: 'Who is here',
    sentence: 'See who is working on this mod with you and what each has open.',
    words: ['who is here', 'people', 'guests', 'presence'],
  },
  stopSharing: {
    title: 'Stop sharing',
    sentence: 'Stop working together; guests can keep a copy.',
    words: ['stop sharing', 'end session', 'leave', 'send them out'],
  },
  newProject: {""")
