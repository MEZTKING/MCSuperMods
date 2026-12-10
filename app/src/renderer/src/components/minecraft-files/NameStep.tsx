/**
 * The name step of **Start from this** (ADR 0150 D3): the name in words the copy gets in the
 * user's own namespace, with the id made from it (as **Add to your mod** makes one) under More
 * options. Enter starts; **Back** returns to the two ways in.
 *
 * Test ids: `mc-files-name`, `mc-files-name-id`, `mc-files-start-confirm`, `mc-files-name-back`.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { useId, useState } from 'react';
import type { MinecraftEntry } from '../../minecraft-files/catalogue';
import { fieldClass } from '../NewElementDialog';
import { Button, primaryButtonClass } from '../ui/Button';
import { MoreOptions } from '../ui/MoreOptions';
import { startedId, suggestedName } from './use-minecraft-files';

/** Props of {@link NameStep}. */
export interface NameStepProps {
  readonly entry: MinecraftEntry;
  readonly project: Project | null;
  /** The user's namespace the copy goes to. */
  readonly namespace: string;
  readonly busy: boolean;
  onStart(name: string): void;
  onBack(): void;
}

/** The name step. */
export function NameStep(props: NameStepProps) {
  const { entry } = props;
  const [name, setName] = useState(() => suggestedName(entry));
  const nameId = useId();
  const id = startedId(entry, name, props.project, props.namespace);
  const start = (): void => {
    if (id !== null && !props.busy) props.onStart(name);
  };
  return (
    <form
      className="flex flex-col gap-2"
      aria-label="Start from this"
      onSubmit={(event) => {
        event.preventDefault();
        start();
      }}
    >
      <label htmlFor={nameId} className="font-medium text-sm">
        What do you call yours?
      </label>
      <input
        id={nameId}
        data-testid="mc-files-name"
        className={fieldClass}
        value={name}
        // biome-ignore lint/a11y/noAutofocus: the step asks for this one thing.
        autoFocus
        onChange={(event) => setName(event.target.value)}
      />
      <p className="text-muted text-xs">
        Yours starts as a copy of Minecraft's {entry.name}. Minecraft's own stays as it is.
      </p>
      {id === null && (
        <p role="alert" className="text-error text-sm">
          Give it a name first.
        </p>
      )}
      <MoreOptions storageKey="mc-files-name-more">
        <p className="text-sm">
          Its id: <code data-testid="mc-files-name-id">{id ?? '…'}</code>
        </p>
      </MoreOptions>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          data-testid="mc-files-start-confirm"
          className={primaryButtonClass}
          disabled={id === null || props.busy}
        >
          Start from this
        </button>
        <Button type="button" data-testid="mc-files-name-back" onClick={props.onBack}>
          Back
        </Button>
      </div>
    </form>
  );
}
