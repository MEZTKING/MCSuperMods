plugins {
    java
    id("net.neoforged.moddev") version "2.0.150"
}
val neoVersion: String = providers.gradleProperty("neo_version").get()
java.toolchain.languageVersion = JavaLanguageVersion.of(25)
repositories { mavenCentral() }
neoForge {
    version = neoVersion
    runs {
        create("server") { server(); programArgument("--nogui"); gameDirectory = file("run-server") }
        create("gameTestServer") { type = "gameTestServer"; gameDirectory = file("run-gt") }
        create("client") { client(); gameDirectory = file("run-client") }
    }
    mods { create("msmspike") { sourceSet(sourceSets.main.get()) } }
}
tasks.register("printCp") {
    val cp = sourceSets.main.get().compileClasspath
    doLast { file("build/cp.txt").writeText(cp.files.joinToString(":")) }
}

dependencies {
    implementation("org.mozilla:rhino:1.9.2")
    jarJar("org.mozilla:rhino:1.9.2")
}
