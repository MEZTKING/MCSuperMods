import java.io.StringReader
import java.util.Properties
import net.fabricmc.loom.api.LoomGradleExtensionAPI

// Loom is applied by settings.gradle.kts, which reads the plugin id (`loom_plugin`) and version (`loom_version`)
// of the selected version: a Kotlin `plugins {}` block cannot take a variable id (ADR 0158 D8, A7). 26.x uses the
// non-remapping `net.fabricmc.fabric-loom`, 1.21.11 the remapping `net.fabricmc.fabric-loom-remap`.

// `-Pmc=<version>` (default: gradle.properties default_mc) reads the Minecraft, Loader, Fabric API and
// GeckoLib facts and the fabric.mod.json "minecraft" range from versions/<version>.properties (ADR 0038 D1).
val mc: String = providers.gradleProperty("mc").orNull ?: providers.gradleProperty("default_mc").get()

fun readVersionFacts(selected: String): Properties {
    val file = layout.projectDirectory.file("versions/$selected.properties")
    require(file.asFile.isFile) { "No engine-mod/versions/$selected.properties for -Pmc=$selected" }
    return Properties().also { it.load(StringReader(providers.fileContents(file).asText.get())) }
}
val versionFacts: Properties = readVersionFacts(mc)

/** A fact of the selected version; blank values are allowed (GeckoLib on a version without a build). */
fun fact(name: String): String = versionFacts.getProperty(name)?.trim() ?: error("versions/$mc.properties has no $name")

// Loom's extension by type: the two plugin ids register the same extension (ADR 0158 A7).
val loomExtension: LoomGradleExtensionAPI = extensions.getByType<LoomGradleExtensionAPI>()

// The remapping Loom (an obfuscated Minecraft jar, such as 1.21.11's) maps the game with Mojang's own mappings and
// takes Fabric Loader and Fabric API through its `mod*` configurations; the non-remapping Loom (26.x) has neither.
val remapping: Boolean = when (val plugin = fact("loom_plugin")) {
    "net.fabricmc.fabric-loom" -> false
    "net.fabricmc.fabric-loom-remap" -> true
    else -> error("versions/$mc.properties: loom_plugin $plugin is neither net.fabricmc.fabric-loom nor net.fabricmc.fabric-loom-remap")
}

// The Java level of the jar (`--release`), compiled by the JDK 25 toolchain: 25 on 26.x, 21 on 1.21.11 (ADR 0158 D8).
// The shared source stays at the Java 21 level so one tree serves every version.
val javaRelease: Int = fact("java_release").toInt()

// gradle.properties mirrors the default version's Fabric facts for tools/check-deps only; keep them equal.
run {
    val defaultMc = providers.gradleProperty("default_mc").get()
    val defaultFacts = if (defaultMc == mc) versionFacts else readVersionFacts(defaultMc)
    for (key in listOf("minecraft_version", "loader_version", "loom_version", "fabric_api_version")) {
        val mirrored = providers.gradleProperty(key).orNull
        val expected = defaultFacts.getProperty(key)?.trim()
        require(mirrored == expected) {
            "gradle.properties $key=$mirrored differs from versions/$defaultMc.properties ($expected); keep the mirror equal"
        }
    }
}

// Fabric semver build metadata (ADR 0038 D3): msm_runtime-<mod_version>+mc<mc>.jar.
version = providers.gradleProperty("mod_version").get() + "+mc$mc"
group = providers.gradleProperty("maven_group").get()

base {
    archivesName = providers.gradleProperty("archives_base_name").get()
}

repositories {
    // Loom adds the Minecraft, Fabric and library repositories itself.
    // GeckoLib from the Modrinth Maven (the official GeckoLib Maven is not reachable from every build host; ADR 0029 D6).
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

dependencies {
    minecraft("com.mojang:minecraft:${fact("minecraft_version")}")
    if (remapping) {
        "mappings"(loomExtension.officialMojangMappings())
    }
    val fabricConfiguration = if (remapping) "modImplementation" else "implementation"
    fabricConfiguration("net.fabricmc:fabric-loader:${fact("loader_version")}")
    fabricConfiguration("net.fabricmc.fabric-api:fabric-api:${fact("fabric_api_version")}")

    // Rhino (ADR 0031 D1): the plain runtime jar, unmodified, nested through Loom's jar-in-jar (`include`);
    // Loom generates a fabric.mod.json for it inside the nested jar.
    val rhino = "org.mozilla:rhino:${providers.gradleProperty("rhino_version").get()}"
    implementation(rhino)
    include(rhino)

    // JUnit 5 for the Codecs over the shared MSM conformance corpus (GameTests cover behaviour).
    testImplementation(platform("org.junit:junit-bom:${providers.gradleProperty("junit_version").get()}"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

// The corpus lives with the MSM mcdoc in packages/schemas; the runtime reads it in place.
val conformanceCorpus = layout.projectDirectory.dir("../packages/schemas/mcdoc/msm/conformance/definition")
// The script API v1 description (ADR 0032 D1) lives with the scripting plugin; the contract test reads it in place.
val scriptApi = layout.projectDirectory.file("../packages/plugins/scripting/api/script-api-v1.json")
// The particle look golden (ADR 0081 D6 (a)) is shared with the app's preview; the runtime reads it in place.
val particleLook = layout.projectDirectory.dir("../fixtures/particle-look")
// The vehicle physics golden (ADR 0090 D3) is shared with Try it's simulation; the runtime reads and writes it in place.
val vehiclePhysics = layout.projectDirectory.dir("../fixtures/vehicle-physics")

tasks.test {
    useJUnitPlatform()
    inputs.dir(conformanceCorpus).withPropertyName("conformanceCorpus")
    systemProperty("msm.conformance.definition", conformanceCorpus.asFile.absolutePath)
    inputs.file(scriptApi).withPropertyName("scriptApi")
    systemProperty("msm.script.api", scriptApi.asFile.absolutePath)
    inputs.dir(particleLook).withPropertyName("particleLook")
    systemProperty("msm.particle.look", particleLook.asFile.absolutePath)
    inputs.dir(vehiclePhysics).withPropertyName("vehiclePhysics")
    systemProperty("msm.vehicle.physics", vehiclePhysics.asFile.absolutePath)
    testLogging {
        events("failed")
        showStandardStreams = false
    }
}

fabricApi {
    // Creates the `gametest` source set and the `runGameTest` task (headless server).
    configureTests {
        createSourceSet = true
        modId = "msm_runtime_gametest"
        enableGameTests = true
        // `runClientGameTest` (B356, ADR 0081 D6 (c)): a separate task, never part of `build`. Headless it needs Mesa's
        // EGL and SDL_VIDEO_FORCE_EGL=1 under a 24-bit Xvfb screen (see MsmParticleClientGameTest).
        enableClientGameTests = true
        eula = true
    }
}

// Try it parity (ADR 0085 D10, B397): the GameTest server loads the fixture project's lowered content for this
// version (fixtures/sim-parity/mod/mc-<mc>, a mod folder) as an extra mod, and MsmSimParityGameTest plays
// fixtures/sim-parity/scenarios.json; `-PupdateSimParity` writes the values the runtime produced back into the file.
val simParity = layout.projectDirectory.dir("../fixtures/sim-parity")
// A version whose target cannot lower the fixture has no folder. A version whose left-out list leaves
// MsmSimParityGameTest out (1.21.11, B1395) does not load it either: the folder is there since its target has Fabric
// facts (B1382), but its scenarios are measured on 26.3, and the remapping Loom's runtime remapper reads only mod jars.
val simParityLeftOut = layout.projectDirectory.file("src/mc/$mc/gametest-left-out.properties").asFile.let { list ->
    list.isFile && list.readLines().any { it.trim().startsWith("class.MsmSimParityGameTest") }
}
loomExtension.runs.named("gameTest") {
    val simParityMod = simParity.dir("mod/mc-$mc").asFile
    if (simParityMod.isDirectory && !simParityLeftOut) {
        vmArg("-Dfabric.addMods=${simParityMod.absolutePath}")
    }
    property("msm.sim.parity.scenarios", simParity.file("scenarios.json").asFile.absolutePath)
    if (providers.gradleProperty("updateSimParity").isPresent) {
        property("msm.sim.parity.update", "true")
    }
}
// A new GameTest world each run (B1395b): the server keeps `world` in the run folder, and what one run built (portals and
// their indexes, chunks of another version's generator) otherwise stays for the next, on any version.
tasks.named<JavaExec>("runGameTest") {
    val world = layout.projectDirectory.dir(loomExtension.runs.getByName("gameTest").runDir).dir("world").asFile
    doFirst { world.deleteRecursively() }
}
// A version whose client GameTest API still has Fabric's network synchronizer may turn it off (an optional fact; see
// versions/1.21.11.properties, B1395b).
if (versionFacts.getProperty("client_gametest_disable_network_synchronizer")?.trim() == "true") {
    loomExtension.runs.named("clientGameTest") { property("fabric.client.gametest.disableNetworkSynchronizer", "true") }
}
// The same for the client GameTests' saves: a run that stopped on a failure leaves its worlds behind.
tasks.named<JavaExec>("runClientGameTest") {
    val saves = layout.projectDirectory.dir(loomExtension.runs.getByName("clientGameTest").runDir).dir("saves").asFile
    doFirst { saves.deleteRecursively() }
}

dependencies {
    // GeckoLib (ADR 0029 D6): compiled against, never bundled, never a hard dependency (fabric.mod.json "suggests").
    // Non-remapping Loom has no mod* configurations: a plain jar with a fabric.mod.json on the run classpath is
    // discovered by Fabric Loader as a mod. `localRuntime` puts it on runClient, runServer and runGameTest without
    // exposing it to consumers; -PwithoutGeckolib leaves it off to check the runtime without GeckoLib.
    // A version without a GeckoLib build (blank id, such as 26.4 before B1219 and 1.21.11) compiles the bridge
    // against geckolib_compile_fallback_version_id and never puts GeckoLib on the run classpath (ADR 0038 D3,
    // ADR 0158 A7).
    val geckolibId = fact("geckolib_modrinth_version_id")
    require(!remapping || geckolibId.isBlank()) {
        "versions/$mc.properties names a GeckoLib build on the remapping Loom: its mod* configurations are not wired " +
            "for GeckoLib yet (reserve B1397, ADR 0158 A7)"
    }
    val geckolib = "maven.modrinth:geckolib:${geckolibId.ifBlank { providers.gradleProperty("geckolib_compile_fallback_version_id").get() }}"
    compileOnly(geckolib)
    "gametestCompileOnly"(geckolib)
    if (geckolibId.isNotBlank() && !providers.gradleProperty("withoutGeckolib").isPresent) {
        localRuntime(geckolib)
    }
}

tasks.processResources {
    val version = project.version.toString()
    // "suggests" names GeckoLib only for a version with a GeckoLib build (the 26.3 output is unchanged). The source
    // file stays valid JSON, as the remapping Loom parses it before expansion (B1382): a version without GeckoLib has
    // the line taken out after expansion instead.
    val geckolibVersion = fact("geckolib_version")
    val minecraftDependency = fact("minecraft_dependency")
    // `depends.java`: the Java the jar is compiled for (>=25 on 26.x, >=21 on 1.21.11; ADR 0158 D8).
    val release = javaRelease
    inputs.property("version", version)
    inputs.property("geckolibVersion", geckolibVersion)
    inputs.property("minecraftDependency", minecraftDependency)
    inputs.property("javaRelease", release)
    filesMatching("fabric.mod.json") {
        expand(
            "version" to version,
            "geckolib_version" to geckolibVersion,
            "minecraft_dependency" to minecraftDependency,
            "java_release" to release,
        )
        if (geckolibVersion.isBlank()) filter { line -> if (line.trimStart().startsWith("\"geckolib\":")) null else line }
    }
    // The Mixin configs' `compatibilityLevel` is the jar's Java (JAVA_25 on 26.x, JAVA_21 on 1.21.11): Mixin refuses a
    // level above the Java it runs on (ADR 0158 D8).
    filesMatching(listOf("msm_runtime.mixins.json", "msm_runtime.client.mixins.json")) {
        expand("java_release" to release)
    }
}

// Version overlays (ADR 0038 D2): src/mc/<mc>/java joins the main source set, src/mc/<mc>/gametest the
// gametest source set and src/mc/<mc>/test the unit tests (B1395). They hold only the seams (one implementation per
// version of each, same class name); the shared code never names a class that exists in one version only.
for ((sourceSet, overlay) in listOf("main" to "java", "gametest" to "gametest", "test" to "test")) {
    val dir = layout.projectDirectory.dir("src/mc/$mc/$overlay")
    require(dir.asFile.isDirectory) { "No engine-mod/src/mc/$mc/$overlay: every version provides its seams" }
    sourceSets.named(sourceSet) { java.srcDir(dir) }
}
// Loader seams (ADR 0159 D2, D3; B1404): src/loader/fabric/java joins the main source set with the Fabric calls behind
// one class per seam (package dev.mcsupermods.runtime.platform, and scripting/'s own in its package), and
// src/loader/fabric/mc/<mc>/java the seams that differ by loader and version (the version seams that call Fabric API,
// moved whole from src/mc/<mc>/java). src/loader/fabric/resources holds fabric.mod.json. The shared code
// (src/main, src/mc) names no loader: tools/check-deps fails a loader name outside src/loader/<loader>/.
sourceSets.named("main") {
    java.srcDir(layout.projectDirectory.dir("src/loader/fabric/java"))
    layout.projectDirectory.dir("src/loader/fabric/mc/$mc/java").let { dir -> if (dir.asFile.isDirectory) java.srcDir(dir) }
    resources.srcDir(layout.projectDirectory.dir("src/loader/fabric/resources"))
}
// The gametest mod's data that differs by version (B1395): src/mc/<mc>/gametest-resources (the test environments,
// whose types differ: 26.x's `clock_time` and `difficulty`, 1.21.11's `time_of_day` and a function).
sourceSets.named("gametest") { resources.srcDir(layout.projectDirectory.dir("src/mc/$mc/gametest-resources")) }
// The GameTests' loader seams (ADR 0159 D4; B1405): src/gametest and src/mc/<mc>/gametest name no loader; their tests
// carry MSM's own `@GameTest` (dev.mcsupermods.runtime.gametest.GameTest), which src/loader/fabric/gametest's
// GameTestRegistrar (the GameTest mod's `main` entrypoint) registers through Fabric API, beside the test seams that fire
// or read Fabric's events and the client GameTests on Fabric's own route; src/loader/fabric/mc/<mc>/gametest holds the
// ones that differ by version too, and src/loader/fabric/gametest-resources the GameTest mod's fabric.mod.json (the test
// classes under its `msm-gametest` entrypoint).
sourceSets.named("gametest") {
    java.srcDir(layout.projectDirectory.dir("src/loader/fabric/gametest"))
    layout.projectDirectory.dir("src/loader/fabric/mc/$mc/gametest").let { dir -> if (dir.asFile.isDirectory) java.srcDir(dir) }
    resources.srcDir(layout.projectDirectory.dir("src/loader/fabric/gametest-resources"))
}
// The runtime's own data that only one version needs (B1395b), when that version has the folder: src/mc/<mc>/resources
// (1.21.11: the 26.x `#minecraft:supports_*` block tags the runtime's soil defaults name, filled with what 1.21.11's
// own blocks stand on). 26.x has none, so its jar is unchanged.
layout.projectDirectory.dir("src/mc/$mc/resources").let { dir ->
    if (dir.asFile.isDirectory) sourceSets.named("main") { resources.srcDir(dir) }
}

// GameTests left out on a version (ADR 0158 D8; B1395): src/mc/<mc>/gametest-left-out.properties names each reason
// (`reason.<KEY> = why`), each test it leaves out (`<TestClass>.<method> = <KEY>`; the test says
// `manualOnly = LeftOut.<KEY>` in its @GameTest) and each test class that cannot compile on that version
// (`class.<TestClass> = <KEY>`: its source and its entrypoint are left out of the gametest mod). The build generates
// LeftOut with every key any version names, true where this version's list has it, so a version without a list (26.x)
// runs every test as before, and refuses lists that do not match the tests' annotations: the lists stay the one place
// that says what is left out and why.
// NeoForge's lists (src/loader/neoforge/gametest-left-out.properties and src/loader/neoforge/mc/<mc>/, ADR 0159 D4; B1410)
// are read as another version's: their keys are constants here, false on Fabric, and their entries must match the tests'
// annotations too.
fun loadLeftOut(file: File): Properties = Properties().also { it.load(StringReader(file.readText())) }
val versionLeftOutLists: List<File> = layout.projectDirectory.dir("src/mc").asFile.listFiles().orEmpty()
    .map { it.resolve("gametest-left-out.properties") }.filter { it.isFile }
val leftOutLists: List<File> = (versionLeftOutLists + layout.projectDirectory.file("src/loader/neoforge/gametest-left-out.properties").asFile +
    layout.projectDirectory.dir("src/loader/neoforge/mc").asFile.listFiles().orEmpty().map { it.resolve("gametest-left-out.properties") })
    .filter { it.isFile }.sortedBy { it.path }
val leftOutClasses: Set<String> = versionLeftOutLists.filter { it.parentFile.name == mc }.flatMap { file ->
    loadLeftOut(file).stringPropertyNames().filter { it.startsWith("class.") }.map { it.removePrefix("class.") }
}.toSortedSet()
val leftOutDir = layout.buildDirectory.dir("generated/sources/leftOut/java")
val generateLeftOut = tasks.register("generateLeftOut") {
    val lists = leftOutLists
    val classes = leftOutClasses
    val sources = fileTree("src/gametest/java") { include("**/*.java") }
    val overlaySources = fileTree("src/mc/$mc/gametest") { include("**/*.java") }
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
        var thisVersion = Properties()
        for (file in lists) {
            val list = load(file)
            if (file.parentFile.name == selected && file.parentFile.parentFile.name == "mc" && file.parentFile.parentFile.parentFile.name == "src") thisVersion = list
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
        // Every `manualOnly = LeftOut.<KEY>` in the shared GameTests, by class and method, and each class's tests.
        val annotated = sortedMapOf<String, String>()
        val testsByClass = mutableMapOf<String, Int>()
        val pattern = Regex("""@GameTest\(([^)]*)\)\s*(?:(?:@\w+(?:\([^)]*\))?|//[^\n]*)\s*)*(?:(?:public|protected|private|static|final)\s+)*void\s+(\w+)""")
        val keyPattern = Regex("""manualOnly\s*=\s*LeftOut\.(\w+)""")
        // A class's tests count its superclass's in the overlay too (the light tests' seam, B1395).
        val superclasses = mutableMapOf<String, String>()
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
            "The left-out lists (src/mc/*/gametest-left-out.properties) and the tests' `manualOnly = LeftOut.<KEY>` differ: " +
                "only listed ${listed - annotated.keys}, only annotated ${annotated - listed.keys}"
        }
        for (name in classes) require(name in testsByClass) { "the left-out list of $selected names class.$name, which is not a GameTest source" }
        val keys = thisVersion.stringPropertyNames().filter { it.startsWith("reason.") }.map { it.removePrefix("reason.") }.toSet()
        val constants = reasons.entries.joinToString("\n\n") { (name, why) ->
            "    /** ${why.replace("*/", "* /")} */\n    static final boolean $name = ${name in keys};"
        }
        val out = outDir.get().file("dev/mcsupermods/runtime/gametest/LeftOut.java").asFile
        out.parentFile.mkdirs()
        out.writeText(
            "package dev.mcsupermods.runtime.gametest;\n\n" +
                "/** Generated by engine-mod/build.gradle.kts from src/mc/<version>/gametest-left-out.properties for Minecraft $selected. */\n" +
                "final class LeftOut {\n    private LeftOut() {}\n\n$constants\n}\n",
        )
        val methods = thisVersion.stringPropertyNames().count { !it.startsWith("reason.") && !it.startsWith("class.") }
        val count = methods + classes.sumOf { testsByClass.getValue(it) + (superclasses[it]?.let { up -> testsByClass[up] } ?: 0) }
        logger.lifecycle("GameTests left out on Minecraft $selected: $count" + if (count == 0) "" else " (${keys.sorted().joinToString()})")
    }
}
sourceSets.named("gametest") {
    java.srcDir(files(leftOutDir).builtBy(generateLeftOut))
    java.exclude(leftOutClasses.map { "dev/mcsupermods/runtime/gametest/$it.java" })
}
tasks.named<ProcessResources>("processGametestResources") {
    val entrypoints = leftOutClasses.map { "\"dev.mcsupermods.runtime.gametest.$it\"" }.toSet()
    inputs.property("leftOutClasses", entrypoints.sorted())
    // The left-out classes' entrypoints out of the gametest mod; the line before keeps its comma, so a left-out class
    // is never the last of its list (the build fails on the JSON otherwise, when Loader reads it).
    filesMatching("fabric.mod.json") {
        filter { line -> if (line.trim().trimEnd(',') in entrypoints) null else line }
    }
}

tasks.withType<JavaCompile>().configureEach {
    options.release = javaRelease
    options.encoding = "UTF-8"
}

java {
    withSourcesJar()
    sourceCompatibility = JavaVersion.toVersion(javaRelease)
    targetCompatibility = JavaVersion.toVersion(javaRelease)
}

// The game runs on the Java its jar is compiled for (ADR 0158 D8; B1395): when that is not the Java running Gradle
// (Java 21 for 1.21.11 under the JDK 25 build), runClient, runServer, runGameTest and runClientGameTest start the
// game on a Java toolchain of that version, which Gradle finds among the installed JDKs (CI passes setup-java's with
// -Porg.gradle.java.installations.fromEnv=JAVA_HOME_21_X64; locally -Porg.gradle.java.installations.paths=<jdk>).
// On 26.x the build's own Java 25 runs the game as before.
if (javaRelease != JavaVersion.current().majorVersion.toInt()) {
    val gameJava = javaToolchains.launcherFor { languageVersion = JavaLanguageVersion.of(javaRelease) }
    tasks.withType<JavaExec>().configureEach {
        if (name.startsWith("run")) {
            javaLauncher = gameJava
        }
    }
}
