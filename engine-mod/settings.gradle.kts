// `-Pmc=<version>` (default: gradle.properties default_mc) selects versions/<version>.properties (ADR 0038 D1).
// Here only the Loom plugin is read from it: `loom_version` and `loom_plugin`, the non-remapping
// `net.fabricmc.fabric-loom` for 26.x or the remapping `net.fabricmc.fabric-loom-remap` for an obfuscated jar such
// as 1.21.11's (ADR 0158 D8, A7); build.gradle.kts reads the rest. A Kotlin `plugins {}` block cannot take a
// variable plugin id, so Loom's jar goes on the settings classpath (both ids are in it) and the chosen id is applied
// to the project before its build script runs; build.gradle.kts reaches Loom's extension by type.
buildscript {
    repositories {
        maven {
            name = "Fabric"
            url = uri("https://maven.fabricmc.net/")
        }
        mavenCentral()
        gradlePluginPortal()
    }
    val mc: String = providers.gradleProperty("mc").orNull ?: providers.gradleProperty("default_mc").get()
    require(settingsDir.resolve("versions/$mc.properties").isFile) { "No engine-mod/versions/$mc.properties for -Pmc=$mc" }
    val versionFacts = java.util.Properties()
    versionFacts.load(java.io.StringReader(providers.fileContents(layout.rootDirectory.file("versions/$mc.properties")).asText.get()))
    val loomVersion: String =
        versionFacts.getProperty("loom_version")?.trim()?.ifBlank { null } ?: error("versions/$mc.properties has no loom_version")
    dependencies {
        classpath("net.fabricmc:fabric-loom:$loomVersion")
    }
}

val loomPlugin: String = run {
    val mc: String = providers.gradleProperty("mc").orNull ?: providers.gradleProperty("default_mc").get()
    val versionFacts = java.util.Properties()
    versionFacts.load(java.io.StringReader(providers.fileContents(layout.rootDirectory.file("versions/$mc.properties")).asText.get()))
    val plugin = versionFacts.getProperty("loom_plugin")?.trim()?.ifBlank { null } ?: error("versions/$mc.properties has no loom_plugin")
    require(plugin == "net.fabricmc.fabric-loom" || plugin == "net.fabricmc.fabric-loom-remap") {
        "versions/$mc.properties: loom_plugin $plugin is neither net.fabricmc.fabric-loom nor net.fabricmc.fabric-loom-remap"
    }
    plugin
}
gradle.beforeProject { pluginManager.apply(loomPlugin) }

rootProject.name = "msm_runtime"
