package dev.mcsupermods.paper.content;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * The jar's own {@code msm/paper/index.json} (format 1, agreed between B783 and B786; the shared fixture is
 * {@code engine-paper/src/test/resources/index-sample.json}): what the Paper runtime registers at bootstrap. Keys are
 * written sorted by the exporter; every object is closed.
 *
 * <pre>{@code
 * {
 *   "commands": [ { "aliases": [..], "arguments": [ { "max"?, "min"?, "name", "optional"?, "type" } ],
 *                   "label", "namespace", "permission", "runs": { "function": "<ns>:<path>" } | { "signal": "<ns>:<path>" } } ],
 *   "format": 1,
 *   "games": ["msm/<ns>/paper/<path>.json", ...],
 *   "minBuild": <the Paper build the jar was made for>,
 *   "mod": "<mod id>",
 *   "namespaces": ["<ns>", ...],
 *   "pack": "<folder of the data pack in the jar>"
 * }
 * }</pre>
 *
 * @param format     1
 * @param mod        the mod id, which is also the plugin's {@code name}
 * @param pack       the folder at the jar's root that holds the data pack ({@code pack.mcmeta}, {@code data/})
 * @param minBuild   the oldest Paper build the jar runs on (the target's pinned build)
 * @param namespaces the mod's namespaces
 * @param commands   the commands to register, in the exporter's order
 * @param games      the games' Paper settings files in the jar (read by B784)
 */
public record PaperIndex(int format, String mod, String pack, int minBuild, List<String> namespaces, List<Command> commands,
        List<String> games) {
    /** The index's path inside the jar. */
    public static final String PATH = "msm/paper/index.json";

    /** The only format this runtime reads. */
    public static final int FORMAT = 1;

    public PaperIndex {
        namespaces = List.copyOf(namespaces);
        commands = List.copyOf(commands);
        games = List.copyOf(games);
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
            Runs runs) {
        public Command {
            aliases = List.copyOf(aliases);
            arguments = List.copyOf(arguments);
        }

        /** The label, then the aliases: every literal that runs this command. */
        public List<String> literals() {
            List<String> out = new ArrayList<>(aliases.size() + 1);
            out.add(label);
            out.addAll(aliases);
            return out;
        }

        /** The index of the last required argument, or -1. */
        public int lastRequired() {
            int last = -1;
            for (int i = 0; i < arguments.size(); i++) {
                if (!arguments.get(i).optional()) {
                    last = i;
                }
            }
            return last;
        }
    }

    /** One argument; its value reaches the function as the macro {@code $(name)}. */
    public record Argument(String name, ArgumentKind type, Optional<Double> min, Optional<Double> max, boolean optional) {}

    /** What a command does when it runs. */
    public sealed interface Runs {
        /** Runs the function {@code id} as and at the source, the arguments as macro values. */
        record Function(String id) implements Runs {}

        /** Fires a Rules signal: {@code id} is the {@code msm:command} the signal command came from. */
        record Signal(String id) implements Runs {}
    }
}
