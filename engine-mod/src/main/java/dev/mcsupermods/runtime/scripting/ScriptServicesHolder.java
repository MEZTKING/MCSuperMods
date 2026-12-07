package dev.mcsupermods.runtime.scripting;

/** Holds the installed {@link ScriptServices}; reached only through {@link ScriptServices#install} and {@link ScriptServices#get}. */
final class ScriptServicesHolder {
    private static volatile ScriptServices services;

    private ScriptServicesHolder() {}

    static void install(ScriptServices installed) {
        services = installed;
    }

    /** The installed services, or null before {@link #install} (unit tests without a game). */
    static ScriptServices orNull() {
        return services;
    }

    static ScriptServices get() {
        ScriptServices current = services;
        if (current == null) {
            throw new IllegalStateException("ScriptServices are not installed: the mod installs them at initialisation");
        }
        return current;
    }
}
