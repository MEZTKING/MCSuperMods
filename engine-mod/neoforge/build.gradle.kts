import java.io.OutputStream
import java.io.StringReader
import java.time.Duration
import java.time.Instant
import java.util.Properties
import java.util.concurrent.atomic.AtomicBoolean

// The NeoForge build of the runtime (ADR 0159 D2, D3; B1408): one source, two loaders. It compiles engine-mod's shared
// code (../src/main, the version overlay ../src/mc/<mc>/java) with the NeoForge seams (../src/loader/neoforge/java and
// ../src/loader/neoforge/mc/<mc>/java, one class per seam with the Fabric seam's name) into
// msm_runtime-<mod_version>+mc<mc>-neoforge.jar: the same mod id, mod_version, `msm/` format and Script API as the
// Fabric jar. ModDevGradle (the version settings.gradle.kts reads) sets up NeoForge's game; its NeoForm cache stays in
// Gradle's own cache. GameTests on NeoForge are B1410's; this build compiles and jars the runtime and starts a server.
plugins {
    java
    id("net.neoforged.moddev")
}

fun loadProperties(path: String): Properties {
    val file = layout.projectDirectory.file(path)
    require(file.asFile.isFile) { "No engine-mod/neoforge/$path" }
    return Properties().also { it.load(StringReader(providers.fileContents(file).asText.get())) }
}
val engine: Properties = loadProperties("../gradle.properties")
fun engineProperty(name: String): String = engine.getProperty(name)?.trim() ?: error("../gradle.properties has no $name")

val mc: String = providers.gradleProperty("mc").orNull ?: engineProperty("default_mc")
val versionFacts: Properties = loadProperties("../versions/$mc.properties")

/** A fact of the selected version; blank values are allowed where the version has none. */
fun fact(name: String): String = versionFacts.getProperty(name)?.trim() ?: error("versions/$mc.properties has no $name")

val neoforgeVersion: String = fact("neoforge_version").ifBlank { error("NeoForge has no build for Minecraft $mc in versions/$mc.properties") }

// GeckoLib's NeoForge build for this version, or none (blank: the bridge compiles against the fallback, GeckoLib never
// runs and neoforge.mods.toml names no GeckoLib; B1417).
val geckolibId: String = fact("neoforge_geckolib_modrinth_version_id")
val geckolib: String = "maven.modrinth:geckolib:" + geckolibId.ifBlank {
    providers.gradleProperty("neoforge_geckolib_compile_fallback_version_id").orNull
        ?: error("versions/$mc.properties has no neoforge_geckolib_modrinth_version_id and gradle.properties no fallback")
}

// The Java level of the jar (`--release`), compiled by the JDK 25 toolchain, as the Fabric build: 25 on 26.x.
val javaRelease: Int = fact("java_release").toInt()

// The Fabric jar's version (ADR 0038 D3) with the loader in the jar's name only: msm_runtime-<mod_version>+mc<mc>-neoforge.jar.
version = engineProperty("mod_version") + "+mc$mc"
group = engineProperty("maven_group")
base {
    archivesName = engineProperty("archives_base_name")
}
tasks.jar {
    archiveClassifier = "neoforge"
}

// The shared source and the loader's seams (ADR 0159 D2): the shared code names no loader (tools/check-deps), so the
// same files compile here against NeoForge's game as they do against Fabric's in the parent build.
val sharedRoot = layout.projectDirectory.dir("..")
fun optionalDir(path: String): List<Directory> = sharedRoot.dir(path).let { if (it.asFile.isDirectory) listOf(it) else emptyList() }
sourceSets.named("main") {
    java.setSrcDirs(
        listOf(sharedRoot.dir("src/main/java"), sharedRoot.dir("src/mc/$mc/java"), sharedRoot.dir("src/loader/neoforge/java")) +
            optionalDir("src/loader/neoforge/mc/$mc/java"),
    )
    resources.setSrcDirs(
        listOf(sharedRoot.dir("src/main/resources"), sharedRoot.dir("src/loader/neoforge/resources")) +
            optionalDir("src/mc/$mc/resources"),
    )
}

repositories {
    mavenCentral()
    // GeckoLib from the Modrinth Maven, as the Fabric build (ADR 0029 D6).
    exclusiveContent {
        forRepository {
            maven {
                name = "Modrinth"
                url = uri("https://api.modrinth.com/maven")
            }
        }
        filter { includeGroup("maven.modrinth") }
    }
}

neoForge {
    version = neoforgeVersion
    runs {
        // A dedicated server with the runtime alone (`./gradlew -p neoforge runServer -Pmc=<mc>`), in build/run/server.
        register("server") {
            server()
            programArgument("--nogui")
            gameDirectory = layout.buildDirectory.dir("run/server").get().asFile
        }
    }
    mods {
        register("msm_runtime") {
            sourceSet(sourceSets.main.get())
        }
    }
}

dependencies {
    // Rhino (ADR 0031 D1): the plain jar, nested in the runtime jar by ModDevGradle's jar-in-jar; on 26.4 there is no
    // extra run class path, so `implementation` beside `jarJar` is the whole setup (B1400, S7).
    val rhino = "org.mozilla:rhino:${engineProperty("rhino_version")}"
    implementation(rhino)
    jarJar(rhino)

    // GeckoLib (ADR 0029 D6): compiled against its NeoForge build, never bundled, an optional dependency in
    // neoforge.mods.toml (its range from geckolib_version, the same release as the Fabric build's); check-deps check 6
    // holds the id equal to the target's NeoForge facts. A version without GeckoLib (blank id: 1.21.11, ADR 0158 A7)
    // compiles the bridge against neoforge_geckolib_compile_fallback_version_id (gradle.properties here) and never runs
    // or names GeckoLib, as the Fabric build does with its fallback (B1417).
    compileOnly(geckolib)
}

tasks.processResources {
    val version = project.version.toString()
    val release = javaRelease
    val minecraftDependency = fact("neoforge_minecraft_dependency")
    val neoforgeDependency = "[$neoforgeVersion,)"
    val geckolibVersion = fact("geckolib_version")
    inputs.property("version", version)
    inputs.property("javaRelease", release)
    inputs.property("minecraftDependency", minecraftDependency)
    inputs.property("neoforgeDependency", neoforgeDependency)
    inputs.property("geckolibVersion", geckolibVersion)
    filesMatching("META-INF/neoforge.mods.toml") {
        expand(
            "version" to version,
            "minecraft_dependency" to minecraftDependency,
            "neoforge_dependency" to neoforgeDependency,
            "geckolib_version" to geckolibVersion,
        )
    }
    // The Mixin configs' `compatibilityLevel`, as the Fabric build expands it (ADR 0158 D8).
    filesMatching(listOf("msm_runtime.mixins.json", "msm_runtime.client.mixins.json")) {
        expand("java_release" to release)
    }
    // A version without GeckoLib (1.21.11) names none: its optional dependency block is taken out after expansion, so
    // the 26.x output is unchanged (B1417).
    if (geckolibVersion.isBlank()) {
        val modsToml = destinationDir.resolve("META-INF/neoforge.mods.toml")
        doLast {
            val text = modsToml.readText()
            val block = Regex("""\n\[\[dependencies\.msm_runtime]]\nmodId = "geckolib"\n(?:[^\n\[][^\n]*\n)*""")
            require(block.containsMatchIn(text)) { "neoforge.mods.toml has no GeckoLib dependency block to take out" }
            modsToml.writeText(text.replace(block, ""))
        }
    }
}

tasks.withType<JavaCompile>().configureEach {
    options.release = javaRelease
    options.encoding = "UTF-8"
}

// ModDevGradle sets the Java toolchain to the game's Java (21 on 1.21.11), which then runs the game and NeoForm's
// steps; the code is compiled by the JDK running Gradle (25) at `--release <java_release>`, as the Fabric build does
// (ADR 0158 D8), so a Java 25 jar on the compile class path (GeckoLib's fallback) reads as it does there (B1417). On
// 26.x both are Java 25 and nothing changes.
if (javaRelease != JavaVersion.current().majorVersion.toInt()) {
    val gradleJava = javaToolchains.compilerFor { languageVersion = JavaLanguageVersion.of(JavaVersion.current().majorVersion) }
    tasks.withType<JavaCompile>().configureEach { javaCompiler = gradleJava }
}

java {
    sourceCompatibility = JavaVersion.toVersion(javaRelease)
    targetCompatibility = JavaVersion.toVersion(javaRelease)
}

// ---------------------------------------------------------------------------------------------------------------------
// The GameTests on NeoForge (ADR 0159 D4; B1400 S5, S6; B1410). The shared GameTests (../src/gametest, the version's
// ../src/mc/<mc>/gametest) carry MSM's own @GameTest; ../src/loader/neoforge/gametest holds NeoForge's registrar (the
// GameTest mod's @Mod class), its test seams and the client start's check, and ../src/loader/neoforge/gametest-resources
// the GameTest mod's neoforge.mods.toml. `build` runs every required GameTest on NeoForge's GameTest server
// (runGameTestServer); `runClientStart` starts a NeoForge client to the title screen in place of client GameTests, which
// NeoForge has none of (D-i). Everything made here (LeftOut, the class list, the .nbt structures, the runs) stays under
// build/.

val gametest: SourceSet = sourceSets.create("gametest")
// The SNBT-to-.nbt converter, run at build time on the game's own classes (never in a jar).
val structures: SourceSet = sourceSets.create("structures")
neoForge.addModdingDependenciesTo(gametest)
neoForge.addModdingDependenciesTo(structures)

// GameTests left out (ADR 0158 D8 as built; ADR 0159 D4): the version's list (../src/mc/<mc>/gametest-left-out.properties,
// as on Fabric) and NeoForge's own (../src/loader/neoforge/gametest-left-out.properties, every version, and
// ../src/loader/neoforge/mc/<mc>/gametest-left-out.properties, this version only) are true here;
// the other versions' keys are false. The same format, checks and generated LeftOut as engine-mod/build.gradle.kts, whose
// generator reads NeoForge's list too (false there).
fun loadLeftOut(file: File): Properties = Properties().also { it.load(StringReader(file.readText())) }
val neoforgeLeftOut: File = sharedRoot.file("src/loader/neoforge/gametest-left-out.properties").asFile
val versionLeftOut: File = sharedRoot.file("src/mc/$mc/gametest-left-out.properties").asFile
val neoforgeVersionLeftOut: File = sharedRoot.file("src/loader/neoforge/mc/$mc/gametest-left-out.properties").asFile
val leftOutLists: List<File> = (sharedRoot.dir("src/mc").asFile.listFiles().orEmpty().map { it.resolve("gametest-left-out.properties") } +
    sharedRoot.dir("src/loader/neoforge/mc").asFile.listFiles().orEmpty().map { it.resolve("gametest-left-out.properties") } + neoforgeLeftOut)
    .filter { it.isFile }.sortedBy { it.path }
val activeLeftOut: List<File> = listOf(versionLeftOut, neoforgeLeftOut, neoforgeVersionLeftOut).filter { it.isFile }
val leftOutClasses: Set<String> = activeLeftOut.flatMap { file ->
    loadLeftOut(file).stringPropertyNames().filter { it.startsWith("class.") }.map { it.removePrefix("class.") }
}.toSortedSet()
val leftOutDir = layout.buildDirectory.dir("generated/sources/leftOut/java")
val generateLeftOut = tasks.register("generateLeftOut") {
    val lists = leftOutLists
    val active = activeLeftOut
    val classes = leftOutClasses
    val sources = fileTree(sharedRoot.dir("src/gametest/java")) { include("**/*.java") }
    val overlaySources = fileTree(sharedRoot.dir("src/mc/$mc/gametest")) { include("**/*.java") }
    val selected = mc
    val outDir = leftOutDir
    inputs.files(lists).withPropertyName("leftOutLists")
    inputs.files(sources).withPropertyName("gametestSources")
    inputs.files(overlaySources).withPropertyName("overlaySources")
    inputs.property("mc", selected)
    outputs.dir(outDir)
    doLast {
        fun load(file: File): Properties = Properties().also { it.load(StringReader(file.readText())) }
        val reasons = sortedMapOf<String, String>()
        val listed = sortedMapOf<String, String>()
        for (file in lists) {
            val list = load(file)
            for (name in list.stringPropertyNames()) {
                val value = list.getProperty(name).trim()
                if (name.startsWith("reason.")) {
                    reasons.putIfAbsent(name.removePrefix("reason."), value)
                } else {
                    require(value.isNotEmpty()) { "$file: $name names no reason key" }
                    if (name.startsWith("class.")) continue
                    val earlier = listed.putIfAbsent(name, value)
                    require(earlier == null || earlier == value) { "$file: $name is left out for $value and elsewhere for $earlier" }
                }
            }
        }
        for (list in lists.map { load(it) }) {
            for (name in list.stringPropertyNames().filterNot { it.startsWith("reason.") }) {
                val key = list.getProperty(name).trim()
                require(key in reasons) { "a left-out list names $name under $key, which has no reason.$key" }
            }
        }
        val annotated = sortedMapOf<String, String>()
        val testsByClass = mutableMapOf<String, Int>()
        val superclasses = mutableMapOf<String, String>()
        val pattern = Regex("""@GameTest\(([^)]*)\)\s*(?:(?:@\w+(?:\([^)]*\))?|//[^\n]*)\s*)*(?:(?:public|protected|private|static|final)\s+)*void\s+(\w+)""")
        val keyPattern = Regex("""manualOnly\s*=\s*LeftOut\.(\w+)""")
        overlaySources.forEach { file -> testsByClass[file.nameWithoutExtension] = Regex("""@GameTest\b""").findAll(file.readText()).count() }
        sources.forEach { file ->
            val text = file.readText()
            testsByClass[file.nameWithoutExtension] = Regex("""@GameTest\b""").findAll(text).count()
            Regex("""class\s+${file.nameWithoutExtension}\s+extends\s+(\w+)""").find(text)?.let { superclasses[file.nameWithoutExtension] = it.groupValues[1] }
            for (match in pattern.findAll(text)) {
                val found = keyPattern.find(match.groupValues[1]) ?: continue
                annotated["${file.nameWithoutExtension}.${match.groupValues[2]}"] = found.groupValues[1]
            }
        }
        require(annotated == listed) {
            "The left-out lists and the tests' `manualOnly = LeftOut.<KEY>` differ: only listed ${listed - annotated.keys}, " +
                "only annotated ${annotated - listed.keys}"
        }
        for (name in classes) require(name in testsByClass) { "a left-out list names class.$name, which is not a GameTest source" }
        val keys = active.flatMap { load(it).stringPropertyNames() }.filter { it.startsWith("reason.") }.map { it.removePrefix("reason.") }.toSet()
        val constants = reasons.entries.joinToString("\n\n") { (name, why) ->
            "    /** ${why.replace("*/", "* /")} */\n    static final boolean $name = ${name in keys};"
        }
        val out = outDir.get().file("dev/mcsupermods/runtime/gametest/LeftOut.java").asFile
        out.parentFile.mkdirs()
        out.writeText(
            "package dev.mcsupermods.runtime.gametest;\n\n" +
                "/** Generated by engine-mod/neoforge/build.gradle.kts from the left-out lists for NeoForge on Minecraft $selected. */\n" +
                "final class LeftOut {\n    private LeftOut() {}\n\n$constants\n}\n",
        )
        val methods = active.flatMap { load(it).stringPropertyNames() }.count { !it.startsWith("reason.") && !it.startsWith("class.") }
        val count = methods + classes.sumOf { testsByClass.getValue(it) + (superclasses[it]?.let { up -> testsByClass[up] } ?: 0) }
        logger.lifecycle("GameTests left out on NeoForge for Minecraft $selected: $count" + if (count == 0) "" else " (${keys.sorted().joinToString()})")
    }
}

// The test classes in Fabric's order (the `msm-gametest` entrypoint of ../src/loader/fabric/gametest-resources/
// fabric.mod.json, the one list of them), less the left-out classes, one a line for NeoForge's registrar.
val gameTestClassesDir = layout.buildDirectory.dir("generated/gametest-classes")
val generateGameTestClasses = tasks.register("generateGameTestClasses") {
    val fabricMod = sharedRoot.file("src/loader/fabric/gametest-resources/fabric.mod.json")
    val classes = leftOutClasses
    val outDir = gameTestClassesDir
    inputs.file(fabricMod).withPropertyName("fabricMod")
    inputs.property("leftOutClasses", classes.toList())
    outputs.dir(outDir)
    doLast {
        @Suppress("UNCHECKED_CAST")
        val json = groovy.json.JsonSlurper().parse(fabricMod.asFile) as Map<String, Any?>
        @Suppress("UNCHECKED_CAST")
        val listed = ((json["entrypoints"] as Map<String, Any?>)["msm-gametest"] as List<String>)
        val names = listed.filter { it.substringAfterLast('.') !in classes }
        val out = outDir.get().file("msm-gametest-classes.txt").asFile
        out.parentFile.mkdirs()
        out.writeText(names.joinToString("\n", postfix = "\n"))
    }
}

// The seven SNBT structures as .nbt (B1400 S5): NeoForge reads neither Fabric API's data/<ns>/gametest/structure/ nor
// SNBT, so data/<ns>/gametest/structure/<name>.snbt becomes data/<ns>/structure/<name>.nbt, written by the game's own
// NbtUtils and NbtIo (SnbtToNbt), never committed; with them msm_runtime_gametest:empty, eight blocks of air each way
// as Fabric API's empty test structure, for a test that names no structure (the game's minecraft:empty is one block).
val gameTestStructuresDir = layout.buildDirectory.dir("generated/gametest-structures")
val convertGameTestStructures = tasks.register<JavaExec>("convertGameTestStructures") {
    val resources = sharedRoot.dir("src/gametest/resources")
    val outDir = gameTestStructuresDir
    inputs.files(fileTree(resources) { include("data/*/gametest/structure/**/*.snbt") }).withPropertyName("snbt")
    outputs.dir(outDir)
    classpath = structures.runtimeClasspath
    mainClass = "dev.mcsupermods.runtime.structures.SnbtToNbt"
    args(resources.asFile.absolutePath, outDir.get().asFile.absolutePath, "msm_runtime_gametest")
    doFirst { outDir.get().asFile.deleteRecursively() }
}

sourceSets.named("gametest") {
    java.setSrcDirs(
        listOf(sharedRoot.dir("src/gametest/java"), sharedRoot.dir("src/mc/$mc/gametest"), sharedRoot.dir("src/loader/neoforge/gametest")) +
            optionalDir("src/loader/neoforge/mc/$mc/gametest"),
    )
    java.srcDir(files(leftOutDir).builtBy(generateLeftOut))
    java.exclude(leftOutClasses.map { "dev/mcsupermods/runtime/gametest/$it.java" })
    resources.setSrcDirs(
        listOf(sharedRoot.dir("src/gametest/resources"), sharedRoot.dir("src/loader/neoforge/gametest-resources")) +
            optionalDir("src/mc/$mc/gametest-resources"),
    )
    resources.exclude("data/*/gametest/structure/**")
    resources.srcDir(files(gameTestClassesDir).builtBy(generateGameTestClasses))
    resources.srcDir(files(gameTestStructuresDir).builtBy(convertGameTestStructures))
}
configurations.named("gametestImplementation") { extendsFrom(configurations.implementation.get()) }

// Try it parity (ADR 0085 D10): the fixture's lowered content for this version (../../fixtures/sim-parity/mod/mc-<mc>,
// a Fabric mod folder) loaded as a mod of its own, its fabric.mod.json swapped for a `lowcodefml` neoforge.mods.toml made
// here, as Fabric's build adds the folder by `fabric.addMods`; not where the version's list leaves the test class out.
val simParity = sharedRoot.dir("../fixtures/sim-parity")
val simParityMod = simParity.dir("mod/mc-$mc")
val simParityLoaded: Boolean = simParityMod.asFile.isDirectory && "MsmSimParityGameTest" !in leftOutClasses
val simParityToml = layout.buildDirectory.dir("generated/sim-parity-toml")
val simParitySet: SourceSet = sourceSets.create("simParity")
val generateSimParityToml = tasks.register("generateSimParityToml") {
    val outDir = simParityToml
    outputs.dir(outDir)
    doLast {
        val out = outDir.get().file("META-INF/neoforge.mods.toml").asFile
        out.parentFile.mkdirs()
        out.writeText(
            "# Made by engine-mod/neoforge/build.gradle.kts: the Try it parity fixture as a NeoForge mod (no code).\n" +
                "modLoader = \"lowcodefml\"\nloaderVersion = \"[1,)\"\nlicense = \"MIT\"\n\n[[mods]]\nmodId = \"sim_parity\"\n" +
                "version = \"1.0.0\"\ndisplayName = \"MSM Sim Parity\"\n",
        )
    }
}
sourceSets.named("simParity") {
    java.setSrcDirs(emptyList<Any>())
    resources.setSrcDirs(if (simParityLoaded) listOf(simParityMod) else emptyList<Any>())
    resources.exclude("fabric.mod.json")
    resources.srcDir(files(simParityToml).builtBy(generateSimParityToml))
}

dependencies {
    "gametestImplementation"(sourceSets.main.get().output)
    // GeckoLib's NeoForge build on the GameTest runs, as Fabric's build puts its Fabric build on runGameTest; on a
    // version without GeckoLib only compiled against (the fallback), never run.
    "gametestCompileOnly"(geckolib)
    if (geckolibId.isNotBlank()) "gametestRuntimeOnly"(geckolib)
}

val gameTestReport = layout.buildDirectory.file("gametest/report.xml")
neoForge {
    mods {
        register("msm_runtime_gametest") {
            sourceSet(gametest)
        }
        if (simParityLoaded) {
            register("sim_parity") {
                sourceSet(simParitySet)
            }
        }
    }
    runs {
        // Every required GameTest on NeoForge's GameTest server, in build/run/gametest-<mc> (a folder a version, so one
        // version's world, config and caches never reach another's run; ADR 0159 F9, B1493), with a JUnit-like report.
        register("gameTestServer") {
            type = "gameTestServer"
            sourceSet = gametest
            gameDirectory = layout.buildDirectory.dir("run/gametest-$mc").get().asFile
            loadedMods.set(listOfNotNull(mods.getByName("msm_runtime"), mods.getByName("msm_runtime_gametest"), mods.findByName("sim_parity")))
            programArguments.addAll("--report", gameTestReport.get().asFile.absolutePath)
            systemProperty("msm.sim.parity.scenarios", simParity.file("scenarios.json").asFile.absolutePath)
        }
        // The NeoForge client start (D-i): a client with the runtime and the GameTest mod, quitting at the title screen.
        register("clientStart") {
            client()
            sourceSet = gametest
            gameDirectory = layout.buildDirectory.dir("run/clientStart").get().asFile
            loadedMods.set(listOf(mods.getByName("msm_runtime"), mods.getByName("msm_runtime_gametest")))
            systemProperty("msm.clientStart.quit", "true")
        }
    }
}

/**
 * A NeoForge game run that cannot hang (B1400 S6): a NeoForge game whose mods fail logs "Failed to start FML" and never
 * exits, nor does a client whose loading crashed ("#@!@# Game crashed!", B1410), so the run's output is watched for both
 * lines and the game stopped when one comes; [Task.timeout] stops a game that hangs otherwise. [required] is a line the run must log (the client start's check).
 */
fun watchGame(taskName: String, minutes: Long, required: String?) {
    tasks.named<JavaExec>(taskName) {
        timeout = Duration.ofMinutes(minutes)
        notCompatibleWithConfigurationCache("the game's output is watched by a stream made when the task runs")
        val name = taskName
        doFirst {
            val started = Instant.now()
            val failed = AtomicBoolean(false)
            val seen = AtomicBoolean(false)
            val line = StringBuilder()
            fun stopGame() {
                ProcessHandle.current().descendants()
                    .filter { process -> process.info().startInstant().map { !it.isBefore(started) }.orElse(false) }
                    .forEach { it.destroyForcibly() }
            }
            val out = System.out
            val watched = object : OutputStream() {
                override fun write(b: Int) {
                    out.write(b)
                    if (b == '\n'.code) {
                        val text = line.toString()
                        line.setLength(0)
                        if (required != null && text.contains(required)) seen.set(true)
                        val stop = listOf("Failed to start FML", "#@!@# Game crashed!").firstOrNull { text.contains(it) }
                        if (stop != null && failed.compareAndSet(false, true)) {
                            out.println("$name: the game logged \"$stop\"; stopping it, as it would never exit")
                            Thread { stopGame() }.start()
                        }
                    } else {
                        line.append(b.toChar())
                    }
                }

                override fun flush() = out.flush()
            }
            standardOutput = watched
            errorOutput = watched
            extensions.extraProperties["msmFailed"] = failed
            extensions.extraProperties["msmSeen"] = seen
        }
        doLast {
            val failed = extensions.extraProperties["msmFailed"] as AtomicBoolean
            val seen = extensions.extraProperties["msmSeen"] as AtomicBoolean
            if (failed.get()) throw GradleException("$name: the game failed to start (\"Failed to start FML\" or a crash report); see the log above")
            if (required != null && !seen.get()) throw GradleException("$name: the game never logged \"$required\"")
        }
    }
}
watchGame("runGameTestServer", 30, null)
watchGame("runClientStart", 10, "[msm_runtime_gametest] NeoForge client start: the title screen")

// A fresh game folder's first start shows the accessibility onboarding screen, not the title screen, and the menus' blur
// is slow under Mesa's software rendering: the client start's options turn both off before the game starts.
tasks.named<JavaExec>("runClientStart") {
    val gameDir = layout.buildDirectory.dir("run/clientStart")
    doFirst {
        val options = gameDir.get().file("options.txt").asFile
        options.parentFile.mkdirs()
        val kept = if (options.isFile) options.readLines().filterNot { it.startsWith("onboardAccessibility:") || it.startsWith("menuBackgroundBlurriness:") } else emptyList()
        options.writeText((kept + "onboardAccessibility:false" + "menuBackgroundBlurriness:0").joinToString("\n", postfix = "\n"))
    }
}

// The report's count, as Fabric's run says it: every required GameTest that ran, and how many failed.
tasks.named<JavaExec>("runGameTestServer") {
    val report = gameTestReport
    val world = layout.buildDirectory.dir("run/gametest-$mc/world")
    outputs.file(report)
    doFirst {
        world.get().asFile.deleteRecursively()
        report.get().asFile.delete()
        report.get().asFile.parentFile.mkdirs()
    }
    doLast {
        val file = report.get().asFile
        if (!file.isFile) throw GradleException("runGameTestServer wrote no report at $file")
        val text = file.readText()
        val cases = Regex("""<testcase\b""").findAll(text).count()
        val failures = Regex("""<failure\b""").findAll(text).count()
        logger.lifecycle("GameTests on NeoForge for Minecraft $mc: $cases run, $failures failed (report $file)")
    }
}
tasks.named("check") { dependsOn("runGameTestServer") }
