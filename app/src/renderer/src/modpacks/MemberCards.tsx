/**
 * The Modpack Studio's **Your mods in it** (B750): one card per member mod, drawn as Home's Your
 * mods draws a mod (its picture or monogram, name, things and the Minecraft it is made for), with
 * its state in words (not found, made for another version) and **Open** and **Remove**. The
 * cards follow the modpack file at once; pictures and counts arrive after (`memberSummary`).
 *
 * Test ids: `modpack-members`, `modpack-member` (each card), `modpack-member-picture-<n>`,
 * `modpack-member-things`, `modpack-member-state`, `modpack-member-open`,
 * `modpack-member-remove`.
 *
 * @packageDocumentation
 */

import type { TargetFacts } from '@msm/plugin-api';
import { FolderOpen, X } from 'lucide-react';
import type { ModpackMemberSummary, ModpackMemberView } from '../../../shared/platform';
import { madeForWords, thingsInWords } from '../components/home/recent-summary';
import { ModPicture } from '../components/home/YourMods';
import { Button } from '../components/ui/Button';
import { madeForText } from './test-modpack';

/** The words of the member cards. */
export const MEMBER_WORDS = {
  none: "None yet. Add the open mod, or another mod's folder.",
  moved: 'A mod that was moved',
  notFound: "This mod's folder is not there any more.",
  open: 'Open',
  remove: 'Remove',
} as const;

/** Props of {@link MemberCards}. */
export interface MemberCardsProps {
  members: readonly ModpackMemberView[];
  /** Each member's card facts by member path, as they arrive. */
  summaries: ReadonlyMap<string, ModpackMemberSummary>;
  /** The data URL of each member's picture by member path. */
  pictures: ReadonlyMap<string, string>;
  /** The modpack's target id. */
  targetId: string;
  targets: readonly TargetFacts[];
  busy: boolean;
  onOpen(member: ModpackMemberView): void;
  onRemove(member: ModpackMemberView): void;
}

/** Your mods in it. */
export function MemberCards(props: MemberCardsProps) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0" data-testid="modpack-members">
      {props.members.length === 0 && <li className="text-muted text-sm">{MEMBER_WORDS.none}</li>}
      {props.members.map((member, index) => {
        const name = member.name ?? MEMBER_WORDS.moved;
        const summary = props.summaries.get(member.path);
        const otherTarget = member.found && member.targetId !== props.targetId;
        const madeFor = member.found ? madeForWords(member.targetId, props.targets, false) : null;
        return (
          <li
            key={member.path}
            data-testid="modpack-member"
            data-found={member.found ? 'true' : 'false'}
            className="flex w-72 flex-col gap-2 rounded-md border border-border bg-panel p-2 text-sm"
          >
            <div className="flex gap-2">
              <ModPicture
                name={name}
                picture={props.pictures.get(member.path) ?? null}
                index={index}
                testId={`modpack-member-picture-${index}`}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <h4 className="truncate font-semibold text-sm" title={name}>
                  {name}
                </h4>
                {member.found ? (
                  <>
                    <p className="text-muted text-xs" data-testid="modpack-member-things">
                      {summary === undefined ? ' ' : thingsInWords(summary.things)}
                    </p>
                    {madeFor !== null && !otherTarget && (
                      <p className="text-muted text-xs">{madeFor}</p>
                    )}
                    {otherTarget && (
                      <p className="text-error text-xs" data-testid="modpack-member-state">
                        {madeForText(props.targets, member.targetId)}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-error text-xs" data-testid="modpack-member-state">
                    {MEMBER_WORDS.notFound}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-auto flex items-center gap-1.5">
              <Button
                aria-label={`${MEMBER_WORDS.open} ${name}`}
                data-testid="modpack-member-open"
                disabled={!member.found || props.busy}
                onClick={() => props.onOpen(member)}
              >
                <FolderOpen size={14} aria-hidden />
                {MEMBER_WORDS.open}
              </Button>
              <span className="flex-1" />
              <Button
                aria-label={`${MEMBER_WORDS.remove} ${name}`}
                data-testid="modpack-member-remove"
                disabled={props.busy}
                onClick={() => props.onRemove(member)}
              >
                <X size={14} aria-hidden />
                {MEMBER_WORDS.remove}
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
