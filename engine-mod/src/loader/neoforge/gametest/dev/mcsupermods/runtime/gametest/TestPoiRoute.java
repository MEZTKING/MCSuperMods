package dev.mcsupermods.runtime.gametest;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1410), NeoForge on every version: the route by which {@code PoiTypes} (the
 * runtime's seam) registers a profession's point of interest, NeoForge's registry (B1408).
 */
final class TestPoiRoute {
    private TestPoiRoute() {}

    static String route() {
        return "NeoForge's point of interest registry";
    }
}
