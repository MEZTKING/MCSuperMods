package dev.mcsupermods.runtime.gametest;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1410), Fabric on Minecraft 1.21.11: the route by which {@code PoiTypes} (the
 * runtime's seam) registers a profession's point of interest here (moved from the version's {@code TestCalls}).
 */
final class TestPoiRoute {
    private TestPoiRoute() {}

    static String route() {
        return "Fabric PointOfInterestHelper";
    }
}
