import java.io.StringReader
import java.util.Properties
import net.fabricmc.loom.api.LoomGradleExtensionAPI

// Loom is applied by settings.gradle.kts, which reads the plugin id (`loom_plugin`) and version (`loom_version`)
// of the selected version, as engine-mod's settings do (ADR 0158 D8, A7).

// `-Pmc=<version>` (default: ../gradle.properties default_mc) reads the Minecraft and Fabric facts and the
// fabric.mod.json "minecraft" range from ../versions/<version>.properties (ADR 0038 D5).
fun loadProperties(path: String): Properties {
    val file = layout.projectDirectory.file(path)
    require(file.asFile.isFile) { "No engine-mod/parity/$path" }
    return Properties().also { it.load(StringReader(providers.fileContents(file).asText.get())) }
}
val mc: String = providers.gradleProperty("mc").orNull
    ?: loadProperties("../gradle.properties").getProperty("default_mc")?.trim()
    ?: error("../gradle.properties has no default_mc")
val versionFacts: Properties = loadProperties("../versions/$mc.properties")

fun fact(name: String): String = versionFacts.getProperty(name)?.trim() ?: error("versions/$mc.properties has no $name")

// The remapping Loom (an obfuscated Minecraft jar, such as 1.21.11's) maps the game with Mojang's own mappings and
// takes Fabric Loader and Fabric API through its `mod*` configurations, as engine-mod's build does.
val remapping: Boolean = when (val plugin = fact("loom_plugin")) {
    "net.fabricmc.fabric-loom" -> false
    "net.fabricmc.fabric-loom-remap" -> true
    else -> error("versions/$mc.properties: loom_plugin $plugin is neither net.fabricmc.fabric-loom nor net.fabricmc.fabric-loom-remap")
}

// The Java level of the jar (`--release`), compiled by the JDK 25 toolchain: 25 on 26.x, 21 on 1.21.11 (ADR 0158 D8).
val javaRelease: Int = fact("java_release").toInt()

version = providers.gradleProperty("mod_version").get() + "+mc$mc"
group = providers.gradleProperty("maven_group").get()

base {
    archivesName = providers.gradleProperty("archives_base_name").get()
}

// A black-box GameTest mod (ADR 0033 D5): src/main is the test mod itself, run on a production
// dedicated server by tools/run-fabric-server --gametest against a content jar (msm_runtime
// nested) and against an ejected project's jar. It sees only Minecraft and Fabric API: no
// dependency on msm_runtime, no Loom test source set, no fabricApi { configureTests }.
dependencies {
    minecraft("com.mojang:minecraft:${fact("minecraft_version")}")
    if (remapping) {
        // `project.`: inside `dependencies {}` a bare `extensions` is the dependency handler's own.
        "mappings"(project.extensions.getByType<LoomGradleExtensionAPI>().officialMojangMappings())
    }
    val fabricConfiguration = if (remapping) "modImplementation" else "implementation"
    fabricConfiguration("net.fabricmc:fabric-loader:${fact("loader_version")}")
    fabricConfiguration("net.fabricmc.fabric-api:fabric-api:${fact("fabric_api_version")}")
}

// The parity jar a production server loads: `jar` on 26.x; on a game run in intermediary names (1.21.11, the remapping
// Loom) `jar` keeps Mojang's names for the dev run, and `remapJar` makes the jar in the game's names (B1383).
val parityJar: TaskProvider<out AbstractArchiveTask> =
    if (remapping) tasks.named<AbstractArchiveTask>("remapJar") else tasks.jar

// The game's own Java for the servers the tasks below start through tools/run-fabric-server (ADR 0158 D8; B1383): when
// the jar's Java level is not the build's (Java 21 for 1.21.11), `--java` names setup-java's JAVA_HOME_<n>_X64 (CI) or
// JAVA_HOME_<n> (locally) when set; otherwise the tool runs the build's own Java, as on 26.x.
val gameJava: String? = if (javaRelease == JavaVersion.current().majorVersion.toInt()) null else
    (providers.environmentVariable("JAVA_HOME_${javaRelease}_X64").orNull ?: providers.environmentVariable("JAVA_HOME_$javaRelease").orNull)
        ?.let { "$it/bin/java" }
tasks.withType<Exec>().configureEach {
    val java = gameJava
    // Added when the task starts, so it follows the task's own arguments (the tool's path comes first).
    if (java != null && name != "pistonSweepFacts") doFirst { argumentProviders.add(CommandLineArgumentProvider { listOf("--java", java) }) }
}

// The worldgen parity fixture (ADR 0119 D13, B579): the committed expectations and the target id go
// into this jar; the lowered data pack of this version's `worldgen_parity` project goes into a jar of
// its own (`worldgenFixtureJar`, B581), which only the `worldgenParity` task loads, so its data
// (among it its own values for the noise ids `minecraft:surface`, `surface_secondary` and
// `clay_bands_offset`) is never active in any other parity run that uses this jar.
val worldgenFixture: Directory = layout.projectDirectory.dir("../../fixtures/worldgen-parity")
// The Rules on Paper fixture (ADR 0144 D11, B1105): its committed scenarios go into this jar, where
// SampleRulesPaperParityTest reads them; the fixture's own jars come from the exporters' golden test.
val rulesPaperFixture: Directory = layout.projectDirectory.dir("../../fixtures/sample-rules-paper")

tasks.processResources {
    val worldgenTarget = "mc-$mc"
    val version = project.version
    val minecraftDependency = fact("minecraft_dependency")
    // `depends.java`: the Java the jar is compiled for (>=25 on 26.x, >=21 on 1.21.11; ADR 0158 D8).
    val release = javaRelease
    inputs.property("version", version)
    inputs.property("minecraftDependency", minecraftDependency)
    inputs.property("worldgenTarget", worldgenTarget)
    inputs.property("javaRelease", release)
    filesMatching("fabric.mod.json") {
        expand("version" to version, "minecraft_dependency" to minecraftDependency, "java_release" to release)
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

// Version overlay (ADR 0038 D2): src/mc/<mc>/java joins the main source set; it holds only the seams
// (one implementation per version, same class name).
val overlayDir = layout.projectDirectory.dir("src/mc/$mc/java")
require(overlayDir.asFile.isDirectory) { "No engine-mod/parity/src/mc/$mc/java: every version provides its seams" }
sourceSets.main { java.srcDir(overlayDir) }

// Loader seams (ADR 0159 D2, D4; B1413): src/main and src/mc name no mod loader; Fabric's calls (the registrar of the
// tests, ParityEvents, the probes that are Fabric entrypoints and the client GameTests) and fabric.mod.json are in
// src/loader/fabric, NeoForge's in src/loader/neoforge, built by ./neoforge (`./gradlew -p parity/neoforge build`).
sourceSets.main {
    java.srcDir("src/loader/fabric/java")
    resources.srcDir("src/loader/fabric/resources")
}

// MSM's GameTest annotation, the one registration seam of the runtime's GameTests (B1405): the parity build compiles the
// runtime's own GameTest, GameTests and this version's GameTestInstances into its package, so a test reads
// `@GameTest(...)` on either loader and keeps its id (`msm_parity_tests:<class>_<method>` in snake case, as Fabric API's).
val msmGameTestDir = layout.buildDirectory.dir("generated/sources/msmGameTest/java")
val msmGameTestSources = tasks.register<Sync>("msmGameTestSources") {
    from(layout.projectDirectory.dir("../src/gametest/java/dev/mcsupermods/runtime/gametest")) {
        include("GameTest.java", "GameTests.java")
    }
    from(layout.projectDirectory.dir("../src/mc/$mc/gametest/dev/mcsupermods/runtime/gametest")) {
        include("GameTestInstances.java")
    }
    into(msmGameTestDir.map { it.dir("dev/mcsupermods/parity") })
    filter { line: String ->
        line.replace("package dev.mcsupermods.runtime.gametest;", "package dev.mcsupermods.parity;")
            .replace("[msm_runtime_gametest]", "[msm_parity_tests]")
    }
}
sourceSets.main { java.srcDir(files(msmGameTestDir).builtBy(msmGameTestSources)) }
// Data the parity jar needs on one version only, when that version has the folder: src/mc/<mc>/resources (1.21.11:
// `minecraft:flat` with a flat Nether and End, as engine-mod's `flat_everywhere` pack gives its GameTests (B1395b), for
// 1.21.11's GameTest server builds its world from `minecraft:flat`, whose Nether and End are the noise ones, where 26.x's
// uses `flat_all_dimensions`). The parity jar runs only on GameTest servers; 26.x has none, so its jar is unchanged.
layout.projectDirectory.dir("src/mc/$mc/resources").let { dir ->
    if (dir.asFile.isDirectory) sourceSets.main { resources.srcDir(dir) }
}

// Parity GameTests left out on a version (ADR 0158 D8; B1383), as engine-mod's own GameTests are (B1395):
// src/mc/<mc>/gametest-left-out.properties names each reason (`reason.<KEY> = why`), each test it leaves out
// (`<TestClass>.<method> = <KEY>`; the test says `manualOnly = LeftOut.<KEY>` in its @GameTest) and each test class that
// stands on what the version lacks (`class.<TestClass> = <KEY>`: its source and its entrypoints are left out of the
// jar). The build generates LeftOut with every key any version names, true where this version's list has it, so a
// version without a list (26.x) runs every test as before, and refuses lists that do not match the annotations.
fun loadLeftOut(file: File): Properties = Properties().also { it.load(StringReader(file.readText())) }
// NeoForge's lists (src/loader/neoforge/gametest-left-out.properties and src/loader/neoforge/mc/<mc>/, B1413) are read
// for their keys, false here, as engine-mod's build reads the runtime's NeoForge list.
val versionLeftOutLists: List<File> = layout.projectDirectory.dir("src/mc").asFile.listFiles().orEmpty()
    .map { it.resolve("gametest-left-out.properties") }.filter { it.isFile }.sortedBy { it.parentFile.name }
val leftOutLists: List<File> = versionLeftOutLists + (layout.projectDirectory.dir("src/loader/neoforge/mc").asFile.listFiles().orEmpty()
    .map { it.resolve("gametest-left-out.properties") } + layout.projectDirectory.file("src/loader/neoforge/gametest-left-out.properties").asFile)
    .filter { it.isFile }.sortedBy { it.path }
val leftOutClasses: Set<String> = versionLeftOutLists.filter { it.parentFile.name == mc }.flatMap { file ->
    loadLeftOut(file).stringPropertyNames().filter { it.startsWith("class.") }.map { it.removePrefix("class.") }
}.toSortedSet()
val leftOutDir = layout.buildDirectory.dir("generated/sources/leftOut/java")
val generateLeftOut = tasks.register("generateLeftOut") {
    val lists = leftOutLists
    val classes = leftOutClasses
    val versionList = layout.projectDirectory.file("src/mc/$mc/gametest-left-out.properties").asFile
    val sources = fileTree("src/main/java") { include("**/*.java") } + fileTree("src/loader/fabric/java") { include("**/*.java") }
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
        var thisVersion = Properties()
        for (file in lists) {
            val list = load(file)
            if (file == versionList) thisVersion = list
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
            "The left-out lists (parity/src/mc/*/gametest-left-out.properties) and the tests' `manualOnly = LeftOut.<KEY>` " +
                "differ: only listed ${listed - annotated.keys}, only annotated ${annotated - listed.keys}"
        }
        for (name in classes) require(name in testsByClass) { "the left-out list of $selected names class.$name, which is not a parity source" }
        val keys = thisVersion.stringPropertyNames().filter { it.startsWith("reason.") }.map { it.removePrefix("reason.") }.toSet()
        val constants = reasons.entries.joinToString("\n\n") { (name, why) ->
            "    /** ${why.replace("*/", "* /")} */\n    static final boolean $name = ${name in keys};"
        }
        val out = outDir.get().file("dev/mcsupermods/parity/LeftOut.java").asFile
        out.parentFile.mkdirs()
        out.writeText(
            "package dev.mcsupermods.parity;\n\n" +
                "/** Generated by engine-mod/parity/build.gradle.kts from src/mc/<version>/gametest-left-out.properties for Minecraft $selected. */\n" +
                "final class LeftOut {\n    private LeftOut() {}\n\n$constants\n}\n",
        )
        val methods = thisVersion.stringPropertyNames().count { !it.startsWith("reason.") && !it.startsWith("class.") }
        val count = methods + classes.sumOf { testsByClass.getValue(it) }
        logger.lifecycle("Parity GameTests left out on Minecraft $selected: $count" + if (count == 0) "" else " (${keys.sorted().joinToString()})")
    }
}
sourceSets.main {
    java.srcDir(files(leftOutDir).builtBy(generateLeftOut))
    java.exclude(leftOutClasses.map { "dev/mcsupermods/parity/$it.java" })
}
// The left-out classes' entrypoints out of the jar's fabric.mod.json, with the comma before a list's new end.
val leftOutEntrypoints: Set<String> = leftOutClasses.map { "\"dev.mcsupermods.parity.$it\"" }.toSet()
val modJsonOut = layout.buildDirectory.file("resources/main/fabric.mod.json")
tasks.processResources {
    val entrypoints = leftOutEntrypoints
    val out = modJsonOut
    inputs.property("leftOutEntrypoints", entrypoints.sorted())
    doLast {
        if (entrypoints.isEmpty()) return@doLast
        val file = out.get().asFile
        val kept = file.readLines().filterNot { it.trim().trimEnd(',') in entrypoints }.joinToString("\n", postfix = "\n")
        file.writeText(kept.replace(Regex(""",(\s*\n\s*\])"""), "$1"))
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

// The fixture's data pack as a mod of its own (B581): `fabric.mod.json` from src/worldgen-fixture, this
// version's `lowered/data/` and `vanilla/data/`. Only worldgenParity and worldgenVanilla put it in mods/.
val worldgenFixtureJar = tasks.register<Jar>("worldgenFixtureJar") {
    group = "build"
    description = "The worldgen parity fixture's data pack as a mod jar of its own (only worldgenParity loads it)."
    val worldgenTarget = "mc-$mc"
    val version = project.version
    archiveBaseName = "msm_worldgen_parity_fixture"
    archiveVersion = version.toString()
    destinationDirectory = layout.buildDirectory.dir("worldgen-fixture")
    inputs.property("version", version)
    from(layout.projectDirectory.dir("src/worldgen-fixture")) {
        include("fabric.mod.json")
        expand("version" to version)
    }
    from(worldgenFixture.dir("$worldgenTarget/lowered")) {
        include("data/**")
    }
    // MSM's own test dimensions over vanilla's noise settings, for worldgenVanilla.
    from(worldgenFixture.dir("vanilla")) {
        include("data/**")
    }
}

// WorldgenParityTest on a production GameTest server (B579, ADR 0119 D13): tools/run-fabric-server
// runs this jar's worldgen_parity_* tests, with the fixture jar (`worldgenFixtureJar`) as the mod
// under test. `-PupdateWorldgenParity` makes the test write this version's section of
// fixtures/worldgen-parity/expectations.json instead of checking it. Needs node and JDK 25 on PATH.
tasks.register<Exec>("worldgenParity") {
    group = "verification"
    description = "Measures the worldgen parity fixture on the real game and checks (or with -PupdateWorldgenParity rewrites) its expectations."
    dependsOn(parityJar, worldgenFixtureJar)
    val jarFile = parityJar.flatMap { it.archiveFile }
    val fixtureJarFile = worldgenFixtureJar.flatMap { it.archiveFile }
    val repository = layout.projectDirectory.dir("../..").asFile
    val expectations = worldgenFixture.file("expectations.json").asFile
    val work = layout.buildDirectory.dir("worldgen-parity-server").get().asFile
    val report = layout.buildDirectory.file("worldgen-parity-report.xml").get().asFile
    val minecraft = fact("minecraft_version")
    val loader = fact("loader_version")
    val fabricApi = fact("fabric_api_version")
    val update = providers.gradleProperty("updateWorldgenParity").isPresent
    inputs.file(jarFile)
    inputs.file(fixtureJarFile)
    outputs.upToDateWhen { false }
    workingDir = repository
    executable = "node"
    argumentProviders.add(CommandLineArgumentProvider {
        val jar = jarFile.get().asFile.absolutePath
        listOf(
            "tools/run-fabric-server/index.ts",
            "--jar", fixtureJarFile.get().asFile.absolutePath, "--no-runtime",
            "--gametest", jar, "--gametest-filter", "msm_parity_tests:worldgen_parity_*",
            "--minecraft", minecraft, "--loader", loader, "--fabric-api", fabricApi,
            "--work", work.absolutePath, "--report", report.absolutePath,
        )
    })
    if (update) environment("MSM_WORLDGEN_PARITY_WRITE", expectations.absolutePath)
}

// The vanilla step of ADR 0119 D13 (B581): WorldgenParityTest.measuresVanillaSettings measures the fixture
// jar's MSM-own test dimensions over vanilla's own noise settings into build/worldgen-vanilla/measured.json
// (never committed: it holds vanilla's land); `@msm/terrain`'s test/vanilla-parity.test.ts then plays it
// through the engine with the Loom cache jar's files (MSM_WORLDGEN_VANILLA=<that file>).
tasks.register<Exec>("worldgenVanilla") {
    group = "verification"
    description = "Measures the worldgen parity fixture's test dimensions over vanilla's noise settings on the real game."
    dependsOn(parityJar, worldgenFixtureJar)
    val jarFile = parityJar.flatMap { it.archiveFile }
    val fixtureJarFile = worldgenFixtureJar.flatMap { it.archiveFile }
    val repository = layout.projectDirectory.dir("../..").asFile
    val work = layout.buildDirectory.dir("worldgen-vanilla-server").get().asFile
    val report = layout.buildDirectory.file("worldgen-vanilla-report.xml").get().asFile
    val measured = layout.buildDirectory.file("worldgen-vanilla/measured.json").get().asFile
    val minecraft = fact("minecraft_version")
    val loader = fact("loader_version")
    val fabricApi = fact("fabric_api_version")
    inputs.file(jarFile)
    inputs.file(fixtureJarFile)
    outputs.upToDateWhen { false }
    workingDir = repository
    executable = "node"
    argumentProviders.add(CommandLineArgumentProvider {
        listOf(
            "tools/run-fabric-server/index.ts",
            "--jar", fixtureJarFile.get().asFile.absolutePath, "--no-runtime",
            "--gametest", jarFile.get().asFile.absolutePath,
            "--gametest-filter", "msm_parity_tests:worldgen_parity_test_measures_vanilla_settings",
            "--minecraft", minecraft, "--loader", loader, "--fabric-api", fabricApi,
            "--work", work.absolutePath, "--report", report.absolutePath,
        )
    })
    environment("MSM_WORLDGEN_VANILLA_OUT", measured.absolutePath)
    environment("MSM_WORLDGEN_MINECRAFT", minecraft)
}

// The World designer parity fixture (ADR 0139 D13, B928): fixtures/world-designer-parity holds two groups of designs per
// target, `mc-<mc>/a/lowered` and `mc-<mc>/b/lowered`; the two ends of a control share an element id (and so their
// noises' random fields), so each group is a mod jar of its own, loaded only by its own task and server run.
val worldDesignerFixture: Directory = layout.projectDirectory.dir("../../fixtures/world-designer-parity")

val worldDesignerFixtureJars = listOf("a", "b").associateWith { group ->
    tasks.register<Jar>("worldDesignerFixtureJar${group.uppercase()}") {
        this.group = "build"
        description = "Group $group of the World designer parity fixture as a mod jar of its own (only worldDesignerParity${group.uppercase()} loads it)."
        val version = project.version
        archiveBaseName = "msm_world_designer_parity_fixture_$group"
        archiveVersion = version.toString()
        destinationDirectory = layout.buildDirectory.dir("world-designer-fixture")
        inputs.property("version", version)
        inputs.property("group", group)
        from(layout.projectDirectory.dir("src/world-designer-fixture")) {
            include("fabric.mod.json")
            expand("version" to version, "group" to group)
        }
        from(worldDesignerFixture.dir("mc-$mc/$group/lowered")) {
            include("data/**")
        }
    }
}

// WorldDesignerParityTest on a production GameTest server (B928), once per group, one server at a time:
// tools/run-fabric-server runs this jar's world_designer_parity_test_* tests with the group's fixture jar as the mod
// under test, and the tests check the group's section of fixtures/world-designer-parity/mc-<mc>/expectations.json (or,
// with -PupdateWorldDesignerParity, rewrite it). `worldDesignerParity` runs both. Needs node and JDK 25 on PATH.
val worldDesignerParityTasks = worldDesignerFixtureJars.map { (group, fixtureJar) ->
    tasks.register<Exec>("worldDesignerParity${group.uppercase()}") {
        this.group = "verification"
        description = "Measures group $group of the World designer parity fixture on the real game and checks (or with -PupdateWorldDesignerParity rewrites) its expectations."
        dependsOn(parityJar, fixtureJar)
        val jarFile = parityJar.flatMap { it.archiveFile }
        val fixtureJarFile = fixtureJar.flatMap { it.archiveFile }
        val repository = layout.projectDirectory.dir("../..").asFile
        val work = layout.buildDirectory.dir("world-designer-parity-server-$group").get().asFile
        val report = layout.buildDirectory.file("world-designer-parity-report-$group.xml").get().asFile
        val minecraft = fact("minecraft_version")
        val loader = fact("loader_version")
        val fabricApi = fact("fabric_api_version")
        val update = providers.gradleProperty("updateWorldDesignerParity").isPresent
        val memory = providers.gradleProperty("worldDesignerParityMemory").orElse("2G").get()
        inputs.file(jarFile)
        inputs.file(fixtureJarFile)
        outputs.upToDateWhen { false }
        workingDir = repository
        executable = "node"
        argumentProviders.add(CommandLineArgumentProvider {
            listOf(
                "tools/run-fabric-server/index.ts",
                "--jar", fixtureJarFile.get().asFile.absolutePath, "--no-runtime",
                "--gametest", jarFile.get().asFile.absolutePath,
                "--gametest-filter", "msm_parity_tests:world_designer_parity_test_*",
                "--minecraft", minecraft, "--loader", loader, "--fabric-api", fabricApi,
                "--memory", memory,
                "--work", work.absolutePath, "--report", report.absolutePath,
            )
        })
        environment("MSM_WORLD_DESIGNER_FIXTURE", worldDesignerFixture.asFile.absolutePath)
        environment("MSM_WORLD_DESIGNER_TARGET", "mc-$mc")
        environment("MSM_WORLD_DESIGNER_GROUP", group)
        if (update) environment("MSM_WORLD_DESIGNER_UPDATE", "1")
    }
}
worldDesignerParityTasks[1].configure { mustRunAfter(worldDesignerParityTasks[0]) }

tasks.register("worldDesignerParity") {
    group = "verification"
    description = "Measures both groups of the World designer parity fixture on the real game, one server after the other (B928)."
    dependsOn(worldDesignerParityTasks)
}

// The live views parity fixture (ADR 0120 D9, B607): fixtures/live-views/lowered/data as a mod jar of its own, loaded
// only by liveViewsParity, so its wool loot tables, merged and replaced vanilla tags and load function are never
// active in another parity run. One data pack serves 26.3 and 26.4 (the data format is the same on both); 1.21.11 has its
// own (B1383).
val liveViewsFixture: Directory = layout.projectDirectory.dir("../../fixtures/live-views")

val liveViewsFixtureJar = tasks.register<Jar>("liveViewsFixtureJar") {
    group = "build"
    description = "The live views parity fixture's data pack as a mod jar of its own (only liveViewsParity loads it)."
    val version = project.version
    archiveBaseName = "msm_live_views_fixture"
    archiveVersion = version.toString()
    destinationDirectory = layout.buildDirectory.dir("live-views-fixture")
    inputs.property("version", version)
    from(layout.projectDirectory.dir("src/live-views-fixture")) {
        include("fabric.mod.json")
        expand("version" to version)
    }
    // An older version reads its own copy (`mc-<mc>/lowered`, B1383: the export for that version, without what it has
    // not got and in its own formats); 26.x share `lowered`.
    val own = liveViewsFixture.dir("mc-$mc/lowered")
    from(if (own.asFile.isDirectory) own else liveViewsFixture.dir("lowered")) {
        include("data/**")
    }
}

// LiveViewsDataParityTest on a production GameTest server (B607): tools/run-fabric-server runs this jar's
// live_views_data_parity_test_* tests with the fixture jar as the mod under test, and the tests check this version's
// section of fixtures/live-views/expectations.json (or, with -PupdateLiveViewsParity, rewrite it). Needs node and JDK 25.
tasks.register<Exec>("liveViewsParity") {
    group = "verification"
    description = "Measures the live views parity fixture on the real game and checks (or with -PupdateLiveViewsParity rewrites) its expectations."
    dependsOn(parityJar, liveViewsFixtureJar)
    val jarFile = parityJar.flatMap { it.archiveFile }
    val fixtureJarFile = liveViewsFixtureJar.flatMap { it.archiveFile }
    val repository = layout.projectDirectory.dir("../..").asFile
    val expectations = liveViewsFixture.file("expectations.json").asFile
    val work = layout.buildDirectory.dir("live-views-parity-server").get().asFile
    val report = layout.buildDirectory.file("live-views-parity-report.xml").get().asFile
    val minecraft = fact("minecraft_version")
    val loader = fact("loader_version")
    val fabricApi = fact("fabric_api_version")
    val update = providers.gradleProperty("updateLiveViewsParity").isPresent
    inputs.file(jarFile)
    inputs.file(fixtureJarFile)
    outputs.upToDateWhen { false }
    workingDir = repository
    executable = "node"
    argumentProviders.add(CommandLineArgumentProvider {
        listOf(
            "tools/run-fabric-server/index.ts",
            "--jar", fixtureJarFile.get().asFile.absolutePath, "--no-runtime",
            "--gametest", jarFile.get().asFile.absolutePath,
            "--gametest-filter", "msm_parity_tests:live_views_data_parity_test_*",
            "--minecraft", minecraft, "--loader", loader, "--fabric-api", fabricApi,
            "--work", work.absolutePath, "--report", report.absolutePath,
        )
    })
    environment("MSM_LIVE_VIEWS_EXPECTATIONS", expectations.absolutePath)
    environment("MSM_LIVE_VIEWS_TARGET", "mc-$mc")
    if (update) environment("MSM_LIVE_VIEWS_UPDATE", "1")
}

// The structures parity fixture (ADR 0122 D9, B639): this version's fixtures/structures-parity/lowered/mc-<mc>/data
// (the templates carry the target's DataVersion) as a mod jar of its own, loaded only by structuresParity, so its
// templates, pools, structures, sets and processor lists are never active in another parity run.
val structuresFixture: Directory = layout.projectDirectory.dir("../../fixtures/structures-parity")

val structuresFixtureJar = tasks.register<Jar>("structuresFixtureJar") {
    group = "build"
    description = "The structures parity fixture's data pack as a mod jar of its own (only structuresParity loads it)."
    val version = project.version
    archiveBaseName = "msm_structures_parity_fixture"
    archiveVersion = version.toString()
    destinationDirectory = layout.buildDirectory.dir("structures-fixture")
    inputs.property("version", version)
    from(layout.projectDirectory.dir("src/structures-fixture")) {
        include("fabric.mod.json")
        expand("version" to version)
    }
    from(structuresFixture.dir("lowered/mc-$mc")) {
        include("data/**")
    }
}

// StructuresParityTest on a production GameTest server (B639): tools/run-fabric-server runs this jar's
// structures_parity_test_* tests with the fixture jar as the mod under test, and the tests check this version's
// section of fixtures/structures-parity/expectations.json (or, with -PupdateStructuresParity, rewrite it). Needs node
// and JDK 25.
tasks.register<Exec>("structuresParity") {
    group = "verification"
    description = "Measures the structures parity fixture on the real game and checks (or with -PupdateStructuresParity rewrites) its expectations."
    dependsOn(parityJar, structuresFixtureJar)
    val jarFile = parityJar.flatMap { it.archiveFile }
    val fixtureJarFile = structuresFixtureJar.flatMap { it.archiveFile }
    val repository = layout.projectDirectory.dir("../..").asFile
    val expectations = structuresFixture.file("expectations.json").asFile
    val work = layout.buildDirectory.dir("structures-parity-server").get().asFile
    val report = layout.buildDirectory.file("structures-parity-report.xml").get().asFile
    val minecraft = fact("minecraft_version")
    val loader = fact("loader_version")
    val fabricApi = fact("fabric_api_version")
    val update = providers.gradleProperty("updateStructuresParity").isPresent
    inputs.file(jarFile)
    inputs.file(fixtureJarFile)
    outputs.upToDateWhen { false }
    workingDir = repository
    executable = "node"
    argumentProviders.add(CommandLineArgumentProvider {
        listOf(
            "tools/run-fabric-server/index.ts",
            "--jar", fixtureJarFile.get().asFile.absolutePath, "--no-runtime",
            "--gametest", jarFile.get().asFile.absolutePath,
            "--gametest-filter", "msm_parity_tests:structures_parity_test_*",
            "--minecraft", minecraft, "--loader", loader, "--fabric-api", fabricApi,
            "--work", work.absolutePath, "--report", report.absolutePath,
        )
    })
    environment("MSM_STRUCTURES_EXPECTATIONS", expectations.absolutePath)
    environment("MSM_STRUCTURES_TARGET", "mc-$mc")
    if (update) environment("MSM_STRUCTURES_UPDATE", "1")
}

// The sample buildings fixture (ADR 0145 A3, B1130): this version's fixtures/sample-buildings/lowered/mc-<mc>/data (the
// copied buildings' pieces, carrying the target's DataVersion, and the functions that build them) as a mod jar of its
// own, loaded only by sampleBuildingsParity.
val sampleBuildingsFixture: Directory = layout.projectDirectory.dir("../../fixtures/sample-buildings")

val sampleBuildingsFixtureJar = tasks.register<Jar>("sampleBuildingsFixtureJar") {
    group = "build"
    description = "The sample buildings fixture's data pack as a mod jar of its own (only sampleBuildingsParity loads it)."
    val version = project.version
    archiveBaseName = "msm_sample_buildings_fixture"
    archiveVersion = version.toString()
    destinationDirectory = layout.buildDirectory.dir("sample-buildings-fixture")
    inputs.property("version", version)
    from(layout.projectDirectory.dir("src/sample-buildings-fixture")) {
        include("fabric.mod.json")
        expand("version" to version)
    }
    from(sampleBuildingsFixture.dir("lowered/mc-$mc")) {
        include("data/**")
    }
}

// SampleBuildingsParityTest on a production GameTest server (B1130): tools/run-fabric-server runs this jar's
// sample_buildings_parity_test_* tests with the fixture jar as the mod under test; the tests build every building with
// its own functions and check it against fixtures/sample-buildings/expectations.json. Needs node and JDK 25.
tasks.register<Exec>("sampleBuildingsParity") {
    group = "verification"
    description = "Builds the sample buildings fixture's buildings on the real game with their functions and checks them block for block."
    dependsOn(parityJar, sampleBuildingsFixtureJar)
    val jarFile = parityJar.flatMap { it.archiveFile }
    val fixtureJarFile = sampleBuildingsFixtureJar.flatMap { it.archiveFile }
    val repository = layout.projectDirectory.dir("../..").asFile
    val expectations = sampleBuildingsFixture.file("expectations.json").asFile
    val work = layout.buildDirectory.dir("sample-buildings-parity-server").get().asFile
    val report = layout.buildDirectory.file("sample-buildings-parity-report.xml").get().asFile
    val minecraft = fact("minecraft_version")
    val loader = fact("loader_version")
    val fabricApi = fact("fabric_api_version")
    inputs.file(jarFile)
    inputs.file(fixtureJarFile)
    outputs.upToDateWhen { false }
    workingDir = repository
    executable = "node"
    argumentProviders.add(CommandLineArgumentProvider {
        listOf(
            "tools/run-fabric-server/index.ts",
            "--jar", fixtureJarFile.get().asFile.absolutePath, "--no-runtime",
            "--gametest", jarFile.get().asFile.absolutePath,
            "--gametest-filter", "msm_parity_tests:sample_buildings_parity_test_*",
            "--minecraft", minecraft, "--loader", loader, "--fabric-api", fabricApi,
            "--work", work.absolutePath, "--report", report.absolutePath,
        )
    })
    environment("MSM_SAMPLE_BUILDINGS_EXPECTATIONS", expectations.absolutePath)
}

// The redstone parity fixture (ADR 0138 D2, B909): fixtures/redstone-parity/r18 (the B900 spike's four project blocks
// in the runtime's own format, and since B1086 one block of each of the runtime's block types, b1076:t_<type>, for the
// sweep; since B1214 also targets/mc-<mc>/, the dispense behaviours' project items) as a mod jar of its own, loaded only by redstoneParity and pistonSweepParity with msm_runtime beside it, so
// its blocks are never registered in another parity run. The builds and expectations are read from the fixture folder.
val redstoneFixture: Directory = layout.projectDirectory.dir("../../fixtures/redstone-parity")

val redstoneFixtureJar = tasks.register<Jar>("redstoneFixtureJar") {
    group = "build"
    description = "The redstone parity fixture's project blocks as a mod jar of their own (only redstoneParity and pistonSweepParity load it)."
    val version = project.version
    archiveBaseName = "msm_redstone_parity_fixture"
    archiveVersion = version.toString()
    destinationDirectory = layout.buildDirectory.dir("redstone-fixture")
    inputs.property("version", version)
    from(layout.projectDirectory.dir("src/redstone-fixture")) {
        include("fabric.mod.json")
        expand("version" to version)
    }
    from(redstoneFixture.dir("r18")) {
        include("msm/**", "data/**")
    }
    // Content only some versions' games load (B1214: dispense behaviours, ADR 0149 D4), by target id; a version
    // without its folder adds nothing.
    from(redstoneFixture.dir("targets/mc-$mc")) {
        include("msm/**", "data/**")
    }
}

// RedstoneParityTest on a production GameTest server (B909): tools/run-fabric-server runs this jar's
// redstone_parity_test_* tests with the fixture jar as the mod under test and msm_runtime beside it (`-PruntimeJar=<jar>`,
// by default ../build/libs/msm_runtime-<mod_version>+mc<mc>.jar, which `./gradlew build` or `jar` in engine-mod writes),
// and the tests check this version's traces in fixtures/redstone-parity/expectations.json (or, with
// -PupdateRedstoneParity, play every case twice and rewrite them). Needs node and JDK 25.
tasks.register<Exec>("redstoneParity") {
    group = "verification"
    description = "Plays the redstone parity fixture on the real game and checks (or with -PupdateRedstoneParity rewrites) its traces."
    dependsOn(parityJar, redstoneFixtureJar)
    val jarFile = parityJar.flatMap { it.archiveFile }
    val fixtureJarFile = redstoneFixtureJar.flatMap { it.archiveFile }
    val repository = layout.projectDirectory.dir("../..").asFile
    val fixtureDir = redstoneFixture.asFile
    val runtimeVersion = loadProperties("../gradle.properties").getProperty("mod_version")?.trim()
        ?: error("../gradle.properties has no mod_version")
    val runtimeJar: File = providers.gradleProperty("runtimeJar").orNull?.let { File(it).absoluteFile }
        ?: layout.projectDirectory.file("../build/libs/msm_runtime-$runtimeVersion+mc$mc.jar").asFile
    val runtimeHint = "build it with `./gradlew jar -Pmc=$mc` in engine-mod or pass -PruntimeJar=<jar>"
    val work = layout.buildDirectory.dir("redstone-parity-server").get().asFile
    val report = layout.buildDirectory.file("redstone-parity-report.xml").get().asFile
    val minecraft = fact("minecraft_version")
    val loader = fact("loader_version")
    val fabricApi = fact("fabric_api_version")
    val update = providers.gradleProperty("updateRedstoneParity").isPresent
    inputs.file(jarFile)
    inputs.file(fixtureJarFile)
    outputs.upToDateWhen { false }
    workingDir = repository
    executable = "node"
    argumentProviders.add(CommandLineArgumentProvider {
        require(runtimeJar.isFile) { "No msm_runtime jar at $runtimeJar: $runtimeHint" }
        listOf(
            "tools/run-fabric-server/index.ts",
            "--jar", fixtureJarFile.get().asFile.absolutePath,
            "--extra", runtimeJar.absolutePath,
            "--gametest", jarFile.get().asFile.absolutePath,
            "--gametest-filter", "msm_parity_tests:redstone_parity_test_*",
            "--minecraft", minecraft, "--loader", loader, "--fabric-api", fabricApi,
            "--work", work.absolutePath, "--report", report.absolutePath,
        )
    })
    environment("MSM_REDSTONE_FIXTURE", fixtureDir.absolutePath)
    environment("MSM_REDSTONE_TARGET", "mc-$mc")
    if (update) environment("MSM_REDSTONE_UPDATE", "1")
}

// What this version's facts say a piston does to every block (ADR 0138 D9, B1086): the targets'
// `pistons.sweep` written by fixtures/redstone-parity/write_sweep.ts for every block of the vendored
// registry and the fixture jar's project blocks, into the build folder (never committed).
val pistonSweepFile = layout.buildDirectory.file("piston-sweep/facts-mc$mc.json")

val pistonSweepFacts = tasks.register<Exec>("pistonSweepFacts") {
    group = "verification"
    description = "Writes what this version's redstone facts say a piston does to each block, for pistonSweepParity."
    val repository = layout.projectDirectory.dir("../..").asFile
    val out = pistonSweepFile.get().asFile
    outputs.upToDateWhen { false }
    workingDir = repository
    executable = "node"
    doFirst { out.parentFile.mkdirs() }
    args("fixtures/redstone-parity/write_sweep.ts", "mc-$mc", out.absolutePath)
}

// PistonSweepParityTest on a production GameTest server (B1086, ADR 0138 D9): every block of the registry pushed,
// pulled and dragged by slime on the real game and compared with pistonSweepFacts' file, the project blocks through
// the redstone fixture jar with msm_runtime beside it (`-PruntimeJar=<jar>` as for redstoneParity). Needs node and
// JDK 25.
tasks.register<Exec>("pistonSweepParity") {
    group = "verification"
    description = "Pushes, pulls and drags every block of the registry on the real game and checks the redstone facts' sweep."
    dependsOn(parityJar, redstoneFixtureJar, pistonSweepFacts)
    val jarFile = parityJar.flatMap { it.archiveFile }
    val fixtureJarFile = redstoneFixtureJar.flatMap { it.archiveFile }
    val repository = layout.projectDirectory.dir("../..").asFile
    val runtimeVersion = loadProperties("../gradle.properties").getProperty("mod_version")?.trim()
        ?: error("../gradle.properties has no mod_version")
    val runtimeJar: File = providers.gradleProperty("runtimeJar").orNull?.let { File(it).absoluteFile }
        ?: layout.projectDirectory.file("../build/libs/msm_runtime-$runtimeVersion+mc$mc.jar").asFile
    val runtimeHint = "build it with `./gradlew jar -Pmc=$mc` in engine-mod or pass -PruntimeJar=<jar>"
    val work = layout.buildDirectory.dir("piston-sweep-server").get().asFile
    val report = layout.buildDirectory.file("piston-sweep-report.xml").get().asFile
    val minecraft = fact("minecraft_version")
    val loader = fact("loader_version")
    val fabricApi = fact("fabric_api_version")
    val facts = pistonSweepFile.get().asFile
    inputs.file(jarFile)
    inputs.file(fixtureJarFile)
    outputs.upToDateWhen { false }
    workingDir = repository
    executable = "node"
    argumentProviders.add(CommandLineArgumentProvider {
        require(runtimeJar.isFile) { "No msm_runtime jar at $runtimeJar: $runtimeHint" }
        listOf(
            "tools/run-fabric-server/index.ts",
            "--jar", fixtureJarFile.get().asFile.absolutePath,
            "--extra", runtimeJar.absolutePath,
            "--gametest", jarFile.get().asFile.absolutePath,
            "--gametest-filter", "msm_parity_tests:piston_sweep_parity_test_*",
            "--minecraft", minecraft, "--loader", loader, "--fabric-api", fabricApi,
            "--work", work.absolutePath, "--report", report.absolutePath,
        )
    })
    environment("MSM_PISTON_SWEEP", facts.absolutePath)
}

// The block state sweep (ADR 0147 D16 as amended by A18, B1158): a mod jar with nothing in it but its fabric.mod.json, the
// mod under test of blockStateSweepParity, so the sweep reads vanilla alone.
val blockStateSweepFixtureJar = tasks.register<Jar>("blockStateSweepFixtureJar") {
    group = "build"
    description = "An empty mod jar, the mod under test of blockStateSweepParity (vanilla alone)."
    val version = project.version
    archiveBaseName = "msm_block_state_sweep_fixture"
    archiveVersion = version.toString()
    destinationDirectory = layout.buildDirectory.dir("block-state-sweep-fixture")
    inputs.property("version", version)
    val manifest = """{"schemaVersion":1,"id":"msm_block_state_sweep_fixture","version":"$version",""" +
        """"name":"MSM block state sweep fixture","license":"MIT","environment":"*"}"""
    from(resources.text.fromString(manifest).asFile()) {
        rename { "fabric.mod.json" }
    }
}

// BlockStateSweepParityTest on a production GameTest server (B1158, ADR 0147 D16): every block state and item of the
// registry read on the real game and compared line for line with this version's committed facts,
// packages/targets/mc-<mc>/src/preview-facts/measured.jsonl; `-PupdateBlockStates` rewrites that file instead (then run
// `node tools/measure-block-states/index.ts` to pack it). Needs node and JDK 25.
tasks.register<Exec>("blockStateSweepParity") {
    group = "verification"
    description = "Reads every block state and item on the real game and checks (or with -PupdateBlockStates rewrites) the preview facts."
    dependsOn(parityJar, blockStateSweepFixtureJar)
    val jarFile = parityJar.flatMap { it.archiveFile }
    val fixtureJarFile = blockStateSweepFixtureJar.flatMap { it.archiveFile }
    val repository = layout.projectDirectory.dir("../..").asFile
    val facts = File(repository, "packages/targets/mc-$mc/src/preview-facts/measured.jsonl")
    val work = layout.buildDirectory.dir("block-state-sweep-server").get().asFile
    val report = layout.buildDirectory.file("block-state-sweep-report.xml").get().asFile
    val minecraft = fact("minecraft_version")
    val loader = fact("loader_version")
    val fabricApi = fact("fabric_api_version")
    val update = providers.gradleProperty("updateBlockStates").isPresent
    inputs.file(jarFile)
    inputs.file(fixtureJarFile)
    outputs.upToDateWhen { false }
    workingDir = repository
    executable = "node"
    argumentProviders.add(CommandLineArgumentProvider {
        listOf(
            "tools/run-fabric-server/index.ts",
            "--jar", fixtureJarFile.get().asFile.absolutePath, "--no-runtime",
            "--gametest", jarFile.get().asFile.absolutePath,
            "--gametest-filter", "msm_parity_tests:block_state_sweep_parity_test_*",
            "--minecraft", minecraft, "--loader", loader, "--fabric-api", fabricApi,
            "--work", work.absolutePath, "--report", report.absolutePath,
        )
    })
    environment("MSM_BLOCK_STATES", facts.absolutePath)
    if (update) environment("MSM_BLOCK_STATES_UPDATE", "1")
}
