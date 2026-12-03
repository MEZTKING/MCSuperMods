// @vitest-environment happy-dom
/**
 * The words of Settings > Plugins and the question before install (ADR 0137 D4, D14; B845):
 * every permission code has its sentence, the sentences are ADR 0137 D4's, no code or full host
 * shows in them, and every point a plugin can declare says what it adds.
 */

import {
  APP_POINT_NAMES,
  CONTENT_CAPABILITIES,
  PLUGIN_PERMISSION_CODES,
  type PluginPermission,
} from '@msm/plugin-api';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CAPABILITY_WORDS,
  capabilityLines,
  joinWords,
  networkSentence,
  PERMISSION_SENTENCES,
  permissionDetail,
  permissionLines,
  sendLine,
  siteName,
} from '../../src/renderer/src/components/plugins/permission-words';
import { expectPlain } from './plain-sweep';

afterEach(cleanup);

/** ADR 0137 D4's table, word for word. */
const ADR_SENTENCES: Record<string, string> = {
  'project:read': 'See everything in the mod you have open',
  'assets:read': "See your mod's pictures, sounds and models",
  'project:write': 'Change your mod. Every change can be undone',
  network: 'Send and get things from example.com',
  'files:pick': 'Read or save a file you choose',
  'clipboard:write': 'Copy things for you to paste',
  storage: 'Remember its own settings',
  'ai:tools': 'Give the AI helper new skills',
  'game:hooks': 'Run when you export or press Play',
};

/** One permission of each code, `network` naming one host in full. */
const ONE_OF_EACH: PluginPermission[] = PLUGIN_PERMISSION_CODES.map((code) =>
  code === 'network' ? { code, hosts: ['api.example.com'] } : code,
) as PluginPermission[];

/** The sentences rendered as the card and the question render them. */
function Lines({ permissions }: { permissions: readonly PluginPermission[] }) {
  return (
    <div data-testid="lines">
      {permissionLines(permissions).map((line) => (
        <p key={line.text}>{line.text}</p>
      ))}
    </div>
  );
}

describe('permission words (ADR 0137 D4)', () => {
  it.each(PLUGIN_PERMISSION_CODES)('%s has its sentence, with no code in it', (code) => {
    const permission = ONE_OF_EACH.find(
      (entry) => (typeof entry === 'string' ? entry : entry.code) === code,
    ) as PluginPermission;
    const [line] = permissionLines([permission]);
    expect(line?.code).toBe(code);
    expect(line?.text).toBe(ADR_SENTENCES[code]);
    for (const other of PLUGIN_PERMISSION_CODES) expect(line?.text).not.toContain(other);
    expect(line?.text).not.toContain('api.example.com');
    const { getByTestId } = render(<Lines permissions={[permission]} />);
    expectPlain(getByTestId('lines'));
  });

  it('has a sentence for every code but network, which names the sites', () => {
    expect(Object.keys(PERMISSION_SENTENCES).sort()).toEqual(
      PLUGIN_PERMISSION_CODES.filter((code) => code !== 'network').sort(),
    );
    expect(networkSentence(['api.example.com', 'cdn.example.com', 'raw.github.io'])).toBe(
      'Send and get things from example.com and github.io',
    );
    expect(networkSentence(['a.one.org', 'b.two.org', 'three.net'])).toBe(
      'Send and get things from one.org, two.org and three.net',
    );
  });

  it('adds the line about sending the mod when it can read it and use the internet', () => {
    const network: PluginPermission = { code: 'network', hosts: ['api.example.com'] };
    expect(sendLine(['project:read', network])).toBe(
      'It can send what is in your mod to example.com.',
    );
    expect(sendLine(['assets:read', network])).toBe(
      'It can send what is in your mod to example.com.',
    );
    expect(sendLine([network])).toBeNull();
    expect(sendLine(['project:read'])).toBeNull();
    const lines = permissionLines(ONE_OF_EACH);
    expect(lines.map((line) => line.code)).toEqual([
      'project:read',
      'assets:read',
      'project:write',
      'network',
      'files:pick',
      'clipboard:write',
      'storage',
      'ai:tools',
      'game:hooks',
      'send',
    ]);
    const { getByTestId } = render(<Lines permissions={ONE_OF_EACH} />);
    expectPlain(getByTestId('lines'));
    expect(getByTestId('lines').textContent).not.toMatch(/plugin\.|api\.example/);
  });

  it('shows codes and hosts in full only as details (More options)', () => {
    expect(permissionDetail('project:read')).toBe('project:read');
    expect(permissionDetail({ code: 'network', hosts: ['api.example.com', 'b.example.com'] })).toBe(
      'network: api.example.com, b.example.com',
    );
  });

  it('names a site by its short name', () => {
    expect(siteName('api.example.com')).toBe('example.com');
    expect(siteName('example.com')).toBe('example.com');
    expect(siteName('files.example.co.uk')).toBe('example.co.uk');
    expect(siteName('Example.COM.')).toBe('example.com');
    expect(joinWords(['a'])).toBe('a');
    expect(joinWords(['a', 'b', 'c'])).toBe('a, b and c');
  });
});

describe('what a plugin adds (ADR 0137 D2)', () => {
  it('says what every point adds, in plain words', () => {
    const points = [...CONTENT_CAPABILITIES, ...APP_POINT_NAMES];
    expect(Object.keys(CAPABILITY_WORDS).sort()).toEqual([...points].sort());
    const lines = capabilityLines(points);
    expect(lines).toHaveLength(points.length);
    const { container } = render(
      <div data-testid="adds">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>,
    );
    expectPlain(container);
    expect(capabilityLines(['elementKinds', 'elementKinds', 'unknown'])).toEqual([
      'New kinds of things to make',
    ]);
  });
});
