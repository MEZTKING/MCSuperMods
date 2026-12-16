// B1398: starts the server in <dir>, lists the packs, runs the given commands, stops; prints the log.
import { spawn } from 'node:child_process';
const [dir, ...cmds] = process.argv.slice(2);
const JAVA = process.env.JAVA ?? 'java';
const srv = spawn(JAVA, ['-Xmx1500m', '-jar', 'server.jar', 'nogui'], { cwd: dir });
let buf = ''; let sent = false;
srv.stdout.on('data', (d) => { buf += d; process.stdout.write(d);
  if (!sent && /Done \(/.test(buf)) { sent = true; for (const c of ['datapack list', ...cmds]) srv.stdin.write(`${c}\n`); setTimeout(() => srv.stdin.write('stop\n'), 6000); } });
srv.stderr.on('data', (d) => process.stdout.write(d));
