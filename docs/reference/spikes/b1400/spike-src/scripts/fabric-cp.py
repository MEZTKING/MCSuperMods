import sys, re, glob, os
pom = sys.argv[1]
base = os.path.expanduser('~/.gradle/caches/modules-2/files-2.1/net.fabricmc.fabric-api')
txt = open(pom).read()
jars = []
for a, v in re.findall(r'<artifactId>([^<]+)</artifactId>\s*<version>([^<]+)</version>', txt):
    g = glob.glob(f'{base}/{a}/{v}/*/{a}-{v}.jar')
    if g: jars.append(g[0])
    else: print('missing', a, v, file=sys.stderr)
loader = glob.glob(os.path.expanduser('~/.gradle/caches/modules-2/files-2.1/net.fabricmc/fabric-loader/0.20.1/*/fabric-loader-0.20.1.jar'))
print(':'.join(jars + loader))
