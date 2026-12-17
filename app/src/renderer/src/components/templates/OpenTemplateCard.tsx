/**
 * The card of **Open a template…** (ADR 0161 D4 as found; B1460): main opens the file (a
 * `.msmtemplate`, or a template saved as `.zip`) and checks it under the format's limits; the
 * card says what it is, headed "Not checked by MCSuperMods" for a file, and **Keep it** puts it in
 * My templates, where the Add dialog offers it. Nothing is added to a mod here.
 *
 * @packageDocumentation
 */

import { useEffect, useRef, useState } from 'react';
import type { TemplateOpened, TemplatesPlatform } from '../../../../shared/templates';
import { USE_WORDS } from '../../templates/use/words';
import { Modal } from '../NewElementDialog';
import type { OpenTemplateStart } from './open';
import { TemplateCardBody } from './TemplateCardBody';

type State =
  | { readonly step: 'reading' }
  | { readonly step: 'refused'; readonly message: string }
  | { readonly step: 'card'; readonly opened: TemplateOpened; readonly kept: boolean };

/** The card over a template file (also the module's default, for the window's `lazy`). */
export default function OpenTemplateCard(props: {
  platform: Pick<TemplatesPlatform, 'openFile' | 'keep'>;
  start: OpenTemplateStart;
  onClose(): void;
  /** After **Keep it** (Settings > Templates lists it again). */
  onKept?(): void;
}) {
  const [state, setState] = useState<State>({ step: 'reading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = useRef(props.onClose);
  close.current = props.onClose;
  const { platform, start } = props;

  useEffect(() => {
    let live = true;
    void platform.openFile(start.type === 'path' ? { path: start.path } : {}).then(
      (answer) => {
        if (!live) return;
        if (answer.ok) setState({ step: 'card', opened: answer.opened, kept: false });
        else if (answer.code === 'cancelled') close.current();
        else setState({ step: 'refused', message: answer.message });
      },
      (problem: unknown) => {
        if (live) {
          setState({
            step: 'refused',
            message: problem instanceof Error ? problem.message : String(problem),
          });
        }
      },
    );
    return () => {
      live = false;
    };
  }, [platform, start]);

  const keep = async (opened: TemplateOpened): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const answer = await platform.keep({ handle: opened.handle });
      if (!answer.ok) setError(answer.message);
      else {
        setState({ step: 'card', opened, kept: true });
        props.onKept?.();
      }
    } finally {
      setBusy(false);
    }
  };

  const done = state.step !== 'card' || state.kept || state.opened.kept;
  return (
    <Modal
      title={USE_WORDS.openTemplate.replace('…', '')}
      error={state.step === 'refused' ? state.message : error}
      size="medium"
      testId="open-template"
      submitLabel={done ? 'Close' : USE_WORDS.keepIt}
      busy={busy || state.step === 'reading'}
      onCancel={props.onClose}
      onSubmit={() => {
        if (state.step === 'card' && !done) void keep(state.opened);
        else props.onClose();
      }}
    >
      {state.step === 'reading' && (
        <p className="m-0 text-muted text-sm" data-testid="open-template-reading">
          {USE_WORDS.reading}
        </p>
      )}
      {state.step === 'card' && (
        <>
          <p
            className="m-0 font-semibold text-sm"
            data-testid="open-template-heading"
            role={state.opened.source === 'file' ? 'note' : undefined}
          >
            {state.opened.source === 'file' ? USE_WORDS.notChecked : USE_WORDS.checked}
          </p>
          <TemplateCardBody
            manifest={state.opened.manifest}
            picture={state.opened.picture}
            testId="open-template-card"
          />
          {(state.kept || state.opened.kept) && (
            <p className="m-0 text-sm" role="status" data-testid="open-template-kept">
              {state.kept ? USE_WORDS.kept : USE_WORDS.keptAlready}
            </p>
          )}
        </>
      )}
    </Modal>
  );
}

export { OpenTemplateCard };
