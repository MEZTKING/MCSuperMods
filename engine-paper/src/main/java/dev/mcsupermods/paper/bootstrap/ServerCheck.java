package dev.mcsupermods.paper.bootstrap;

import java.util.Optional;
import java.util.OptionalInt;

/**
 * Whether this server can run the plugin (ADR 0134 D8): Paper or a server built on Paper, not Folia, at the index's
 * {@code minBuild} or newer. A server that cannot gets one plain line and the plugin does nothing. A build number the
 * server does not report (a build of one's own) is not refused.
 */
public final class ServerCheck {
    /** Folia's brand id (Paper's API names only Paper's own). */
    public static final String FOLIA = "papermc:folia";

    private ServerCheck() {}

    /**
     * The refusal line, or empty when the plugin may run.
     *
     * @param mod            the mod id, for the line
     * @param brand          the server's brand id ({@code papermc:paper})
     * @param brandName      the server's brand name, for the line
     * @param paperCompatible whether the brand says it is compatible with Paper
     * @param build          the server's build number, if it reports one
     * @param minBuild       the index's oldest build
     */
    public static Optional<String> refusal(String mod, String brand, String brandName, boolean paperCompatible, OptionalInt build,
            int minBuild) {
        String head = MsmLog.PREFIX + " " + mod + ": ";
        if (FOLIA.equals(brand)) {
            return Optional.of(head + "this server runs Folia, which MCSuperMods' Paper plugins do not support, so this plugin does "
                    + "nothing. Run it on Paper or a server built on Paper that is not Folia.");
        }
        if (!paperCompatible) {
            return Optional.of(head + "this server (" + brandName + ") is not Paper or built on Paper, so this plugin does nothing. "
                    + "Run it on Paper.");
        }
        if (build.isPresent() && build.getAsInt() < minBuild) {
            return Optional.of(head + "this server is Paper build " + build.getAsInt() + ", older than build " + minBuild
                    + " this plugin was made for, so it does nothing. Update Paper to build " + minBuild + " or newer.");
        }
        return Optional.empty();
    }
}
