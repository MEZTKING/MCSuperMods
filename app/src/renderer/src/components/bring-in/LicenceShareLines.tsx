/**
 * The licence warning of every export and share dialog (ADR 0151 D13; B1253): one line for each
 * source of the open mod whose licence does not allow sharing or asks for credit or the same
 * licence, naming the source, its author and its licence and what it asks. A warning only: the
 * dialog's buttons stay as they are. Nothing when the mod holds no brought-in files, or only
 * files under an open licence or in the public domain.
 *
 * The words come from `bring-in/licences.ts`, loaded only when the mod holds a source record, so
 * the dialogs that are in the first paint stay as small as they were.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { Scale } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUiStore } from '../../store/ui-store';

/** The setting of a brought-in mod's source records (`bring-in/source-record.ts`). */
const SOURCE_SETTING = 'msm.source';

/** Props of {@link LicenceShareLines}. */
export interface LicenceShareLinesProps {
  /** The mod; absent: the open one. */
  project?: Pick<Project, 'settings'> | null;
  /** Each line's test id. */
  testId: string;
}

/** The licence warning lines of an export or share dialog. */
export function LicenceShareLines({ project, testId }: LicenceShareLinesProps) {
  const open = useUiStore((state) => state.snapshot?.project ?? null);
  const mod = project === undefined ? open : project;
  const source = mod?.settings[SOURCE_SETTING];
  const [lines, setLines] = useState<readonly string[]>([]);
  useEffect(() => {
    if (source === undefined) {
      setLines([]);
      return undefined;
    }
    let live = true;
    void import('../../bring-in/licences').then(({ licenceShareLines }) => {
      if (live) setLines(licenceShareLines({ settings: { [SOURCE_SETTING]: source } }));
    });
    return () => {
      live = false;
    };
  }, [source]);
  if (lines.length === 0) return null;
  return (
    <>
      {lines.map((line) => (
        <p key={line} className="flex items-start gap-1.5 text-sm" data-testid={testId}>
          <Scale size={14} aria-hidden className="mt-0.5 shrink-0" />
          <span>{line}</span>
        </p>
      ))}
    </>
  );
}
