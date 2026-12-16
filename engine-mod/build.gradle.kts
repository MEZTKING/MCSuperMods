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
loomExtension.runs.named("gameTest") {
    vmArg("-Dfabric.addMods=${simParity.dir("mod/mc-$mc").asFile.absolutePath}")
    property("msm.sim.parity.scenarios", simParity.file("scenarios.json").asFile.absolutePath)
    if (providers.gradleProperty("updateSimParity").isPresent) {
        property("msm.sim.parity.update", "true")
    }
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
    // "suggests" names GeckoLib only for a version with a GeckoLib build (the 26.3 output is unchanged).
    val geckolibVersion = fact("geckolib_version")
    val geckolibSuggests = if (geckolibVersion.isBlank()) "" else "    \"geckolib\": \">=$geckolibVersion\""
    val minecraftDependency = fact("minecraft_dependency")
    // `depends.java`: the Java the jar is compiled for (>=25 on 26.x, >=21 on 1.21.11; ADR 0158 D8).
    val release = javaRelease
    inputs.property("version", version)
    inputs.property("geckolibSuggests", geckolibSuggests)
    inputs.property("minecraftDependency", minecraftDependency)
    inputs.property("javaRelease", release)
    filesMatching("fabric.mod.json") {
        expand(
            "version" to version,
            "geckolib_suggests" to geckolibSuggests,
            "minecraft_dependency" to minecraftDependency,
            "java_release" to release,
        )
    }
    // The Mixin configs' `compatibilityLevel` is the jar's Java (JAVA_25 on 26.x, JAVA_21 on 1.21.11): Mixin refuses a
    // level above the Java it runs on (ADR 0158 D8).
    filesMatching(listOf("msm_runtime.mixins.json", "msm_runtime.client.mixins.json")) {
        expand("java_release" to release)
    }
}

// Version overlays (ADR 0038 D2): src/mc/<mc>/java joins the main source set and src/mc/<mc>/gametest the
// gametest source set. They hold only the seams (one implementation per version of each, same class name);
// the shared code never names a class that exists in one version only.
for ((sourceSet, overlay) in listOf("main" to "java", "gametest" to "gametest")) {
    val dir = layout.projectDirectory.dir("src/mc/$mc/$overlay")
    require(dir.asFile.isDirectory) { "No engine-mod/src/mc/$mc/$overlay: every version provides its seams" }
    sourceSets.named(sourceSet) { java.srcDir(dir) }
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
