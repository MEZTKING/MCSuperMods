import java.io.OutputStream
import java.io.StringReader
import java.time.Duration
import java.time.Instant
import java.util.Properties
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

// The NeoForge build of the parity GameTests (ADR 0159 D4; B1413): the same tests as engine-mod/parity's Fabric build,
// from the same source. It compiles ../src/main/java and the version overlay ../src/mc/<mc>/java with the NeoForge seams
// (../src/loader/neoforge/java: the registrar, ParityEvents and the command message Mixin; and
// ../src/loader/neoforge/mc/<mc>/java, what differs by version, such as ParityEventsVersion) into
// msm_parity_tests-<version>+mc<mc>-neoforge.jar, and runs the tests on ModDevGradle's GameTest server against content
// jars made by @msm/exporters/neoforge-content-jar, which a run copies into its game folder's mods/:
//
//   ./gradlew -p parity/neoforge runParity -Pmc=<mc> -PparityMods=<jar>[,<jar>] -PparityTests='msm_parity_tests:sample_mod_*'
//       [-PparityReport=<file>] [-PparityForbid='<text>|<text>'] [-PparityExpect='<text>|<text>']
//
// The GameTests run on ModDevGradle's GameTest server, as engine-mod/neoforge's own do (B1410): an installed NeoForge
// server's GameTest mode never finishes a test (tools/run-neoforge-server's README, B1411, B1413). The parity mod sees
// only Minecraft and NeoForge, no msm_runtime: the runtime comes nested in the content jar under test.
plugins {
    java
    id("net.neoforged.moddev")
}

fun loadProperties(path: String): Properties {
    val file = layout.projectDirectory.file(path)
    require(file.asFile.isFile) { "No engine-mod/parity/neoforge/$path" }
    return Properties().also { it.load(StringReader(providers.fileContents(file).asText.get())) }
}
val engine: Properties = loadProperties("../../gradle.properties")
val parity: Properties = loadProperties("../gradle.properties")

val mc: String = providers.gradleProperty("mc").orNull ?: engine.getProperty("default_mc")?.trim() ?: error("../../gradle.properties has no default_mc")
val versionFacts: Properties = loadProperties("../../versions/$mc.properties")

/** A fact of the selected version; blank values are allowed where the version has none. */
fun fact(name: String): String = versionFacts.getProperty(name)?.trim() ?: error("versions/$mc.properties has no $name")

val neoforgeVersion: String = fact("neoforge_version").ifBlank { error("NeoForge has no build for Minecraft $mc in versions/$mc.properties") }
val javaRelease: Int = fact("java_release").toInt()

// The Fabric parity jar's version with the loader in the jar's name only: msm_parity_tests-<mod_version>+mc<mc>-neoforge.jar.
version = parity.getProperty("mod_version").trim() + "+mc$mc"
group = parity.getProperty("maven_group").trim()
base {
    archivesName = parity.getProperty("archives_base_name").trim()
}
tasks.jar {
    archiveClassifier = "neoforge"
}

neoForge {
    version = neoforgeVersion
}

val parityRoot = layout.projectDirectory.dir("..")
fun optionalDir(path: String): List<Directory> = parityRoot.dir(path).let { if (it.asFile.isDirectory) listOf(it) else emptyList() }

// MSM's GameTest annotation, the one registration seam (B1405), compiled into the parity mod's package as the Fabric
// parity build does (../build.gradle.kts, msmGameTestSources).
val msmGameTestDir = layout.buildDirectory.dir("generated/sources/msmGameTest/java")
val msmGameTestSources = tasks.register<Sync>("msmGameTestSources") {
    from(parityRoot.dir("../src/gametest/java/dev/mcsupermods/runtime/gametest")) {
        include("GameTest.java", "GameTests.java")
    }
    from(parityRoot.dir("../src/mc/$mc/gametest/dev/mcsupermods/runtime/gametest")) {
        include("GameTestInstances.java")
    }
    into(msmGameTestDir.map { it.dir("dev/mcsupermods/parity") })
    filter { line: String ->
        line.replace("package dev.mcsupermods.runtime.gametest;", "package dev.mcsupermods.parity;")
            .replace("[msm_runtime_gametest]", "[msm_parity_tests]")
    }
}

// Parity GameTests left out (ADR 0158 D8 as built; ADR 0159 D4): the version's list (../src/mc/<mc>/gametest-left-out.properties,
// as on Fabric) and NeoForge's own (../src/loader/neoforge/gametest-left-out.properties, every version, and
// ../src/loader/neoforge/mc/<mc>/gametest-left-out.properties, this version only) are true here; the other lists' keys are
// false. The same format, checks and generated LeftOut as ../build.gradle.kts, whose generator reads NeoForge's lists too.
fun loadLeftOut(file: File): Properties = Properties().also { it.load(StringReader(file.readText())) }
val neoforgeLeftOut: File = parityRoot.file("src/loader/neoforge/gametest-left-out.properties").asFile
val versionLeftOut: File = parityRoot.file("src/mc/$mc/gametest-left-out.properties").asFile
val neoforgeVersionLeftOut: File = parityRoot.file("src/loader/neoforge/mc/$mc/gametest-left-out.properties").asFile
val leftOutLists: List<File> = (parityRoot.dir("src/mc").asFile.listFiles().orEmpty().map { it.resolve("gametest-left-out.properties") } +
    parityRoot.dir("src/loader/neoforge/mc").asFile.listFiles().orEmpty().map { it.resolve("gametest-left-out.properties") } + neoforgeLeftOut)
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
    val sources = fileTree(parityRoot.dir("src/main/java")) { include("**/*.java") } + fileTree(parityRoot.dir("src/loader/fabric/java")) { include("**/*.java") }
    val selected = mc
    val outDir = leftOutDir
    inputs.files(lists).withPropertyName("leftOutLists")
    inputs.files(sources).withPropertyName("paritySources")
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
        val pattern = Regex("""@GameTest\(([^)]*)\)\s*(?:(?:@\w+(?:\([^)]*\))?|//[^\n]*)\s*)*(?:(?:public|protected|private|static|final)\s+)*void\s+(\w+)""")
        val keyPattern = Regex("""manualOnly\s*=\s*LeftOut\.(\w+)""")
        sources.forEach { file ->
            val text = file.readText()
            testsByClass[file.nameWithoutExtension] = Regex("""@GameTest\b""").findAll(text).count()
            for (match in pattern.findAll(text)) {
                val found = keyPattern.find(match.groupValues[1]) ?: continue
                annotated["${file.nameWithoutExtension}.${match.groupValues[2]}"] = found.groupValues[1]
            }
        }
        require(annotated == listed) {
            "The left-out lists and the parity tests' `manualOnly = LeftOut.<KEY>` differ: only listed ${listed - annotated.keys}, " +
                "only annotated ${annotated - listed.keys}"
        }
        for (name in classes) require(name in testsByClass) { "a left-out list names class.$name, which is not a parity source" }
        val keys = active.flatMap { load(it).stringPropertyNames() }.filter { it.startsWith("reason.") }.map { it.removePrefix("reason.") }.toSet()
        val constants = reasons.entries.joinToString("\n\n") { (name, why) ->
            "    /** ${why.replace("*/", "* /")} */\n    static final boolean $name = ${name in keys};"
        }
        val out = outDir.get().file("dev/mcsupermods/parity/LeftOut.java").asFile
        out.parentFile.mkdirs()
        out.writeText(
            "package dev.mcsupermods.parity;\n\n" +
                "/** Generated by engine-mod/parity/neoforge/build.gradle.kts from the left-out lists for NeoForge on Minecraft $selected. */\n" +
                "final class LeftOut {\n    private LeftOut() {}\n\n$constants\n}\n",
        )
        val methods = active.flatMap { load(it).stringPropertyNames() }.count { !it.startsWith("reason.") && !it.startsWith("class.") }
        val count = methods + classes.sumOf { testsByClass.getValue(it) }
        logger.lifecycle("Parity GameTests left out on NeoForge for Minecraft $selected: $count" + if (count == 0) "" else " (${keys.sorted().joinToString()})")
    }
}

// The test classes in Fabric's order (the `msm-gametest` entrypoint of ../src/loader/fabric/resources/fabric.mod.json,
// the one list of them), less the left-out classes and the Fabric-only classes in ../src/loader/fabric (the probes of
// brought-in Fabric mods and Fabric's client GameTests), one a line for NeoForge's registrar.
val gameTestClassesDir = layout.buildDirectory.dir("generated/gametest-classes")
val generateGameTestClasses = tasks.register("generateGameTestClasses") {
    val fabricMod = parityRoot.file("src/loader/fabric/resources/fabric.mod.json")
    val shared = fileTree(parityRoot.dir("src/main/java")) { include("**/*.java") } + fileTree(parityRoot.dir("src/mc/$mc/java")) { include("**/*.java") }
    val classes = leftOutClasses
    val outDir = gameTestClassesDir
    inputs.file(fabricMod).withPropertyName("fabricMod")
    inputs.files(shared).withPropertyName("sharedSources")
    inputs.property("leftOutClasses", classes.toList())
    outputs.dir(outDir)
    doLast {
        @Suppress("UNCHECKED_CAST")
        val json = groovy.json.JsonSlurper().parse(fabricMod.asFile) as Map<String, Any?>
        @Suppress("UNCHECKED_CAST")
        val listed = ((json["entrypoints"] as Map<String, Any?>)["msm-gametest"] as List<String>)
        val sharedNames = shared.files.map { it.nameWithoutExtension }.toSet()
        val names = listed.map { it.substringAfterLast('.') }.filter { it in sharedNames && it !in classes }
        val out = outDir.get().file("msm-gametest-classes.txt").asFile
        out.parentFile.mkdirs()
        out.writeText(names.joinToString("\n", postfix = "\n") { "dev.mcsupermods.parity.$it" })
        logger.lifecycle("Parity test classes on NeoForge: ${names.size} of ${listed.size} (the others Fabric-only or left out)")
    }
}

// The SNBT-to-.nbt converter of engine-mod/neoforge (B1410), run at build time on the game's own classes (never in a jar):
// the arena (data/msm_parity_tests/gametest/structure/arena.snbt) becomes data/msm_parity_tests/structure/arena.nbt, with
// msm_parity_tests:empty beside it, eight blocks of air each way as Fabric API's empty test structure.
val structures: SourceSet = sourceSets.create("structures")
neoForge.addModdingDependenciesTo(structures)
sourceSets.named("structures") {
    java.setSrcDirs(listOf(parityRoot.dir("../neoforge/src/structures/java")))
}
val structuresDir = layout.buildDirectory.dir("generated/parity-structures")
val convertParityStructures = tasks.register<JavaExec>("convertParityStructures") {
    val resources = parityRoot.dir("src/main/resources")
    val outDir = structuresDir
    inputs.files(fileTree(resources) { include("data/*/gametest/structure/**/*.snbt") }).withPropertyName("snbt")
    outputs.dir(outDir)
    classpath = structures.runtimeClasspath
    mainClass = "dev.mcsupermods.runtime.structures.SnbtToNbt"
    args(resources.asFile.absolutePath, outDir.get().asFile.absolutePath, "msm_parity_tests")
    // The converter's game bootstrap writes logs/ into its working folder: keep it under build/.
    val workDir = layout.buildDirectory.dir("tmp/convertParityStructures").get().asFile
    workingDir = workDir
    doFirst {
        outDir.get().asFile.deleteRecursively()
        workDir.mkdirs()
    }
}

sourceSets.named("main") {
    java.setSrcDirs(
        listOf(parityRoot.dir("src/main/java"), parityRoot.dir("src/mc/$mc/java"), parityRoot.dir("src/loader/neoforge/java")) +
            optionalDir("src/loader/neoforge/mc/$mc/java"),
    )
    java.srcDir(files(msmGameTestDir).builtBy(msmGameTestSources))
    java.srcDir(files(leftOutDir).builtBy(generateLeftOut))
    java.exclude(leftOutClasses.map { "dev/mcsupermods/parity/$it.java" })
    resources.setSrcDirs(
        listOf(parityRoot.dir("src/main/resources"), parityRoot.dir("src/loader/neoforge/resources")) +
            optionalDir("src/mc/$mc/resources"),
    )
    resources.exclude("data/*/gametest/structure/**")
    resources.srcDir(files(gameTestClassesDir).builtBy(generateGameTestClasses))
    resources.srcDir(files(structuresDir).builtBy(convertParityStructures))
}

neoForge {
    mods {
        register("msm_parity_tests") {
            sourceSet(sourceSets.main.get())
        }
    }
}

// The fixtures the parity jar carries, as the Fabric parity build's processResources: the worldgen expectations and the
// target id, and the Rules on Paper scenarios.
val worldgenFixture: Directory = parityRoot.dir("../../fixtures/worldgen-parity")
val rulesPaperFixture: Directory = parityRoot.dir("../../fixtures/sample-rules-paper")
tasks.processResources {
    val worldgenTarget = "mc-$mc"
    val version = project.version.toString()
    val release = javaRelease
    val minecraftDependency = fact("neoforge_minecraft_dependency")
    val neoforgeDependency = "[$neoforgeVersion,)"
    inputs.property("version", version)
    inputs.property("javaRelease", release)
    inputs.property("minecraftDependency", minecraftDependency)
    inputs.property("neoforgeDependency", neoforgeDependency)
    inputs.property("worldgenTarget", worldgenTarget)
    filesMatching("META-INF/neoforge.mods.toml") {
        expand("version" to version, "minecraft_dependency" to minecraftDependency, "neoforge_dependency" to neoforgeDependency)
    }
    filesMatching("msm_parity_tests.mixins.json") {
        expand("java_release" to release)
    }
    filesMatching("worldgen_parity/target.properties") {
        expand("target" to worldgenTarget)
    }
    from(worldgenFixture) {
        include("expectations.json")
        into("worldgen_parity")
    }
    from(rulesPaperFixture) {
        include("scenarios.json")
        into("sample_rules_paper")
    }
}

tasks.withType<JavaCompile>().configureEach {
    options.release = javaRelease
    options.encoding = "UTF-8"
}

java {
    sourceCompatibility = JavaVersion.toVersion(javaRelease)
    targetCompatibility = JavaVersion.toVersion(javaRelease)
}

// ---------------------------------------------------------------------------------------------------------------------
// The parity run: the parity mod (from this build's classes) on ModDevGradle's GameTest server, the content jars under
// test (-PparityMods, comma-separated paths) copied into the run's mods/ folder, the tests that match -PparityTests run
// (`*` and `?` wildcards, as tools/run-fabric-server's --gametest-filter), a JUnit-like report at -PparityReport (default
// build/parity/report.xml). The run fails when a required test fails (the GameTest server's exit status), when it logs
// "Failed to start FML" or a crash report, when it logs a -PparityForbid text (`|`-separated), when it never logs a
// -PparityExpect text (`|`-separated, each needed), or when its report holds no test (a filter that matched nothing).
// Each run starts from a new test world in build/run/parity-<mc>, a folder a version (ADR 0159 F9; B1493).
val parityMods: List<String> = providers.gradleProperty("parityMods").orNull?.split(',')?.map { it.trim() }?.filter { it.isNotEmpty() }.orEmpty()
val parityTests: String? = providers.gradleProperty("parityTests").orNull?.trim()?.ifBlank { null }
val parityReport: File = providers.gradleProperty("parityReport").orNull?.let { file(it) }
    ?: layout.buildDirectory.file("parity/report.xml").get().asFile
val parityForbid: List<String> = providers.gradleProperty("parityForbid").orNull?.split('|')?.map { it.trim() }?.filter { it.isNotEmpty() }.orEmpty()
val parityExpect: List<String> = providers.gradleProperty("parityExpect").orNull?.split('|')?.map { it.trim() }?.filter { it.isNotEmpty() }.orEmpty()
val parityGameDir: File = layout.buildDirectory.dir("run/parity-$mc").get().asFile

neoForge {
    runs {
        register("parity") {
            type = "gameTestServer"
            sourceSet = sourceSets.main.get()
            gameDirectory = parityGameDir
            loadedMods.set(listOf(mods.getByName("msm_parity_tests")))
            programArguments.addAll("--report", parityReport.absolutePath)
            if (parityTests != null) programArguments.addAll("--tests", parityTests)
        }
    }
}

tasks.named<JavaExec>("runParity") {
    timeout = Duration.ofMinutes(30)
    notCompatibleWithConfigurationCache("the game's output is watched by a stream made when the task runs")
    val jars = parityMods.map { file(it) }
    val tests = parityTests
    val report = parityReport
    val gameDir = parityGameDir
    val forbidden = listOf("Failed to start FML", "#@!@# Game crashed!") + parityForbid
    val expected = parityExpect
    val seen = ConcurrentHashMap.newKeySet<String>()
    val selected = mc
    val failed = AtomicBoolean(false)
    // The exit status is read in doLast, after the report's count is logged (the GameTest server exits with the number
    // of required tests that failed).
    isIgnoreExitValue = true
    doFirst {
        failed.set(false)
        seen.clear()
        require(jars.isNotEmpty()) { "runParity needs -PparityMods=<content jar>[,<jar>]" }
        require(tests != null) { "runParity needs -PparityTests=<selector>, such as msm_parity_tests:sample_mod_*" }
        for (jar in jars) require(jar.isFile) { "runParity: no jar at $jar" }
        val mods = gameDir.resolve("mods")
        mods.deleteRecursively()
        mods.mkdirs()
        for (jar in jars) jar.copyTo(mods.resolve(jar.name))
        gameDir.resolve("gametestserver").deleteRecursively()
        report.delete()
        report.parentFile.mkdirs()
        logger.lifecycle("runParity on NeoForge for Minecraft $selected: $tests against ${jars.joinToString { it.name }}")

        val started = Instant.now()
        val line = StringBuilder()
        val out = System.out
        fun stopGame() {
            ProcessHandle.current().descendants()
                .filter { process -> process.info().startInstant().map { !it.isBefore(started) }.orElse(false) }
                .forEach { it.destroyForcibly() }
        }
        val watched = object : OutputStream() {
            override fun write(b: Int) {
                out.write(b)
                if (b == '\n'.code) {
                    val text = line.toString()
                    line.setLength(0)
                    expected.filter { text.contains(it) }.forEach { seen.add(it) }
                    val stop = forbidden.firstOrNull { text.contains(it) }
                    if (stop != null && failed.compareAndSet(false, true)) {
                        out.println("runParity: the game logged \"$stop\"; stopping it")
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
    }
    doLast {
        if (failed.get()) throw GradleException("runParity: the game logged a forbidden line (\"Failed to start FML\", a crash report or -PparityForbid); see the log above")
        val missing = expected.filterNot { it in seen }
        if (missing.isNotEmpty()) throw GradleException("runParity: the game never logged ${missing.joinToString { "\"$it\"" }}")
        if (!report.isFile) throw GradleException("runParity wrote no report at $report")
        val text = report.readText()
        val cases = Regex("""<testcase\b""").findAll(text).count()
        val failures = Regex("""<failure\b""").findAll(text).count()
        logger.lifecycle("Parity GameTests on NeoForge for Minecraft $selected ($tests): $cases run, $failures failed (report $report)")
        if (cases == 0) throw GradleException("runParity: no test matched $tests")
        val exit = executionResult.get().exitValue
        if (exit != 0) throw GradleException("runParity: $exit required test(s) failed; see the report $report")
    }
}
