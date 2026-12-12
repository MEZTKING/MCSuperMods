package dev.mcsupermods.changedjarprobe;

import net.fabricmc.api.ModInitializer;

/**
 * The B1341 probe mod's own class (MSM's own code, no Minecraft class named): its entry point sets a system property
 * that {@code ChangedJarProbeTest} reads, so a run shows that the class, copied into a changed jar as stored, was
 * loaded and run. Compiled by {@code fixtures/changed-jar-probe/probe.ts} against Fabric Loader alone.
 */
public final class ProbeInit implements ModInitializer {
    /** Set to {@code ran} by {@link #onInitialize}. */
    public static final String INIT_PROPERTY = "msm.changed_jar_probe.init";

    @Override
    public void onInitialize() {
        System.setProperty(INIT_PROPERTY, "ran");
    }
}
