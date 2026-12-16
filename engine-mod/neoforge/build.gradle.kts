import java.io.StringReader
import java.util.Properties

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
    // neoforge.mods.toml (its range from geckolib_version, the same release as the Fabric build's). Every version with a
    // NeoForge build names one; check-deps check 6 holds it equal to the target's NeoForge facts.
    val geckolibId = fact("neoforge_geckolib_modrinth_version_id")
    require(geckolibId.isNotBlank()) { "versions/$mc.properties has no neoforge_geckolib_modrinth_version_id" }
    compileOnly("maven.modrinth:geckolib:$geckolibId")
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
}

tasks.withType<JavaCompile>().configureEach {
    options.release = javaRelease
    options.encoding = "UTF-8"
}

java {
    sourceCompatibility = JavaVersion.toVersion(javaRelease)
    targetCompatibility = JavaVersion.toVersion(javaRelease)
}
