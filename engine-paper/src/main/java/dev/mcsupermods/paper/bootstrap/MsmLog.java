package dev.mcsupermods.paper.bootstrap;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import net.kyori.adventure.text.logger.slf4j.ComponentLogger;

/**
 * The runtime's log: every line begins {@code [msm_paper]} and names the plugin; errors are words, never a stack trace
 * alone. Errors and warnings are logged once per server run, so a {@code /minecraft:reload} does not repeat them.
 */
public final class MsmLog {
    /** The prefix of every log line the runtime writes (docs/PLAN-paper.md section 3). */
    public static final String PREFIX = "[msm_paper]";

    private final ComponentLogger logger;
    private final String plugin;
    private final Set<String> logged = ConcurrentHashMap.newKeySet();

    public MsmLog(ComponentLogger logger, String plugin) {
        this.logger = logger;
        this.plugin = plugin;
    }

    public String plugin() {
        return plugin;
    }

    /** {@code [msm_paper] <plugin>: <message>}. */
    public String line(String message) {
        return PREFIX + " " + plugin + ": " + message;
    }

    public void info(String message) {
        logger.info(line(message));
    }

    /** A line written as given (it already begins with the prefix). */
    public void infoRaw(String line) {
        logger.info(line);
    }

    public void errorRaw(String line) {
        logger.error(line);
    }

    /** An error, once per server run. */
    public void error(String message) {
        if (logged.add("E" + message)) {
            logger.error(line(message));
        }
    }

    /** A warning, once per server run. */
    public void warn(String message) {
        if (logged.add("W" + message)) {
            logger.warn(line(message));
        }
    }

    /** The words of an exception: its message, or its class when it has none. */
    public static String words(Throwable e) {
        String message = e.getMessage();
        return message == null || message.isBlank() ? e.getClass().getSimpleName() : message;
    }
}
