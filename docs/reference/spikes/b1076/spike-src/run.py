# B900 spike driver: a Fabric dedicated server (the Loom-cached jars B880 used) with Fabric API and the throwaway tracer mod,
# a flat world, one stand-in player; loads a case file, sprints until the tracer says ALLDONE, copies the traces out.
# Usage: python3 run.py <26.3|26.4> <cases.json> <out-dir> [extra-pack-dir ...]
# B1076: `python3 run.py <26.3|26.4> sweep:<out.json> <log-name> [extra mod jars]` runs the registry sweep (R30) instead.
import os, queue, random, shutil, subprocess, sys, threading, time

S = os.environ['B900_SCRATCH']
JAVA = os.environ.get('B900_JAVA', 'java')
CACHE = os.environ['B880_CACHE']
FULL = {'26.3': '26.3', '26.4': '26.4-snapshot-7'}
FAPI = {'26.3': 'fabric-api-0.165.2+26.3.jar', '26.4': 'fabric-api-0.165.4+26.4.jar'}


def main():
    version, cases, out = sys.argv[1], os.path.abspath(sys.argv[2]), os.path.abspath(sys.argv[3])
    extra_mods = [a for a in sys.argv[4:] if a.endswith('.jar')]
    packs = [a for a in sys.argv[4:] if not a.endswith('.jar')]
    full = FULL[version]
    run = f'{S}/srv/{version}'
    os.makedirs(run, exist_ok=True)
    shutil.rmtree(f'{run}/world', ignore_errors=True)
    shutil.rmtree(f'{run}/b900-out', ignore_errors=True)
    for pk in packs:
        shutil.copytree(pk, f'{run}/world/datapacks/{os.path.basename(pk)}')
    open(f'{run}/eula.txt', 'w').write('eula=true\n')
    p = {'level-name': 'world', 'online-mode': 'false', 'server-port': str(random.randint(30000, 40000)), 'max-tick-time': '-1',
         'spawn-protection': '0', 'view-distance': '3', 'simulation-distance': '3', 'sync-chunk-writes': 'false', 'level-seed': '900',
         'level-type': 'minecraft:flat',
         'generator-settings': '{"layers":[{"block":"minecraft:bedrock","height":1},{"block":"minecraft:dirt","height":2},{"block":"minecraft:grass_block","height":1}],"biome":"minecraft:plains"}',
         'spawn-monsters': 'false', 'spawn-animals': 'false', 'generate-structures': 'false', 'difficulty': 'peaceful',
         'initial-enabled-packs': os.environ.get('B900_PACKS', 'vanilla')}
    open(f'{run}/server.properties', 'w').write(''.join(f'{k}={v}\n' for k, v in p.items()))
    shutil.rmtree(f'{run}/mods', ignore_errors=True)
    os.makedirs(f'{run}/mods')
    shutil.copy(f'{CACHE}/{FAPI[version]}', f'{run}/mods/')
    shutil.copy(f'{S}/build/{full}/b900spike.jar', f'{run}/mods/')
    for m in extra_mods:
        shutil.copy(m, f'{run}/mods/')
    if not os.path.exists(f'{run}/server.jar'):
        shutil.copy(f'{CACHE}/minecraft-server-{full}.jar', f'{run}/server.jar')
    launcher = f'{CACHE}/fabric-server-mc.{full}-loader.0.20.1-launcher.1.1.2.jar'
    proc = subprocess.Popen([JAVA, '-Xmx3G', '-jar', launcher, 'nogui'], cwd=run, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, bufsize=1)
    q = queue.Queue()
    log = open(f'{out}.log', 'w')

    def reader():
        for line in proc.stdout:
            log.write(line)
            log.flush()
            q.put(line.rstrip('\n'))
        q.put(None)

    threading.Thread(target=reader, daemon=True).start()

    def wait(pred, timeout):
        end = time.time() + timeout
        while time.time() < end:
            try:
                line = q.get(timeout=1)
            except queue.Empty:
                continue
            if line is None:
                raise RuntimeError('server exited')
            if pred(line):
                return line
        raise TimeoutError('timeout')

    def send(c):
        proc.stdin.write(c + '\n')
        proc.stdin.flush()

    wait(lambda l: 'Done (' in l, 600)
    loads = []
    for ox, oz in ((8, 8), (-1013, 523)):
        for x0 in range(ox - 224, ox + 224, 128):
            for z0 in range(oz - 224, oz + 224, 128):
                loads.append(f'forceload add {x0} {z0} {min(x0 + 127, ox + 224)} {min(z0 + 127, oz + 224)}')
    for c in loads + ['gamerule random_tick_speed 0',
              'gamerule advance_time false', 'gamerule advance_weather false', 'weather clear', 'time set 1000',
              'gamerule send_command_feedback false', 'gamerule command_block_output false', 'b900 join Pat', 'gamemode creative Pat',
              'datapack list']:
        send(c)
    time.sleep(3)
    sweep = os.path.basename(cases).startswith('sweep:')
    if sweep:
        send(f"b900 sweep {os.path.abspath(os.path.basename(cases)[6:])}")
    else:
        send(f'b900 load {cases}')
    send('tick sprint 10000000')
    t0 = time.time()
    wait(lambda l: ('B900 SWEEPDONE' if sweep else 'B900 ALLDONE') in l, 6 * 3600)
    send('tick sprint stop')
    print(f'{version}: all done in {time.time() - t0:.0f} s')
    send('stop')
    try:
        proc.wait(timeout=120)
    except Exception:
        proc.kill()
    if not sweep:
        shutil.rmtree(out, ignore_errors=True)
        shutil.copytree(f'{run}/b900-out', out)


if __name__ == '__main__':
    main()
