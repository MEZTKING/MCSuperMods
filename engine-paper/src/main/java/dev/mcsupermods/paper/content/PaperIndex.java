package dev.mcsupermods.paper.content;

import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * The jar's own {@code msm/paper/index.json} (format 2, ADR 0144 D5; format 1 was agreed between B783 and B786 and is
 * still read; the shared fixture is {@code engine-paper/src/test/resources/index-sample.json}): what the Paper runtime
 * registers at bootstrap and which rule scripts its script host loads. Keys are written sorted by the exporter; every
 * object is closed.
 *
 * <pre>{@code
 * {
 *   "commands": [ { "aliases": [..], "arguments": [ { "max"?, "min"?, "name", "optional"?, "type" } ],
 *                   "label", "namespace", "permission",
 *                   "runs": { "function": "<ns>:<path>" } | { "signal": "<ns>:<path>" }
 *                         | { "event": { "actions": [ { "type": .., .. }, .. ], "id": "<ns>:<path>" } } } ],
 *   "format": 2,
 *   "games": ["msm/<ns>/paper/<path>.json", ...],
 *   "minBuild": <the Paper build the jar was made for>,
 *   "mod": "<mod id>",
 *   "namespaces": ["<ns>", ...],
 *   "pack": "<folder of the data pack in the jar>",
 *   "scripts": ["msm/<ns>/script/<path>.js", ...]
 * }
 * }</pre>
 *
 * <p>{@code scripts} is absent when the jar has none; {@code runs.event} and {@code scripts} are format 2's, a format 1
 * file has neither. A command that runs an event is kept apart from the others ({@link #eventCommands}), so
 * {@link #commands} holds what it held in format 1.
 *
 * @param format        1 or 2, as the file says
 * @param mod           the mod id, which is also the plugin's {@code name}
 * @param pack          the folder at the jar's root that holds the data pack ({@code pack.mcmeta}, {@code data/})
 * @param minBuild      the oldest Paper build the jar runs on (the target's pinned build)
 * @param namespaces    the mod's namespaces
 * @param commands      the commands that run a function or fire a signal, in the exporter's order
 * @param games         the games' Paper settings files in the jar (read by B784)
 * @param eventCommands the commands that run their own event (ADR 0144 D5), in the exporter's order
 * @param scripts       the rule scripts in the jar, in the exporter's (path) order
 */
public record PaperIndex(int format, String mod, String pack, int minBuild, List<String> namespaces, List<Command> commands,
        List<String> games, List<EventCommand> eventCommands, List<String> scripts) {
    /** The index's path inside the jar. */
    public static final String PATH = "msm/paper/index.json";

    /** The newest format this runtime reads. */
    public static final int FORMAT = 2;

    /** The oldest format this runtime still reads: no {@code scripts}, no {@code runs.event}. */
    public static final int OLDEST_FORMAT = 1;

    public PaperIndex {
        namespaces = List.copyOf(namespaces);
        commands = List.copyOf(commands);
        games = List.copyOf(games);
        eventCommands = List.copyOf(eventCommands);
        scripts = List.copyOf(scripts);
    }

    /** An index with no event commands and no scripts: all a format 1 file can say. */
    public PaperIndex(int format, String mod, String pack, int minBuild, List<String> namespaces, List<Command> commands,
            List<String> games) {
        this(format, mod, pack, minBuild, namespaces, commands, games, List.of(), List.of());
    }

    /** Every command the runtime registers: {@link #commands}, then {@link #eventCommands}. */
    public List<Entry> entries() {
        List<Entry> out = new ArrayList<>(commands.size() + eventCommands.size());
        out.addAll(commands);
        out.addAll(eventCommands);
        return out;
    }

    /** The commands that run a function. */
    public List<Command> functionCommands() {
        return commands.stream().filter(c -> c.runs() instanceof Runs.Function).toList();
    }

    /** The commands that fire a signal (the function bridge, ADR 0115 D5). */
    public List<Command> signalCommands() {
        return commands.stream().filter(c -> c.runs() instanceof Runs.Signal).toList();
    }

    /**
     * What every command of the index has, whatever it runs: its literals, its permission level and its arguments
     * ({@link Command} and {@link EventCommand}).
     */
    public sealed interface Entry permits Command, EventCommand {
        String label();

        List<String> aliases();

        String namespace();

        int permission();

        List<Argument> arguments();

        /**
         * The command's id as the script event {@code command} names it. The index does not carry the id of the
         * {@code msm:command} a command came from (only a signal command's), so it is {@code <namespace>:<label>}:
         * the definition's id whenever the command is named after its element, as the app names them.
         */
        default String commandId() {
            return namespace() + ":" + label();
        }

        /** The label, then the aliases: every literal that runs this command. */
        default List<String> literals() {
            List<String> out = new ArrayList<>(aliases().size() + 1);
            out.add(label());
            out.addAll(aliases());
            return out;
        }

        /** The index of the last required argument, or -1. */
        default int lastRequired() {
            int last = -1;
            for (int i = 0; i < arguments().size(); i++) {
                if (!arguments().get(i).optional()) {
                    last = i;
                }
            }
            return last;
        }
    }

    /**
     * One command.
     *
     * @param label      the literal, without the slash
     * @param aliases    other literals that run the same command (at most 4)
     * @param namespace  the namespace of the {@code msm:command} it came from
     * @param permission the permission level 0..4 of the {@code msm:command}; above 0 an explicit check (Paper has no
     *                   permission level for a source, B780 P8)
     * @param arguments  in order; optional ones only at the end (at most 8)
     * @param runs       what it does
     */
    public record Command(String label, List<String> aliases, String namespace, int permission, List<Argument> arguments,
            Runs runs) implements Entry {
        public Command {
            aliases = List.copyOf(aliases);
            arguments = List.copyOf(arguments);
        }

        /** A signal command names the {@code msm:command} it came from; any other is {@code <namespace>:<label>}. */
        @Override
        public String commandId() {
            return runs instanceof Runs.Signal signal ? signal.id() : Entry.super.commandId();
        }
    }

    /**
     * One command that runs its own event (ADR 0144 D5): the fields of a {@link Command}, with the event in place of
     * {@code runs}.
     *
     * @param event   the event's id, {@code <namespace>:<path>}
     * @param actions the event's actions, copied unchanged from the command's definition; each has a {@code type}
     */
    public record EventCommand(String label, List<String> aliases, String namespace, int permission, List<Argument> arguments,
            String event, List<JsonObject> actions) implements Entry {
        public EventCommand {
            aliases = List.copyOf(aliases);
            arguments = List.copyOf(arguments);
            actions = actions.stream().map(JsonObject::deepCopy).toList();
        }

        /** The actions, each a copy the caller may keep. */
        @Override
        public List<JsonObject> actions() {
            return actions.stream().map(JsonObject::deepCopy).toList();
        }
    }

    /** One argument; its value reaches the function as the macro {@code $(name)}. */
    public record Argument(String name, ArgumentKind type, Optional<Double> min, Optional<Double> max, boolean optional) {}

    /** What a command of {@link #commands} does when it runs (a command that runs an event is an {@link EventCommand}). */
    public sealed interface Runs {
        /** Runs the function {@code id} as and at the source, the arguments as macro values. */
        record Function(String id) implements Runs {}

        /** Fires a Rules signal: {@code id} is the {@code msm:command} the signal command came from. */
        record Signal(String id) implements Runs {}
    }
}
