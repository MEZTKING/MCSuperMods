/**
 * The element on Bedrock, behind the **On Bedrock** tab (ADR 0155 D12; B1313): the window
 * gathers the mod as Export for Bedrock does (`gather.ts`) and asks main for the element's answer
 * (`bedrockExport:previewElement`) at once and again a moment after each edit; the latest answer
 * wins. A status line (**Goes to Bedrock**, **Goes with changes** with the list, **Left out**
 * with the reason), then the kind's part view, each reusing an existing view: the geo model and
 * animated model views, the recipe grid, the building view, Play. A chunk of its own, loaded when
 * the tab is chosen.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { BedrockLowering, TargetFacts } from '@msm/plugin-api';
import { type ComponentType, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BedrockExportPlatform,
  BedrockExportPreviewAnswer,
} from '../../../../../shared/bedrock-export';
import type { ResourceFolders } from '../../../preview/model-chain';
import { EXTRAS_KIND, extrasSubject, FILE_KIND } from '../../../studios/bedrock/extras-model';
import { type BedrockGatherSource, gatherRequest } from '../gather';
import type { OnBedrockSession } from '../OnBedrockTab';
import {
  definition,
  lineWords,
  ON_BEDROCK_WORDS,
  type OnBedrockPart,
  type OnBedrockStatus,
  partOf,
  previewAsker,
  statusOf,
  statusWords,
} from '../on-bedrock-model';
import BlockPart from './BlockPart';
import FilesPart from './FilesPart';
import FunctionPart from './FunctionPart';
import ItemPart from './ItemPart';
import LootPart from './LootPart';
import MergedFilePart from './MergedFilePart';
import MobPart from './MobPart';
import RecipePart from './RecipePart';
import StructurePart from './StructurePart';
import type { PartProps, ReadProjectAsset } from './shared';
import { SoundPart, WordsPart } from './WordsPart';

const PARTS: Readonly<Record<OnBedrockPart, ComponentType<PartProps>>> = {
  block: BlockPart,
  item: ItemPart,
  mob: MobPart,
  geo: MobPart,
  recipe: RecipePart,
  loot: LootPart,
  function: FunctionPart,
  structure: StructurePart,
  words: WordsPart,
  sound: SoundPart,
  files: FilesPart,
};

/** The gatherer's view of the open mod over the session. */
export function sourceOf(project: Project, session: OnBedrockSession): BedrockGatherSource {
  return {
    project,
    target:
      session.availableTargets.find((facts) => facts.id === session.target.id) ??
      (session.target as TargetFacts),
    kindOf: (kind) => session.registry.get(kind),
    isPluginKind: (kind) => {
      const plugin = session.kindPlugins.get(kind);
      return session.externalPlugins.some((state) => state.id === plugin);
    },
  };
}

/** What the view shows. */
type ViewState =
  | { readonly kind: 'checking' }
  | { readonly kind: 'failed'; readonly message: string }
  | {
      readonly kind: 'ready';
      readonly answer: Extract<BedrockExportPreviewAnswer, { ok: true }>;
      readonly lowering: BedrockLowering | undefined;
      /** From the edit to the answer, in milliseconds. */
      readonly ms: number;
    };

/** Props of {@link OnBedrockView}. */
export interface OnBedrockViewProps {
  readonly project: Project;
  readonly element: Element;
  readonly session: OnBedrockSession;
  readonly platform: BedrockExportPlatform;
  /** The In Java view, for a structure. */
  readonly java: ReactNode;
  readonly readProjectAsset: ReadProjectAsset;
  readonly folders: ResourceFolders;
  readonly webgl: boolean;
}

/** One element's Bedrock answer, asked again after each edit; the latest answer wins. */
export function useOnBedrock(props: OnBedrockViewProps): ViewState {
  const [state, setState] = useState<ViewState>({ kind: 'checking' });
  const latest = useRef(props);
  latest.current = props;
  const asker = useMemo(
    () =>
      previewAsker<{
        answer: BedrockExportPreviewAnswer;
        lowering: BedrockLowering | undefined;
      }>(
        ({ answer, lowering }, ms) =>
          setState(
            answer.ok
              ? { kind: 'ready', answer, lowering, ms }
              : { kind: 'failed', message: answer.message },
          ),
        (error) =>
          setState({
            kind: 'failed',
            message: error instanceof Error ? error.message : String(error),
          }),
      ),
    [],
  );
  useEffect(() => () => asker.stop(), [asker]);
  const { project, element } = props;
  useEffect(() => {
    asker.ask(async () => {
      const { session, platform } = latest.current;
      const request = await gatherRequest(sourceOf(project, session), platform);
      const ref = { id: element.id, kind: element.kind };
      const own = request.elements.find(
        (item) => item.element.id === ref.id && item.element.kind === ref.kind,
      );
      const answer = await platform.previewElement({ ...request, element: ref });
      return { answer, lowering: own?.lowering };
    });
  }, [asker, project, element]);
  return state;
}

/** The status line: what goes, with the list of changes or the reason it is left out. */
export function StatusLine(props: { status: OnBedrockStatus }) {
  const { status } = props;
  const lines = status.kind === 'changes' || status.kind === 'left-out' ? status.lines : [];
  const edge =
    status.kind === 'left-out'
      ? 'border-error'
      : status.kind === 'changes'
        ? 'border-warning'
        : 'border-border';
  return (
    <div
      role="status"
      className={`flex flex-col gap-1 rounded border px-3 py-2 ${edge}`}
      data-testid="on-bedrock-status"
      data-status={status.kind}
    >
      <p className="text-sm font-semibold" data-testid="on-bedrock-status-words">
        {statusWords(status)}
      </p>
      {status.kind === 'carried' && (
        <p className="text-sm text-muted">{ON_BEDROCK_WORDS.carriedHelp}</p>
      )}
      {lines.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-sm" data-testid="on-bedrock-status-lines">
          {lines.map((line, index) => (
            <li key={index}>{lineWords(line)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The part view of an element: by kind, but a Bedrock file of your own by what it holds (a block
 * or an item file drawn as one, any other file as its text).
 */
function partFor(element: Element, answer: PartProps['answer']): ComponentType<PartProps> {
  if (element.kind !== FILE_KIND) return PARTS[partOf(element.kind)];
  if (definition(answer.files, 'minecraft:block') !== undefined) return BlockPart;
  if (definition(answer.files, 'minecraft:item') !== undefined) return ItemPart;
  return FilesPart;
}

/**
 * The element on Bedrock: the status line and the kind's part view. Bedrock extras show the
 * thing they add to, with them merged (ADR 0160 D8, B1438).
 */
export default function OnBedrockView(props: OnBedrockViewProps) {
  const subject =
    props.element.kind === EXTRAS_KIND
      ? extrasSubject(props.project, props.element)
      : props.element;
  const state = useOnBedrock(subject === undefined ? props : { ...props, element: subject });
  if (subject === undefined) {
    return (
      <p role="status" className="text-sm text-muted" data-testid="on-bedrock-extras-none">
        They add to no block, item, mob, recipe, loot table or function of this mod yet, so nothing
        on Bedrock changes.
      </p>
    );
  }
  if (state.kind === 'checking') {
    return (
      <p role="status" className="text-sm text-muted" data-testid="on-bedrock-checking">
        {ON_BEDROCK_WORDS.checking}
      </p>
    );
  }
  if (state.kind === 'failed') {
    return (
      <div role="status" className="flex flex-col gap-1 text-sm" data-testid="on-bedrock-failed">
        <p>{ON_BEDROCK_WORDS.failed}</p>
        {state.message !== '' && <p className="text-muted">{state.message}</p>}
      </div>
    );
  }
  const status = statusOf(state.answer);
  const Part = partFor(subject, state.answer);
  const parts = {
    project: props.project,
    element: subject,
    answer: state.answer,
    lowering: state.lowering,
    readProjectAsset: props.readProjectAsset,
    folders: props.folders,
    webgl: props.webgl,
    java: props.java,
  };
  return (
    <section
      aria-label={ON_BEDROCK_WORDS.bedrock}
      className="flex flex-col gap-3"
      data-testid="on-bedrock"
      data-answer-ms={Math.round(state.ms)}
    >
      <StatusLine status={status} />
      {status.kind !== 'missing' && <Part {...parts} />}
      {status.kind !== 'missing' && subject.kind === FILE_KIND && Part !== FilesPart && (
        <FilesPart {...parts} />
      )}
      {status.kind !== 'missing' && <MergedFilePart {...parts} />}
    </section>
  );
}
