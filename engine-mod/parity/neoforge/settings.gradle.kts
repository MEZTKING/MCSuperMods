// The NeoForge build of the parity GameTests (ADR 0159 D4; B1413): the same tests as the Fabric parity build
// (engine-mod/parity), run from engine-mod with `./gradlew -p parity/neoforge build -Pmc=<version>`. `-Pmc` (default:
// ../../gradle.properties default_mc) selects ../../versions/<version>.properties, whose `moddev_version` names
// ModDevGradle here and whose `neoforge_version` the build script reads; a version without NeoForge (both blank) is
// refused.
pluginManagement {
    repositories {
        maven {
            name = "NeoForged"
            url = uri("https://maven.neoforged.net/releases")
        }
        gradlePluginPortal()
        mavenCentral()
    }
    fun load(path: String): java.util.Properties {
        require(settingsDir.resolve(path).isFile) { "No engine-mod/parity/neoforge/$path" }
        return java.util.Properties().also {
            it.load(java.io.StringReader(providers.fileContents(layout.rootDirectory.file(path)).asText.get()))
        }
    }
    val mc: String = providers.gradleProperty("mc").orNull
        ?: load("../../gradle.properties").getProperty("default_mc")?.trim()
        ?: error("../../gradle.properties has no default_mc")
    require(settingsDir.resolve("../../versions/$mc.properties").isFile) { "No engine-mod/versions/$mc.properties for -Pmc=$mc" }
    val moddev: String = load("../../versions/$mc.properties").getProperty("moddev_version")?.trim()?.ifBlank { null }
        ?: error("versions/$mc.properties has no moddev_version: NeoForge has no build for Minecraft $mc in the runtime yet")
    plugins {
        id("net.neoforged.moddev") version moddev
    }
}

rootProject.name = "msm_parity_tests_neoforge"
