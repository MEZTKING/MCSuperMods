/**
 * Settings > **Bedrock** (ADR 0160 D5; B1434): where Test in Bedrock writes the add-on's packs.
 * The folder found on this computer (Minecraft Bedrock, else its Preview), or one the user chose
 * in main's own dialog (`com.mojang`, holding `development_behavior_packs` and
 * `development_resource_packs`); **Use the one found** forgets the choice. Main says each state
 * in a sentence, on Mac and Linux that Test in Bedrock works on Windows.
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import type { BedrockDevPlatform, BedrockDevStatus } from '../../../../shared/bedrock-dev';
import { Button } from '../ui/Button';
import { TEST_IN_BEDROCK_WORDS as WORDS } from './test-in-bedrock-words';

const pathClass = 'break-all font-mono text-sm [overflow-wrap:anywhere]';

export function BedrockSettingsSection(props: { platform: BedrockDevPlatform }) {
  const { platform } = props;
  const [status, setStatus] = useState<BedrockDevStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    platform.status().then(
      (answer) => {
        if (live) setStatus(answer);
      },
      (problem: unknown) => {
        if (live) setError(problem instanceof Error ? problem.message : String(problem));
      },
    );
    return () => {
      live = false;
    };
  }, [platform]);

  const change = async (how: 'chooseFolder' | 'useFoundFolder'): Promise<void> => {
    setError(null);
    try {
      const answer = await platform[how]();
      if (answer.ok) setStatus({ windows: answer.windows, folder: answer.folder });
      else if (answer.code !== 'cancelled') setError(answer.message);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    }
  };

  return (
    <section className="flex flex-col gap-2" data-testid="settings-bedrock" aria-label="Bedrock">
      <h3>{WORDS.settingsHeading}</h3>
      <div className="flex flex-col gap-1" data-setting="bedrock-dev-folder">
        <span className="font-semibold" data-setting-label>
          {WORDS.settingsLabel}
        </span>
        <p className="m-0 text-sm" data-testid="settings-bedrock-status">
          {status === null ? WORDS.settingsChecking : status.folder.message}
        </p>
        {status?.folder.folder !== null && status?.folder.folder !== undefined && (
          <span className={pathClass} data-testid="settings-bedrock-folder">
            {status.folder.folder}
          </span>
        )}
        <div className="flex flex-wrap gap-1.5">
          <Button data-testid="settings-bedrock-choose" onClick={() => void change('chooseFolder')}>
            {WORDS.settingsChoose}
          </Button>
          {status?.folder.kind === 'chosen' && (
            <Button
              data-testid="settings-bedrock-use-found"
              onClick={() => void change('useFoundFolder')}
            >
              {WORDS.settingsUseFound}
            </Button>
          )}
        </div>
        {error !== null && (
          <p className="m-0 text-sm text-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
