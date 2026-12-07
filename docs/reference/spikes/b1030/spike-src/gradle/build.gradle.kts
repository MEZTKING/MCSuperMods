// B1030 spike: a slimmed local copy of engine-mod/parity/build.gradle.kts (the spike GameTest and the
// WorldgenLevels seam and the play probe). Run from a scratch copy of engine-mod (see the spike README); never part of the repo build.
import java.io.StringReader
import java.util.Properties

plugins {
    id("net.fabricmc.fabric-loom")
}

fun loadProperties(path: String): Properties {
    val file = layout.projectDirectory.file(path)
    return Properties().also { it.load(StringReader(providers.fileContents(file).asText.get())) }
}
val mc: String = providers.gradleProperty("mc").orNull
    ?: loadProperties("../gradle.properties").getProperty("default_mc")!!.trim()
val versionFacts: Properties = loadProperties("../versions/$mc.properties")
fun fact(name: String): String = versionFacts.getProperty(name)!!.trim()

version = "0.0.0+mc$mc"
group = "dev.mcsupermods"
base { archivesName = "msm_b1030_spike" }

dependencies {
    minecraft("com.mojang:minecraft:${fact("minecraft_version")}")
    implementation("net.fabricmc:fabric-loader:${fact("loader_version")}")
    implementation("net.fabricmc.fabric-api:fabric-api:${fact("fabric_api_version")}")
}

tasks.processResources {
    val version = project.version
    val minecraftDependency = fact("minecraft_dependency")
    inputs.property("version", version)
    inputs.property("minecraftDependency", minecraftDependency)
    filesMatching("fabric.mod.json") { expand("version" to version, "minecraft" to minecraftDependency) }
}

sourceSets.main { java.srcDir(layout.projectDirectory.dir("src/mc/$mc/java")) }

tasks.withType<JavaCompile>().configureEach {
    options.release = 25
    options.encoding = "UTF-8"
}
java {
    sourceCompatibility = JavaVersion.VERSION_25
    targetCompatibility = JavaVersion.VERSION_25
}
