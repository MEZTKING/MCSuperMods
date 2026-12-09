package dev.mcsupermods.paper.content;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;
import com.google.gson.JsonPrimitive;
import dev.mcsupermods.paper.content.PaperIndex.Argument;
import dev.mcsupermods.paper.content.PaperIndex.Command;
import dev.mcsupermods.paper.content.PaperIndex.EventCommand;
import dev.mcsupermods.paper.content.PaperIndex.Runs;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Reads {@code msm/paper/index.json} ({@link PaperIndex}). Pure: no server is touched, so JUnit runs it over the shared
 * fixture. The rules follow the Fabric runtime's {@code CommandParser} for the commands:
 *
 * <ol>
 *   <li>A problem with the file as a whole (not JSON, {@code format} missing or not 1 or 2, an unknown or missing key, a
 *       bad {@code mod}, {@code pack} or {@code minBuild}) is an error and nothing is read. {@code scripts} is format
 *       2's and may be absent; in a format 1 file it is an unknown key.</li>
 *   <li>A problem with one command (an unknown key, a bad label or alias, more than 4 aliases or 8 arguments, a
 *       permission outside 0..4, an unknown argument type, an argument name used twice, a required argument after an
 *       optional one, a {@code text} or {@code message} argument that is not last, {@code min} above {@code max},
 *       {@code runs} without exactly one of {@code function}, {@code signal} and, in format 2, {@code event}, a signal
 *       command whose arguments are not one {@code word}, an event without an id or with an action that is not an object
 *       with a {@code type}) is an error and that command is left out; the others are read.</li>
 *   <li>An alias equal to the label or an earlier alias is dropped with a warning; {@code min} and {@code max} on a type
 *       that is not {@code integer} or {@code number} are ignored with a warning.</li>
 *   <li>A {@code games} entry that is not {@code msm/<one of the namespaces>/paper/<path>.json} is an error and is left
 *       out.</li>
 *   <li>A {@code scripts} entry that is not {@code msm/<one of the namespaces>/script/<path>.js}, or that is listed
 *       twice, is an error and is left out.</li>
 * </ol>
 */
public final class IndexReader {
    /** A literal or an argument name ({@code CommandParser.NAME}). */
    public static final Pattern NAME = Pattern.compile("[a-z0-9_]+");
    /** A namespace, a mod id or the pack folder. */
    public static final Pattern NAMESPACE = Pattern.compile("[a-z0-9_.-]+");
    /** A resource path. */
    public static final Pattern PATH = Pattern.compile("[a-z0-9_./-]+");

    static final List<String> INDEX_KEYS = List.of("commands", "format", "games", "minBuild", "mod", "namespaces", "pack");
    /** Format 2's keys: {@link #INDEX_KEYS}, all needed, and {@code scripts}, which may be absent. */
    static final List<String> INDEX_KEYS_2 = List.of("commands", "format", "games", "minBuild", "mod", "namespaces", "pack", "scripts");
    static final List<String> COMMAND_KEYS = List.of("aliases", "arguments", "label", "namespace", "permission", "runs");
    static final List<String> ARGUMENT_KEYS = List.of("max", "min", "name", "optional", "type");
    static final List<String> RUNS_KEYS = List.of("function", "signal");
    static final List<String> RUNS_KEYS_2 = List.of("event", "function", "signal");
    static final List<String> EVENT_KEYS = List.of("actions", "id");

    public static final int MAX_ALIASES = 4;
    public static final int MAX_ARGUMENTS = 8;
    public static final int MAX_PERMISSION = 4;

    private IndexReader() {}

    /** What was read: the index (absent when the file as a whole is refused), and the problems, each in words. */
    public record Result(Optional<PaperIndex> index, List<String> errors, List<String> warnings) {
        public Result {
            errors = List.copyOf(errors);
            warnings = List.copyOf(warnings);
        }
    }

    /** A problem that refuses the whole file or one command. */
    private static final class Refused extends Exception {
        Refused(String message) {
            super(message, null, false, false);
        }
    }

    /** One command as read: one that runs a function or a signal, or one that runs its own event. */
    private record Read(Command command, EventCommand eventCommand) {}

    /** Reads the index from its text. */
    public static Result read(String text) {
        List<String> errors = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        JsonElement json;
        try {
            json = JsonParser.parseString(text);
        } catch (JsonParseException e) {
            return new Result(Optional.empty(), List.of("the index is not valid JSON (" + firstLine(e.getMessage()) + ")"), List.of());
        }
        try {
            JsonObject root = object(json, "the index");
            int format = checkFormat(root);
            closed(root, format >= 2 ? INDEX_KEYS_2 : INDEX_KEYS, INDEX_KEYS, "");
            String mod = string(root, "mod", "");
            if (!NAMESPACE.matcher(mod).matches()) {
                throw new Refused("mod: '" + mod + "' is not a mod id (lower case letters, digits, _ . -)");
            }
            String pack = string(root, "pack", "");
            if (!NAMESPACE.matcher(pack).matches()) {
                throw new Refused("pack: '" + pack + "' is not a plain folder name");
            }
            int minBuild = integer(root, "minBuild", "");
            if (minBuild < 1) {
                throw new Refused("minBuild: must be a Paper build number of 1 or more, got " + minBuild);
            }
            List<String> namespaces = new ArrayList<>();
            JsonArray namespaceArray = array(root, "namespaces", "");
            for (int i = 0; i < namespaceArray.size(); i++) {
                String ns = asString(namespaceArray.get(i), "namespaces[" + i + "]");
                if (!NAMESPACE.matcher(ns).matches()) {
                    throw new Refused("namespaces[" + i + "]: '" + ns + "' is not a namespace");
                }
                namespaces.add(ns);
            }
            List<Command> commands = new ArrayList<>();
            List<EventCommand> eventCommands = new ArrayList<>();
            JsonArray commandArray = array(root, "commands", "");
            for (int i = 0; i < commandArray.size(); i++) {
                try {
                    Read read = command(commandArray.get(i), "commands[" + i + "]", namespaces, warnings, format);
                    if (read.command() != null) {
                        commands.add(read.command());
                    } else {
                        eventCommands.add(read.eventCommand());
                    }
                } catch (Refused r) {
                    errors.add("commands[" + i + "]: " + r.getMessage() + "; this command is left out");
                }
            }
            List<String> games = new ArrayList<>();
            JsonArray gameArray = array(root, "games", "");
            for (int i = 0; i < gameArray.size(); i++) {
                String at = "games[" + i + "]";
                try {
                    String path = asString(gameArray.get(i), at);
                    String[] parts = path.split("/", 4);
                    if (parts.length != 4 || !parts[0].equals("msm") || !namespaces.contains(parts[1]) || !parts[2].equals("paper")
                            || !parts[3].endsWith(".json") || !PATH.matcher(parts[3]).matches()) {
                        throw new Refused(at + ": '" + path
                                + "' is not msm/<namespace>/paper/<path>.json for one of the mod's namespaces");
                    }
                    games.add(path);
                } catch (Refused r) {
                    errors.add(r.getMessage() + "; left out");
                }
            }
            List<String> scripts = new ArrayList<>();
            if (root.has("scripts")) {
                JsonArray scriptArray = array(root, "scripts", "");
                for (int i = 0; i < scriptArray.size(); i++) {
                    String at = "scripts[" + i + "]";
                    try {
                        String path = asString(scriptArray.get(i), at);
                        String[] parts = path.split("/", 4);
                        if (parts.length != 4 || !parts[0].equals("msm") || !namespaces.contains(parts[1]) || !parts[2].equals("script")
                                || !parts[3].endsWith(".js") || !PATH.matcher(parts[3]).matches()) {
                            throw new Refused(at + ": '" + path
                                    + "' is not msm/<namespace>/script/<path>.js for one of the mod's namespaces");
                        }
                        if (scripts.contains(path)) {
                            throw new Refused(at + ": '" + path + "' is listed twice");
                        }
                        scripts.add(path);
                    } catch (Refused r) {
                        errors.add(r.getMessage() + "; left out");
                    }
                }
            }
            return new Result(
                    Optional.of(new PaperIndex(format, mod, pack, minBuild, namespaces, commands, games, eventCommands, scripts)),
                    errors, warnings);
        } catch (Refused r) {
            return new Result(Optional.empty(), List.of(r.getMessage()), List.of());
        }
    }

    /** One command; {@code at} ({@code commands[i]}) is only used for warnings, errors are relative to the command. */
    private static Read command(JsonElement json, String at, List<String> namespaces, List<String> warnings, int format)
            throws Refused {
        JsonObject object = object(json, "a command");
        closed(object, COMMAND_KEYS, COMMAND_KEYS, "");
        String label = string(object, "label", "");
        if (label.length() > 64 || !NAME.matcher(label).matches()) {
            throw new Refused("label: '" + label + "' is not 1 to 64 lower case [a-z0-9_]");
        }
        String namespace = string(object, "namespace", "");
        if (!namespaces.contains(namespace)) {
            throw new Refused("namespace: '" + namespace + "' is not one of the mod's namespaces " + namespaces);
        }
        int permission = integer(object, "permission", "");
        if (permission < 0 || permission > MAX_PERMISSION) {
            throw new Refused("permission: " + permission + " is outside 0..4");
        }
        JsonArray aliasArray = array(object, "aliases", "");
        if (aliasArray.size() > MAX_ALIASES) {
            throw new Refused("aliases: " + aliasArray.size() + " aliases (at most " + MAX_ALIASES + ")");
        }
        List<String> aliases = new ArrayList<>();
        Set<String> seen = new HashSet<>(Set.of(label));
        for (int i = 0; i < aliasArray.size(); i++) {
            String alias = asString(aliasArray.get(i), "aliases[" + i + "]");
            if (alias.length() > 64 || !NAME.matcher(alias).matches()) {
                throw new Refused("aliases[" + i + "]: '" + alias + "' is not 1 to 64 lower case [a-z0-9_]");
            }
            if (!seen.add(alias)) {
                warnings.add(at + ".aliases[" + i + "]: '" + alias + "' is already a literal of this command; dropped");
            } else {
                aliases.add(alias);
            }
        }
        JsonArray argumentArray = array(object, "arguments", "");
        if (argumentArray.size() > MAX_ARGUMENTS) {
            throw new Refused("arguments: " + argumentArray.size() + " arguments (at most " + MAX_ARGUMENTS + ")");
        }
        List<Argument> arguments = new ArrayList<>();
        Set<String> names = new HashSet<>();
        boolean optionalSeen = false;
        for (int i = 0; i < argumentArray.size(); i++) {
            String where = "arguments[" + i + "]";
            Argument arg = argument(argumentArray.get(i), where, at + "." + where, warnings);
            if (!names.add(arg.name())) {
                throw new Refused(where + ".name: '" + arg.name() + "' is used by an earlier argument");
            }
            if (arg.optional()) {
                optionalSeen = true;
            } else if (optionalSeen) {
                throw new Refused(where + ": a required argument after an optional one (optional arguments come only at the end)");
            }
            if (arg.type().greedy() && i != argumentArray.size() - 1) {
                throw new Refused(where + ": a " + arg.type().serialName()
                        + " argument takes the rest of the line, so it must be the last argument");
            }
            arguments.add(arg);
        }
        JsonObject runsObject = object(object.get("runs"), "runs");
        closed(runsObject, format >= 2 ? RUNS_KEYS_2 : RUNS_KEYS, List.of(), "runs");
        boolean hasFunction = runsObject.has("function");
        boolean hasSignal = runsObject.has("signal");
        boolean hasEvent = runsObject.has("event");
        if ((hasFunction ? 1 : 0) + (hasSignal ? 1 : 0) + (hasEvent ? 1 : 0) != 1) {
            throw new Refused(format >= 2 ? "runs: needs exactly one of function, signal and event"
                    : "runs: needs exactly one of function and signal");
        }
        if (hasEvent) {
            JsonObject event = object(runsObject.get("event"), "runs.event");
            closed(event, EVENT_KEYS, EVENT_KEYS, "runs.event");
            String eventId = string(event, "id", "runs.event");
            if (!isId(eventId)) {
                throw new Refused("runs.event.id: '" + eventId + "' is not an id <namespace>:<path>");
            }
            JsonArray actionArray = array(event, "actions", "runs.event");
            List<JsonObject> actions = new ArrayList<>();
            for (int i = 0; i < actionArray.size(); i++) {
                String where = "runs.event.actions[" + i + "]";
                JsonObject action = object(actionArray.get(i), where);
                string(action, "type", where);
                actions.add(action);
            }
            return new Read(null, new EventCommand(label, aliases, namespace, permission, arguments, eventId, actions));
        }
        String key = hasFunction ? "function" : "signal";
        String id = string(runsObject, key, "runs");
        if (!isId(id)) {
            throw new Refused("runs." + key + ": '" + id + "' is not an id <namespace>:<path>");
        }
        Runs runs;
        if (hasFunction) {
            runs = new Runs.Function(id);
        } else {
            if (arguments.size() != 1 || arguments.getFirst().type() != ArgumentKind.WORD || arguments.getFirst().optional()) {
                throw new Refused("runs.signal: a signal command takes exactly one required word argument");
            }
            runs = new Runs.Signal(id);
        }
        return new Read(new Command(label, aliases, namespace, permission, arguments, runs), null);
    }

    private static Argument argument(JsonElement json, String where, String warnAt, List<String> warnings) throws Refused {
        JsonObject object = object(json, where);
        closed(object, ARGUMENT_KEYS, List.of(), where);
        String name = string(object, "name", where);
        if (name.length() > 32 || !NAME.matcher(name).matches()) {
            throw new Refused(where + ".name: '" + name + "' is not 1 to 32 lower case [a-z0-9_]");
        }
        String typeName = string(object, "type", where);
        ArgumentKind type = ArgumentKind.bySerialName(typeName)
                .orElseThrow(() -> new Refused(where + ".type: '" + typeName + "' is not an argument type"));
        Optional<Double> min = optionalNumber(object, "min", where);
        Optional<Double> max = optionalNumber(object, "max", where);
        boolean optional = false;
        if (object.has("optional")) {
            JsonElement value = object.get("optional");
            if (!(value instanceof JsonPrimitive p) || !p.isBoolean()) {
                throw new Refused(where + ".optional: must be true or false, got " + value);
            }
            optional = p.getAsBoolean();
        }
        if (!type.ranged() && (min.isPresent() || max.isPresent())) {
            warnings.add(warnAt + ": min and max are only for integer and number arguments; ignored");
            min = Optional.empty();
            max = Optional.empty();
        } else if (min.isPresent() && max.isPresent() && min.get() > max.get()) {
            throw new Refused(where + ": min " + min.get() + " is above max " + max.get());
        }
        return new Argument(name, type, min, max, optional);
    }

    /** Whether {@code id} is {@code <namespace>:<path>}. */
    public static boolean isId(String id) {
        int colon = id.indexOf(':');
        return colon > 0 && NAMESPACE.matcher(id.substring(0, colon)).matches() && colon < id.length() - 1
                && PATH.matcher(id.substring(colon + 1)).matches();
    }

    /** The file's format, {@link PaperIndex#OLDEST_FORMAT} to {@link PaperIndex#FORMAT}. */
    private static int checkFormat(JsonObject root) throws Refused {
        JsonElement format = root.get("format");
        if (format == null) {
            throw new Refused("format: missing (expected " + PaperIndex.FORMAT + ")");
        }
        if (!(format instanceof JsonPrimitive p) || !p.isNumber() || p.getAsDouble() != Math.rint(p.getAsDouble())) {
            throw new Refused("format: must be a whole number, got " + format);
        }
        double value = p.getAsDouble();
        if (value > PaperIndex.FORMAT) {
            throw new Refused("format " + p.getAsNumber() + " is newer than this runtime reads (" + PaperIndex.FORMAT
                    + "); this jar's runtime is older than its index, so export the plugin again");
        }
        if (value < PaperIndex.OLDEST_FORMAT) {
            throw new Refused("format: " + p.getAsNumber() + " is not a known format (expected " + PaperIndex.FORMAT + ")");
        }
        return (int) value;
    }

    /** {@code key} as seen from {@code where}: {@code runs.function}, or {@code mod} at the top. */
    private static String key(String where, String key) {
        return where.isEmpty() ? key : where + "." + key;
    }

    /** Refuses a key that is not one of {@code keys} and a missing one of {@code required}. */
    private static void closed(JsonObject object, List<String> keys, List<String> required, String where) throws Refused {
        for (String k : object.keySet()) {
            if (!keys.contains(k)) {
                throw new Refused((where.isEmpty() ? "" : where + ": ") + "unknown key '" + k + "' (known: " + String.join(", ", keys) + ")");
            }
        }
        for (String k : required) {
            if (!object.has(k)) {
                throw new Refused(key(where, k) + ": missing");
            }
        }
    }

    private static JsonObject object(JsonElement json, String what) throws Refused {
        if (!(json instanceof JsonObject object)) {
            throw new Refused(what + " must be an object, got " + json);
        }
        return object;
    }

    private static JsonArray array(JsonObject object, String k, String where) throws Refused {
        JsonElement value = object.get(k);
        if (!(value instanceof JsonArray array)) {
            throw new Refused(key(where, k) + ": must be a list, got " + value);
        }
        return array;
    }

    private static String string(JsonObject object, String k, String where) throws Refused {
        JsonElement value = object.get(k);
        if (value == null) {
            throw new Refused(key(where, k) + ": missing");
        }
        return asString(value, key(where, k));
    }

    private static String asString(JsonElement value, String at) throws Refused {
        if (!(value instanceof JsonPrimitive p) || !p.isString() || p.getAsString().isEmpty()) {
            throw new Refused(at + ": must be a non-empty text, got " + value);
        }
        return p.getAsString();
    }

    private static int integer(JsonObject object, String k, String where) throws Refused {
        JsonElement value = object.get(k);
        if (!(value instanceof JsonPrimitive p) || !p.isNumber() || p.getAsDouble() != Math.rint(p.getAsDouble())
                || Math.abs(p.getAsDouble()) > Integer.MAX_VALUE) {
            throw new Refused(key(where, k) + ": must be a whole number, got " + value);
        }
        return p.getAsInt();
    }

    private static Optional<Double> optionalNumber(JsonObject object, String k, String where) throws Refused {
        if (!object.has(k)) {
            return Optional.empty();
        }
        JsonElement value = object.get(k);
        if (!(value instanceof JsonPrimitive p) || !p.isNumber() || !Double.isFinite(p.getAsDouble())) {
            throw new Refused(key(where, k) + ": must be a finite number, got " + value);
        }
        return Optional.of(p.getAsDouble());
    }

    private static String firstLine(String message) {
        if (message == null) {
            return "no details";
        }
        int newline = message.indexOf('\n');
        return newline < 0 ? message : message.substring(0, newline);
    }
}
