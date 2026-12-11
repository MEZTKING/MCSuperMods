package dev.mcsupermods.runtime.client.dev;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.JsonPrimitive;
import dev.mcsupermods.runtime.dev.DevFiles;
import dev.mcsupermods.runtime.dev.DevFunctions;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * The client's dev files (B366, {@code @msm/interop} {@code fabric/dev-session.ts}): {@code play.json} and
 * {@code request.json} read (with {@code run_function}, ADR 0145 D11, and {@code measure}, ADR 0154 D7), {@code status.json} written (with the player's place). Pure: no file access, so JUnit covers it. Parsers follow the
 * app's: anything missing, unreadable, of another format or invalid is empty.
 */
public final class DevClientFiles {
    public static final String PLAY_REQUEST_FILE = "play.json";
    public static final String REQUEST_FILE = "request.json";
    public static final String STATUS_FILE = "status.json";

    /** The largest safe JSON integer, as JavaScript's {@code Number.isSafeInteger}. */
    private static final double MAX_SAFE = 9_007_199_254_740_991d;
    private static final Pattern ID = Pattern.compile("[a-z0-9_.-]{1,64}:[a-z0-9_./-]{1,256}");
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().serializeNulls().disableHtmlEscaping().create();

    private DevClientFiles() {}

    /**
     * {@code play.json}: open (or create) {@code world} once at the title screen.
     *
     * @param game for Play my game ({@code kind: "game"}, ADR 0116 D1), how a new world is made; null for the test world
     *             ({@code kind} absent or {@code "test"})
     */
    public record PlayRequest(long seq, String world, DevWorldSettings.GameWorld game) {
        /** A test world request. */
        public PlayRequest(long seq, String world) {
            this(seq, world, null);
        }
    }

    /** What a {@link DevRequest} asks for. */
    public enum Action {
        RELOAD("reload"),
        REOPEN("reopen"),
        QUIT("quit"),
        /** Run one of the project's {@code build/} functions at a spot (ADR 0145 D11, B1122). */
        RUN_FUNCTION("run_function"),
        /** Measure the server's tick times, with and without the project's tick functions (ADR 0154 D7, B1293). */
        MEASURE("measure");

        private final String json;

        Action(String json) {
            this.json = json;
        }

        public String json() {
            return json;
        }

        static Optional<Action> of(String json) {
            for (Action action : values()) {
                if (action.json.equals(json)) {
                    return Optional.of(action);
                }
            }
            return Optional.empty();
        }
    }

    /**
     * What a {@code run_function} request names. Any function id parses; the server side refuses one that is not a build
     * function of the project ({@code DevFunctions}).
     *
     * @param function  the function's id
     * @param dimension the dimension's id
     */
    public record RunFunction(String function, String dimension, double x, double y, double z) {}

    /**
     * What a {@code measure} request asks for. Any whole number of seconds and any function id parse; the server side
     * refuses a length outside 5 to 30 seconds or a function that is not the project's ({@code DevMeasure}).
     *
     * @param seconds        how long each reading lasts
     * @param compareWithout also read the ticks with the project's tick functions paused
     * @param trace          a function to trace with {@code /debug function}, or null
     */
    public record Measure(int seconds, boolean compareWithout, String trace) {}

    /**
     * {@code request.json}.
     *
     * @param run     for {@link Action#RUN_FUNCTION}, what to run and where; else null
     * @param measure for {@link Action#MEASURE}, what to measure; else null
     */
    public record DevRequest(long seq, Action action, boolean assets, int changes, RunFunction run, Measure measure) {
        /** A reload, reopen or quit request. */
        public DevRequest(long seq, Action action, boolean assets, int changes) {
            this(seq, action, assets, changes, null, null);
        }

        /** A reload, reopen, quit or {@code run_function} request. */
        public DevRequest(long seq, Action action, boolean assets, int changes, RunFunction run) {
            this(seq, action, assets, changes, run, null);
        }
    }

    /** Where the game is ({@code status.json} {@code state}). */
    public enum GameState {
        TITLE("title"),
        LOADING("loading"),
        WORLD("world");

        private final String json;

        GameState(String json) {
            this.json = json;
        }

        public String json() {
            return json;
        }
    }

    /**
     * The outcome of the last handled request.
     *
     * @param message a plain-language line when {@code ok} is false, else null
     * @param result  {@value #RESULT_STARTED} for a {@code run_function} request whose function has returned, else null
     */
    public record Handled(long seq, boolean ok, String message, String result) {
        public Handled(long seq, boolean ok, String message) {
            this(seq, ok, message, null);
        }
    }

    /** {@code handled.result} of a {@code run_function} request that ran. */
    public static final String RESULT_STARTED = "started";

    /**
     * Where the player stands ({@code status.json} {@code player}, ADR 0145 D11).
     *
     * @param dimension the dimension's id
     */
    public record Player(String dimension, double x, double y, double z) {
        /** The same place with each number rounded to a thousandth of a block, so the file's text stays short. */
        public static Player rounded(String dimension, double x, double y, double z) {
            return new Player(dimension, round(x), round(y), round(z));
        }

        private static double round(double n) {
            return Math.round(n * 1000d) / 1000d;
        }
    }

    /**
     * {@code status.json}.
     *
     * @param world   the open world's folder name, or null outside a singleplayer world
     * @param handled the last handled request, or null before any
     * @param time    milliseconds since the epoch
     * @param runtime the runtime's version
     * @param seed    the open world's seed as a decimal string (B554: Play my game's random seed shown in the app), or
     *                null outside a world
     * @param player  where the player stands, or null while no player is in a world
     */
    public record Status(GameState state, String world, Handled handled, long time, String runtime, String seed, Player player) {
        /** A status without a seed. */
        public Status(GameState state, String world, Handled handled, long time, String runtime) {
            this(state, world, handled, time, runtime, null, null);
        }

        /** A status without a player. */
        public Status(GameState state, String world, Handled handled, long time, String runtime, String seed) {
            this(state, world, handled, time, runtime, seed, null);
        }
    }

    /** Parses {@code play.json}. */
    public static Optional<PlayRequest> parsePlayRequest(String text) {
        Optional<JsonObject> obj = object(text);
        if (obj.isEmpty()) {
            return Optional.empty();
        }
        Optional<Long> seq = seq(obj.get().get("seq"));
        Optional<String> world = string(obj.get().get("world"));
        if (seq.isEmpty() || world.isEmpty() || !DevFiles.isWorldFolder(world.get())) {
            return Optional.empty();
        }
        JsonElement kind = obj.get().get("kind");
        if (kind == null || kind.isJsonNull() || "test".equals(string(kind).orElse(null))) {
            return Optional.of(new PlayRequest(seq.get(), world.get()));
        }
        if (!"game".equals(string(kind).orElse(null))) {
            return Optional.empty();
        }
        Optional<DevWorldSettings.GameWorld> game = DevWorldSettings.gameWorld(string(obj.get().get("preset")).orElse(null),
                string(obj.get().get("gameMode")).orElse(null), string(obj.get().get("difficulty")).orElse(null));
        if (game.isEmpty() || !DevWorldSettings.isGameFolder(world.get())) {
            return Optional.empty();
        }
        return Optional.of(new PlayRequest(seq.get(), world.get(), game.get()));
    }

    /** Parses {@code request.json}. */
    public static Optional<DevRequest> parseRequest(String text) {
        Optional<JsonObject> obj = object(text);
        if (obj.isEmpty()) {
            return Optional.empty();
        }
        JsonObject o = obj.get();
        Optional<Long> seq = seq(o.get("seq"));
        Optional<Action> action = string(o.get("action")).flatMap(Action::of);
        if (seq.isEmpty() || action.isEmpty() || !(o.get("assets") instanceof JsonPrimitive assets) || !assets.isBoolean()) {
            return Optional.empty();
        }
        if (!(o.get("changes") instanceof JsonPrimitive changes) || !changes.isNumber()) {
            return Optional.empty();
        }
        double n = changes.getAsDouble();
        if (n < 0 || n != Math.floor(n) || n > Integer.MAX_VALUE) {
            return Optional.empty();
        }
        RunFunction run = null;
        if (action.get() == Action.RUN_FUNCTION) {
            Optional<String> function = string(o.get("function")).filter(DevClientFiles::isId);
            Optional<String> dimension = string(o.get("dimension")).filter(DevClientFiles::isId);
            if (function.isEmpty() || dimension.isEmpty() || !(o.get("position") instanceof JsonArray position) || position.size() != 3) {
                return Optional.empty();
            }
            double[] at = new double[3];
            for (int i = 0; i < 3; i++) {
                if (!(position.get(i) instanceof JsonPrimitive c) || !c.isNumber() || !DevFunctions.isSpot(c.getAsDouble(), 0, 0)) {
                    return Optional.empty();
                }
                at[i] = c.getAsDouble();
            }
            run = new RunFunction(function.get(), dimension.get(), at[0], at[1], at[2]);
        }
        Measure measure = null;
        if (action.get() == Action.MEASURE) {
            if (!(o.get("seconds") instanceof JsonPrimitive seconds) || !seconds.isNumber()) {
                return Optional.empty();
            }
            double s = seconds.getAsDouble();
            if (s < 0 || s != Math.floor(s) || s > Integer.MAX_VALUE) {
                return Optional.empty();
            }
            if (!(o.get("compareWithout") instanceof JsonPrimitive without) || !without.isBoolean()) {
                return Optional.empty();
            }
            JsonElement traceJson = o.get("trace");
            String trace = null;
            if (traceJson != null && !traceJson.isJsonNull()) {
                Optional<String> id = string(traceJson).filter(DevClientFiles::isId);
                if (id.isEmpty()) {
                    return Optional.empty();
                }
                trace = id.get();
            }
            measure = new Measure((int) s, without.getAsBoolean(), trace);
        }
        return Optional.of(new DevRequest(seq.get(), action.get(), assets.getAsBoolean(), (int) n, run, measure));
    }

    /** A namespaced id as the app writes one ({@code isResourceId} in {@code dev-session.ts}). */
    private static boolean isId(String id) {
        return ID.matcher(id).matches() && !id.contains("//") && !id.endsWith("/") && !id.contains(":/");
    }

    /**
     * The {@code handled} part of an earlier {@code status.json} (a previous run's, so the request it handled is not handled
     * again after a restart), or empty when there is none or it is invalid.
     */
    public static Optional<Handled> previousHandled(String statusText) {
        Optional<JsonObject> obj = object(statusText);
        if (obj.isEmpty() || !(obj.get().get("handled") instanceof JsonObject handled)) {
            return Optional.empty();
        }
        Optional<Long> seq = seq(handled.get("seq"));
        if (seq.isEmpty() || !(handled.get("ok") instanceof JsonPrimitive ok) || !ok.isBoolean()) {
            return Optional.empty();
        }
        return Optional.of(new Handled(seq.get(), ok.getAsBoolean(), string(handled.get("message")).orElse(null),
                string(handled.get("result")).filter(RESULT_STARTED::equals).orElse(null)));
    }

    /** {@code status.json} as the app's {@code devFileText}: sorted keys, 2-space indent, a final newline. */
    public static String statusText(Status status) {
        JsonObject obj = new JsonObject();
        obj.addProperty("format", DevFiles.FORMAT);
        if (status.handled() == null) {
            obj.add("handled", JsonNull.INSTANCE);
        } else {
            JsonObject handled = new JsonObject();
            if (status.handled().message() != null) {
                handled.addProperty("message", status.handled().message());
            }
            handled.addProperty("ok", status.handled().ok());
            if (status.handled().result() != null) {
                handled.addProperty("result", status.handled().result());
            }
            handled.addProperty("seq", status.handled().seq());
            obj.add("handled", handled);
        }
        if (status.player() != null) {
            JsonObject player = new JsonObject();
            player.addProperty("dimension", status.player().dimension());
            player.addProperty("x", status.player().x());
            player.addProperty("y", status.player().y());
            player.addProperty("z", status.player().z());
            obj.add("player", player);
        }
        obj.addProperty("runtime", status.runtime());
        if (status.seed() != null) {
            obj.addProperty("seed", status.seed());
        }
        obj.addProperty("state", status.state().json());
        obj.addProperty("time", status.time());
        if (status.world() == null) {
            obj.add("world", JsonNull.INSTANCE);
        } else {
            obj.addProperty("world", status.world());
        }
        return GSON.toJson(obj) + "\n";
    }

    /** The chat line after a reload or reopen: {@code MCSuperMods: reloaded (3 changes)}. */
    public static String chatLine(Action action, int changes) {
        return chatLine(action, changes, false);
    }

    /** As {@link #chatLine(Action, int)}; a reopen in a Play my game world says "reopened your game". */
    public static String chatLine(Action action, int changes, boolean game) {
        String what = action == Action.REOPEN ? (game ? "reopened your game" : "reopened the test world") : "reloaded";
        return "MCSuperMods: " + what + " (" + changes + (changes == 1 ? " change)" : " changes)");
    }

    private static Optional<JsonObject> object(String text) {
        if (text == null) {
            return Optional.empty();
        }
        try {
            JsonElement json = JsonParser.parseString(text);
            if (json instanceof JsonObject obj && obj.get("format") instanceof JsonPrimitive format && format.isNumber()
                    && format.getAsDouble() == DevFiles.FORMAT) {
                return Optional.of(obj);
            }
        } catch (RuntimeException e) {
            // not JSON: empty
        }
        return Optional.empty();
    }

    private static Optional<Long> seq(JsonElement json) {
        if (json instanceof JsonPrimitive p && p.isNumber()) {
            double n = p.getAsDouble();
            if (n >= 1 && n <= MAX_SAFE && n == Math.floor(n)) {
                return Optional.of((long) n);
            }
        }
        return Optional.empty();
    }

    private static Optional<String> string(JsonElement json) {
        return json instanceof JsonPrimitive p && p.isString() ? Optional.of(p.getAsString()) : Optional.empty();
    }
}
