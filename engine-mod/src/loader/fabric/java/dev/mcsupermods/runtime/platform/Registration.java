package dev.mcsupermods.runtime.platform;

/**
 * Loader seam Registration (ADR 0159 D2 as found by B1400, S3), Fabric: when the runtime's one pass of registry writes
 * runs. Fabric keeps every registry open through the mod initialisers, so the pass runs at once, where the runtime
 * calls it, and nothing moves in time.
 */
public final class Registration {
    private Registration() {}

    /** Runs {@code pass}, every registry write of the runtime in one go: on Fabric at once. */
    public static void pass(Runnable pass) {
        pass.run();
    }
}
