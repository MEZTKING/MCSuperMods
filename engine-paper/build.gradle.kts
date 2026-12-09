import java.io.StringReader
import java.util.Properties

// msm_paper (ADR 0134): MSM's Paper server runtime, written against Paper's published API only (D3).
plugins {
    java
}

// `-Pmc=<version>` (default: gradle.properties default_mc) reads the Paper facts from
// versions/<version>.properties, as engine-mod does (ADR 0038 D1).
val mc: String = providers.gradleProperty("mc").orNull ?: providers.gradleProperty("default_mc").get()

val versionFacts: Properties = run {
    val file = layout.projectDirectory.file("versions/$mc.properties")
    require(file.asFile.isFile) { "No engine-paper/versions/$mc.properties for -Pmc=$mc (PaperMC builds released versions only)" }
    Properties().also { it.load(StringReader(providers.fileContents(file).asText.get())) }
}

/** A fact of the selected version; none may be blank. */
fun fact(name: String): String =
    versionFacts.getProperty(name)?.trim()?.ifBlank { null } ?: error("engine-paper/versions/$mc.properties has no $name")

val paperApi: String = fact("paper_api")
val paperApiVersion: String = fact("paper_api_version")
// The API artefact names the server build it came with (B780 P2): keep paper_build and paper_api in step.
require(paperApi.endsWith(".build.${fact("paper_build")}-stable")) {
    "engine-paper/versions/$mc.properties: paper_api=$paperApi does not name paper_build=${fact("paper_build")}"
}
// MockBukkit lags Paper's newest build (B780 P7); a version may pin the tests' API to a build it supports.
val testPaperApi: String = versionFacts.getProperty("test_paper_api")?.trim()?.ifBlank { null } ?: paperApi

// msm_paper-<mod_version>+mc<mc>.jar (ADR 0134, "Rules the briefs kept"; never a name beginning msm_runtime).
version = providers.gradleProperty("mod_version").get() + "+mc$mc"
group = providers.gradleProperty("maven_group").get()

base {
    archivesName = providers.gradleProperty("archives_base_name").get()
}

java {
    toolchain.languageVersion = JavaLanguageVersion.of(25)
}

repositories {
    // PaperMC's repository first (it also proxies Maven Central; Central answered 429 once in B780), then Central.
    maven {
        name = "PaperMC"
        url = uri("https://repo.papermc.io/repository/maven-public/")
    }
    mavenCentral()
}

// Rhino (ADR 0144 D3, D7): the script host compiles and tests against it, but the runtime jar never contains it.
// The exporter adds the staged rhino jar's entries only to a plugin jar that carries a rule script.
val rhinoVersion: String = providers.gradleProperty("rhino_version").get()
val rhinoArtefact: Configuration = configurations.create("rhinoArtefact") {
    isCanBeConsumed = false
    isCanBeResolved = true
    isTransitive = false
}

dependencies {
    // Paper's published API, compile-only: never shaded, never shipped (ADR 0134 D3, D9).
    compileOnly("io.papermc.paper:paper-api:$paperApi")

    // The plain java plugin puts no dependency into the jar: Rhino stays out of msm_paper-<version>.jar (D7).
    implementation("org.mozilla:rhino:$rhinoVersion")
    rhinoArtefact("org.mozilla:rhino:$rhinoVersion")

    testImplementation("io.papermc.paper:paper-api:$testPaperApi")
    testImplementation("org.mockbukkit.mockbukkit:${fact("mockbukkit_module")}:${fact("mockbukkit_version")}")
    testImplementation(platform("org.junit:junit-bom:${providers.gradleProperty("junit_version").get()}"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    options.release = 25
}

// The runtime jar has no paper-plugin.yml: the exporter writes it (B786), with api-version from the target's facts.
tasks.processResources {
    includeEmptyDirs = false
}

tasks.jar {
    includeEmptyDirs = false
}

/**
 * build/libs/rhino-<version>.jar (ADR 0144 A7), staged by the app beside the runtime jar: Rhino's own entries
 * without its META-INF/MANIFEST.MF and module-info.class (an exported plugin jar has its own manifest and is no
 * module), plus the MPL-2.0 text Rhino's jar lacks, at META-INF/licenses/rhino-LICENSE.txt (ADR 0134 D9). A Zip task,
 * not a Jar task, so no manifest is written; the same bytes on every build.
 */
val rhinoJar = tasks.register<Zip>("rhinoJar") {
    group = "build"
    description = "Writes the staged Rhino jar: Rhino's classes and its licence text (ADR 0144 A7)."
    archiveFileName = "rhino-$rhinoVersion.jar"
    destinationDirectory = layout.buildDirectory.dir("libs")
    from(zipTree(rhinoArtefact.elements.map { it.single() })) {
        exclude("META-INF/MANIFEST.MF", "module-info.class")
    }
    from(layout.projectDirectory.file("licenses/rhino-LICENSE.txt")) {
        into("META-INF/licenses")
    }
    includeEmptyDirs = false
    isPreserveFileTimestamps = false
    isReproducibleFileOrder = true
}

tasks.assemble { dependsOn(rhinoJar) }

tasks.test {
    // The tests read the staged Rhino jar (RhinoJarTest) and the files other packages own by their paths.
    // The runtime jar too (it must hold no Rhino), and the compiled classes (HostUnderAPluginLoaderTest loads the host
    // the way a server's plugin loader does).
    dependsOn(rhinoJar, tasks.jar)
    systemProperty("msm.rhino.jar", layout.buildDirectory.file("libs/rhino-$rhinoVersion.jar").get().asFile.path)
    systemProperty("msm.rhino.version", rhinoVersion)
    systemProperty("msm.runtime.jar", tasks.jar.flatMap { it.archiveFile }.get().asFile.path)
    systemProperty("msm.main.classes", sourceSets.main.get().java.destinationDirectory.get().asFile.path)
    useJUnitPlatform()
    maxHeapSize = "768m"
    testLogging {
        events("failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }
}

/**
 * The API-only rule (ADR 0134 D3 and its rules): no source file may name a server-internal
 * package. The compiler would also fail (those classes are not on the classpath), but with a message about a
 * missing package; this check says why, before compiling.
 */
abstract class CheckPaperApiOnly : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val sources: ConfigurableFileCollection

    @get:Internal
    abstract val root: DirectoryProperty

    @get:OutputFile
    abstract val marker: RegularFileProperty

    @TaskAction
    fun check() {
        // net.minecraft (Mojang's game), org.bukkit.craftbukkit (the server's Bukkit side), ca.spottedleaf (Paper's
        // server internals) and Mojang's other libraries; com.mojang.brigadier is part of the published API and stays allowed.
        val internal = Regex(
            """\b(net\.minecraft|org\.bukkit\.craftbukkit|ca\.spottedleaf|com\.mojang\.(?!brigadier\b)[a-z]+)\.""",
        )
        val rootDir = root.get().asFile
        val found = mutableListOf<String>()
        for (file in sources.files.sortedBy { it.path }) {
            var inBlockComment = false
            file.readLines().forEachIndexed { index, raw ->
                val line = raw.trim()
                if (inBlockComment) {
                    if (line.contains("*/")) inBlockComment = false
                    return@forEachIndexed
                }
                if (line.startsWith("/*")) {
                    if (!line.contains("*/")) inBlockComment = true
                    return@forEachIndexed
                }
                if (line.startsWith("//") || line.startsWith("*")) return@forEachIndexed
                val code = line.substringBefore("//")
                if (internal.containsMatchIn(code)) {
                    found += "${file.relativeTo(rootDir).invariantSeparatorsPath}:${index + 1}: $line"
                }
            }
        }
        if (found.isNotEmpty()) {
            throw GradleException(
                "engine-paper uses Paper's published API only (ADR 0134 D3). These lines name a server-internal package " +
                    "(net.minecraft, org.bukkit.craftbukkit or another server-only package); use the API instead:\n  " +
                    found.joinToString("\n  "),
            )
        }
        marker.get().asFile.writeText("ok\n")
    }
}

val checkPaperApiOnly = tasks.register<CheckPaperApiOnly>("checkPaperApiOnly") {
    group = "verification"
    description = "Fails when a source file names a server-internal package (ADR 0134 D3)."
    sources.from(fileTree("src") { include("**/*.java") })
    root = layout.projectDirectory
    marker = layout.buildDirectory.file("checkPaperApiOnly/ok")
}

tasks.compileJava { dependsOn(checkPaperApiOnly) }
tasks.compileTestJava { dependsOn(checkPaperApiOnly) }
tasks.check { dependsOn(checkPaperApiOnly) }
