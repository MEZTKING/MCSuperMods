// Behaviour-parity GameTests (ADR 0033 D5): a separate Gradle build, run from engine-mod with
// `./gradlew -p parity build`. The Loom plugin as engine-mod/settings.gradle.kts chooses it: `-Pmc=<version>`
// (default: ../gradle.properties default_mc) selects ../versions/<version>.properties (ADR 0038 D5), whose
// `loom_version` and `loom_plugin` are read here (ADR 0158 D8, A7); build.gradle.kts reads the rest. A Kotlin
// `plugins {}` block cannot take a variable plugin id, so Loom's jar goes on the settings classpath (both ids are in
// it) and the chosen id is applied to the project before its build script runs.
buildscript {
    repositories {
        maven {
            name = "Fabric"
            url = uri("https://maven.fabricmc.net/")
        }
        mavenCentral()
        gradlePluginPortal()
    }
    fun load(path: String): java.util.Properties {
        require(settingsDir.resolve(path).isFile) { "No engine-mod/parity/$path" }
        return java.util.Properties().also {
            it.load(java.io.StringReader(providers.fileContents(layout.rootDirectory.file(path)).asText.get()))
        }
    }
    val mc: String = providers.gradleProperty("mc").orNull
        ?: load("../gradle.properties").getProperty("default_mc")?.trim()
        ?: error("../gradle.properties has no default_mc")
    val loomVersion: String =
        load("../versions/$mc.properties").getProperty("loom_version")?.trim()?.ifBlank { null }
            ?: error("versions/$mc.properties has no loom_version")
    dependencies {
        classpath("net.fabricmc:fabric-loom:$loomVersion")
    }
}

val loomPlugin: String = run {
    fun load(path: String): java.util.Properties {
        require(settingsDir.resolve(path).isFile) { "No engine-mod/parity/$path" }
        return java.util.Properties().also {
            it.load(java.io.StringReader(providers.fileContents(layout.rootDirectory.file(path)).asText.get()))
        }
    }
    val mc: String = providers.gradleProperty("mc").orNull
        ?: load("../gradle.properties").getProperty("default_mc")?.trim()
        ?: error("../gradle.properties has no default_mc")
    val plugin = load("../versions/$mc.properties").getProperty("loom_plugin")?.trim()?.ifBlank { null }
        ?: error("versions/$mc.properties has no loom_plugin")
    require(plugin == "net.fabricmc.fabric-loom" || plugin == "net.fabricmc.fabric-loom-remap") {
        "versions/$mc.properties: loom_plugin $plugin is neither net.fabricmc.fabric-loom nor net.fabricmc.fabric-loom-remap"
    }
    plugin
}
gradle.beforeProject { pluginManager.apply(loomPlugin) }

rootProject.name = "msm_parity_tests"
