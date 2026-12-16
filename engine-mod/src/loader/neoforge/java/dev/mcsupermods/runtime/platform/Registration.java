package dev.mcsupermods.runtime.platform;

/**
 * Loader seam Registration (ADR 0159 D2 as found by B1400, S3; B1408), NeoForge: the registry is frozen in the
 * {@code @Mod} constructor, so the runtime's one pass of registry writes runs once, at NeoForge's first
 * {@code RegisterEvent}, where every registry takes entries for the whole registration phase ({@link ModEvents}).
 */
public final class Registration {
    private Registration() {}

    /** Keeps {@code pass}, every registry write of the runtime in one go, for the first {@code RegisterEvent}. */
    public static void pass(Runnable pass) {
        ModEvents.pass(pass);
    }
}
