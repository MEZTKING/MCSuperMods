/**
 * Words and sounds on Bedrock (ADR 0155 D12; B1313): a language file's words in each Bedrock
 * language, and a sounds file's events, each with **Play** on its first sound.
 *
 * @packageDocumentation
 */

import { SoundPlayButton } from '../../../audio/SoundPlayButton';
import { languageLines, ON_BEDROCK_WORDS, soundsOf } from '../on-bedrock-model';
import { PartHeading, type PartProps } from './shared';

/** A language file: its words in each Bedrock language. */
export function WordsPart(props: PartProps) {
  const languages = languageLines(props.lowering);
  return (
    <div className="flex flex-col gap-2" data-testid="on-bedrock-words">
      <PartHeading>{ON_BEDROCK_WORDS.languages}</PartHeading>
      {languages.length === 0 ? (
        <p className="text-sm text-muted">{ON_BEDROCK_WORDS.noWords}</p>
      ) : (
        languages.map((language) => (
          <section
            key={language.code}
            className="flex flex-col gap-0.5"
            data-testid="on-bedrock-language"
          >
            <h4 className="text-xs text-muted">{language.code}</h4>
            <ul className="text-sm">
              {language.lines.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

/** A sounds file: each Bedrock sound event, with **Play**. */
export function SoundPart(props: PartProps) {
  const sounds = soundsOf(props.lowering);
  return (
    <div className="flex flex-col gap-2" data-testid="on-bedrock-sounds">
      <PartHeading>{ON_BEDROCK_WORDS.sounds}</PartHeading>
      {sounds.length === 0 ? (
        <p className="text-sm text-muted">{ON_BEDROCK_WORDS.noSounds}</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {sounds.map((sound) => (
            <li
              key={sound.event}
              className="flex items-center gap-2"
              data-testid="on-bedrock-sound"
            >
              {sound.file !== undefined && (
                <SoundPlayButton
                  file={sound.file}
                  project={props.project}
                  readProjectAsset={props.readProjectAsset}
                  compact
                  testId="on-bedrock-play"
                />
              )}
              <code>{sound.event}</code>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
