import type { SectionNode } from '@msm/plugin-api';
import { Section as StudioSection } from '../../../studios/worldgen/parts';
import { type NodeProps, testIdOf, text } from './kit';

/** `Section`: drawn as a Studio's section, its help as the one-line why. */
export function Section({ node, kit, path }: NodeProps<SectionNode>) {
  const help = text(node.help);
  return (
    <StudioSection
      title={text(node.title)}
      testId={testIdOf(node, path)}
      {...(help === '' ? {} : { why: help })}
    >
      {kit.nodes(node.children, path)}
    </StudioSection>
  );
}
