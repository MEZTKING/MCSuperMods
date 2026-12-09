/**
 * **From a file** (ADR 0145 D3; B1125): a `.litematic`, `.schem`, `.schematic` or `.nbt`, or
 * Bedrock's `.mcstructure` (ADR 0146 A8; B1147), read by main's worker. **Choose a file…** asks main to show the open dialog and read the file itself
 * (up to 256 MB); a file the dialog was opened with (Import Structure…) is handed over as it is.
 *
 * @packageDocumentation
 */

import { useEffect, useRef } from 'react';
import { Button } from '../../components/ui/Button';
import { answered } from '../client';
import type { SourceStepProps } from '../sources';
import { StartRow, useWork } from '../work';

export default function FromFile(props: SourceStepProps) {
  const { client, onCopy } = props;
  const work = useWork();
  const started = useRef(false);

  const read = (file?: { name: string; data: Uint8Array }) =>
    work.run(file === undefined ? 'Waiting for a file…' : `Reading ${file.name}…`, async () => {
      const answer = answered(
        await client.platform.readFile({
          session: client.session,
          targetId: client.targetId,
          ...client.context(),
          ...(file === undefined ? {} : { file }),
        }),
      );
      onCopy({ copy: answer.copy });
    });

  useEffect(() => {
    if (started.current || props.file === undefined) return;
    started.current = true;
    void read(props.file);
  }, []);

  return (
    <div className="flex flex-col gap-2" data-testid="copy-building-file">
      {props.notice !== undefined && <p className="text-sm">{props.notice}</p>}
      <p className="text-sm">
        Litematica (.litematic), WorldEdit (.schem, .schematic), Minecraft’s structure files (.nbt)
        and Bedrock’s (.mcstructure). Blocks this Minecraft lacks are named on the next step.
      </p>
      <StartRow
        work={work}
        label="Choose a file…"
        testId="copy-building-choose-file"
        onStart={() => void read()}
      >
        <Button onClick={() => void client.cancel()}>Stop</Button>
      </StartRow>
    </div>
  );
}
