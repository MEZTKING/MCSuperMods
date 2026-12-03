/**
 * A stand-in for Java running a Fabric server (`java -Xmx…M -jar fabric-server-launch.jar
 * nogui` in the server folder, ADR 0133 D7, B762), used by `local-server-path.spec.ts`. The test
 * copies this file into a fake Java home under a fake Prism data folder (`<prism>/java/<name>/`,
 * with a `release` file naming the version and a `bin/java` wrapper script that starts this file
 * with Node), so main's Java search finds and starts it as it would the real program.
 *
 * It plays the server's part as main reads it, from the log lines alone (B760 N12):
 *
 * - `-version` prints the version line `java -version` prints (to standard error) and ends;
 * - without `eula=true` in the folder's `eula.txt` it prints the vanilla server's EULA line and
 *   ends with status 0, as the real server does;
 * - otherwise it prints a few start lines and `Done (…)! For help, type "help"`, then reads
 *   standard input: `stop` prints `Stopping server` and ends with status 0; any other line is
 *   logged and answered with an "Unknown command" line;
 * - appends one JSON line per event to `stub-java-log.jsonl` beside this file (what it saw: its
 *   arguments, folder, the mods there and the EULA), for the test.
 *
 * It ends by itself when a `stop` file appears beside it or after five minutes. Plain Node, no
 * dependencies. It never listens on a port.
 */

import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const cwd = process.cwd();
const VERSION = '25.0.1';
const POLL_MS = 100;
const LIFETIME_MS = 300_000;

function log(event, extra = {}) {
  appendFileSync(
    join(root, 'stub-java-log.jsonl'),
    `${JSON.stringify({ event, pid: process.pid, time: Date.now(), ...extra })}\n`,
  );
}

/** A line as the server's logger writes it. */
function say(thread, text) {
  const time = new Date().toTimeString().slice(0, 8);
  process.stdout.write(`[${time}] [${thread}/INFO]: ${text}\n`);
}

function readText(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

if (args.includes('-version')) {
  process.stderr.write(`openjdk version "${VERSION}" 2025-10-21 LTS\n`);
  process.exit(0);
}

const eula = /^\s*eula\s*=\s*true\s*$/m.test(readText(join(cwd, 'eula.txt')) ?? '');
const port = /^server-port=(\d+)\s*$/m.exec(readText(join(cwd, 'server.properties')) ?? '')?.[1];
log('start', {
  args,
  cwd,
  eula,
  port: port === undefined ? null : Number(port),
  mods: existsSync(join(cwd, 'mods')) ? readdirSync(join(cwd, 'mods')).sort() : [],
});

if (!eula) {
  say('main', 'Loading Minecraft with Fabric Loader');
  process.stdout.write(
    `[${new Date().toTimeString().slice(0, 8)}] [main/WARN]: Failed to load eula.txt\n`,
  );
  say(
    'main',
    'You need to agree to the EULA in order to run the server. Go to eula.txt for more info.',
  );
  log('eula-needed');
  process.exit(0);
}

say('main', 'Loading Minecraft with Fabric Loader');
say('Server thread', 'Starting minecraft server');
say('Server thread', `Starting Minecraft server on *:${port ?? 25565}`);
say('Server thread', 'Preparing level "world"');
say('Server thread', 'Done (1.234s)! For help, type "help"');
log('running');

const startedAt = Date.now();
const timer = setInterval(() => {
  if (existsSync(join(root, 'stop')) || Date.now() - startedAt > LIFETIME_MS) {
    log('stopped-by-test');
    process.exit(0);
  }
}, POLL_MS);

const input = createInterface({ input: process.stdin });
input.on('line', (line) => {
  const command = line.trim();
  log('command', { command });
  if (command === 'stop') {
    say('Server thread', 'Stopping server');
    say('Server thread', 'Saving worlds');
    clearInterval(timer);
    input.close();
    log('stopped');
    process.exit(0);
  }
  say('Server thread', 'Unknown or incomplete command, see below for error');
});
