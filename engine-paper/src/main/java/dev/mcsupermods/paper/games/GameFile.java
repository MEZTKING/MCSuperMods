package dev.mcsupermods.paper.games;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;
import com.google.gson.JsonPrimitive;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.regex.Pattern;

/**
 * A game's Paper settings, {@code msm/<ns>/paper/<game path>.json} (format 1, ADR 0134 D10, B785): what the Paper runtime
 * needs to act on a game's five settings without reading its data pack. The shape is documented in the header of
 * {@code packages/plugins/games/src/lowering/game/paper.ts}; a section is there only when its setting is on.
 *
 * <pre>{@code
 * { "format": 1, "game": "<ns>:<path>", "name", "dimension",
 *   "round": { "objective", "state", "states": { "waiting", "countdown", "playing", "ending" },
 *              "tags": { "player", "in", "out", "dead", "watching" }, "hooks": { "<hook>": "#<ns>:msm_games/game/<path>/<hook>" } },
 *   "lobby"?: { "spawn": [x, y, z] },
 *   "protect_blocks"?: { "break": [Box], "place": [Box], "plot_objective"? },
 *   "no_death_screen"?: true, "fresh_world"?: true,
 *   "real_time_ban"?: { "seconds", "tag", "until", "back" },
 *   "chest_menus"?: [ { "what": "shop", ... } | { "what": "kit_choice", ... } ] }
 * }</pre>
 *
 * Read with {@link #read}: pure, so JUnit runs it over the shared golden. A problem with the file as a whole (not JSON, a
 * format other than 1, a missing {@code game}, {@code dimension} or {@code round}) refuses it; a problem in one section turns
 * that setting off with an error; keys this runtime does not know are warned about once and left alone, so a newer app's
 * additions do not stop an older runtime.
 *
 * @param path       the file's path in the jar
 * @param game       the game's id, {@code <ns>:<path>}
 * @param name       the game's name, for messages
 * @param dimension  the dimension of the game's places
 * @param round      the round's names
 * @param lobbySpawn the lobby's spawn, when the game has a lobby
 * @param protect    {@code protect_blocks}
 * @param noDeathScreen {@code no_death_screen}
 * @param freshWorld {@code fresh_world}
 * @param ban        the hearts mechanic's {@code real_time_ban}
 * @param shops      the shops shown as chest menus
 * @param kits       the kit choice shown as a chest menu
 */
public record GameFile(String path, String game, String name, String dimension, Round round, Optional<Pos> lobbySpawn,
        Optional<Protect> protect, boolean noDeathScreen, boolean freshWorld, Optional<Ban> ban, List<ShopMenu> shops,
        Optional<KitMenu> kits) {
    /** The only format this runtime reads ({@code PAPER_SETTINGS_FORMAT} of {@code @msm/plugin-games}). */
    public static final int FORMAT = 1;

    static final Pattern ID = Pattern.compile("[a-z0-9_.-]+:[a-z0-9_./-]+");
    static final List<String> KEYS = List.of("chest_menus", "dimension", "fresh_world", "format", "game", "lobby", "name",
            "no_death_screen", "protect_blocks", "real_time_ban", "round");

    public GameFile {
        shops = List.copyOf(shops);
    }

    /** Whether any setting is on. */
    public boolean anySetting() {
        return protect.isPresent() || noDeathScreen || freshWorld || ban.isPresent() || !shops.isEmpty() || kits.isPresent();
    }

    /** The game's namespace. */
    public String namespace() {
        return game.substring(0, game.indexOf(':'));
    }

    /**
     * The folder of the game's generated functions, {@code <ns>:msm_games/game/<path>/}, taken from its hooks (each is
     * {@code #<that folder><hook>}).
     */
    public String functionFolder() {
        String hook = round.hooks().values().iterator().next();
        String id = hook.startsWith("#") ? hook.substring(1) : hook;
        return id.substring(0, id.lastIndexOf('/') + 1);
    }

    /** A block position. */
    public record Pos(int x, int y, int z) {
        @Override
        public String toString() {
            return x + " " + y + " " + z;
        }
    }

    /**
     * The round's names: the state is the score of {@code state} on {@code objective}; the entity tags and hook tags are
     * the round engine's ({@code game/names.ts}).
     */
    public record Round(String objective, String state, int waiting, int countdown, int playing, int ending, Map<String, String> tags,
            Map<String, String> hooks) {
        public Round {
            tags = Map.copyOf(tags);
            hooks = Map.copyOf(hooks);
        }

        /** The entity tag {@code name} ({@code player}, {@code in}, {@code out}, {@code dead}, {@code watching}). */
        public String tag(String name) {
            String tag = tags.get(name);
            if (tag == null) {
                throw new IllegalArgumentException("no round tag " + name);
            }
            return tag;
        }
    }

    /**
     * A box, both corners included.
     *
     * @param what {@code floor}, {@code mine}, {@code plot}, {@code bed} or {@code play_area} (others are kept and treated
     *             as a plain box)
     * @param name a mine's name
     * @param plot a plot's number: only the builder whose plot score is that number
     * @param team a bed's team (the plain team name)
     */
    public record Box(String what, Pos min, Pos max, Optional<String> name, OptionalInt plot, Optional<String> team) {
        public boolean contains(int x, int y, int z) {
            return x >= min.x && x <= max.x && y >= min.y && y <= max.y && z >= min.z && z <= max.z;
        }
    }

    /**
     * {@code protect_blocks}: where blocks may be broken ({@code breaks}) and placed and broken again ({@code places}).
     *
     * @param plotObjective with plots, the objective that holds each builder's plot number
     */
    public record Protect(List<Box> breaks, List<Box> places, Optional<String> plotObjective) {
        public Protect {
            breaks = List.copyOf(breaks);
            places = List.copyOf(places);
        }
    }

    /**
     * {@code real_time_ban}: a player the data pack tags {@code tag} (kept out) is banned for {@code seconds} of real time;
     * {@code back} runs as them once they are back.
     *
     * @param until the objective on which the data pack keeps the game time it lets them back at
     */
    public record Ban(int seconds, String tag, String until, String back) {}

    /** A stack: an item id, a count and, optionally, its data components as JSON. */
    public record Stack(String item, int count, Optional<JsonElement> components) {}

    /** One offer of a shop: setting {@code trigger} to {@code value} as the player buys it. */
    public record Offer(int value, Stack cost, Optional<Stack> costB, Stack gives) {}

    /** A shop shown as a chest menu. */
    public record ShopMenu(int shop, String name, Pos at, Optional<String> team, String trigger, List<Offer> offers) {
        public ShopMenu {
            offers = List.copyOf(offers);
        }
    }

    /** One kit of the kit choice: setting the trigger to {@code value} chooses it. */
    public record Kit(int value, String kit, String name, String icon, String give) {}

    /** The kit choice shown as a chest menu. */
    public record KitMenu(String trigger, String kept, List<Kit> kits, Optional<String> defaultKit) {
        public KitMenu {
            kits = List.copyOf(kits);
        }
    }

    /** What was read: the file (absent when refused as a whole) and the problems, each in words. */
    public record Result(Optional<GameFile> file, List<String> errors, List<String> warnings) {
        public Result {
            errors = List.copyOf(errors);
            warnings = List.copyOf(warnings);
        }
    }

    /** A problem that refuses the whole file or one section. */
    private static final class Refused extends Exception {
        Refused(String message) {
            super(message, null, false, false);
        }
    }

    /** Reads a game's Paper settings from its text; {@code path} names it in messages. */
    public static Result read(String path, String text) {
        List<String> errors = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        JsonElement json;
        try {
            json = JsonParser.parseString(text);
        } catch (JsonParseException e) {
            String message = e.getMessage() == null ? "" : e.getMessage().lines().findFirst().orElse("");
            return new Result(Optional.empty(), List.of(path + " is not valid JSON (" + message + ")"), List.of());
        }
        try {
            JsonObject root = object(json, "the file");
            if (!root.has("format")) {
                throw new Refused("it has no format");
            }
            int format = integer(root, "format");
            if (format != FORMAT) {
                throw new Refused("it is format " + format + ", and this runtime reads format " + FORMAT
                        + "; export the plugin again from the same MCSuperMods as its runtime");
            }
            for (String key : root.keySet()) {
                if (!KEYS.contains(key)) {
                    warnings.add(path + ": '" + key + "' is not known to this runtime and is left alone");
                }
            }
            String game = string(root, "game");
            if (!ID.matcher(game).matches()) {
                throw new Refused("game: '" + game + "' is not a game id");
            }
            String name = root.has("name") ? string(root, "name") : game;
            String dimension = string(root, "dimension");
            if (!ID.matcher(dimension).matches()) {
                throw new Refused("dimension: '" + dimension + "' is not a dimension id");
            }
            Round round = round(object(root.get("round"), "round"));
            Optional<Pos> lobby = Optional.empty();
            if (root.has("lobby")) {
                try {
                    lobby = Optional.of(pos(object(root.get("lobby"), "lobby").get("spawn"), "lobby.spawn"));
                } catch (Refused r) {
                    errors.add(path + ": " + r.getMessage() + "; the lobby is left out");
                }
            }
            Optional<Protect> protect = Optional.empty();
            if (root.has("protect_blocks")) {
                try {
                    protect = Optional.of(protect(object(root.get("protect_blocks"), "protect_blocks")));
                } catch (Refused r) {
                    errors.add(path + ": " + r.getMessage() + "; protect_blocks is off");
                }
            }
            boolean noDeathScreen = flag(root, "no_death_screen", path, errors);
            boolean freshWorld = flag(root, "fresh_world", path, errors);
            Optional<Ban> ban = Optional.empty();
            if (root.has("real_time_ban")) {
                try {
                    ban = Optional.of(ban(object(root.get("real_time_ban"), "real_time_ban")));
                } catch (Refused r) {
                    errors.add(path + ": " + r.getMessage() + "; real_time_ban is off");
                }
            }
            List<ShopMenu> shops = new ArrayList<>();
            Optional<KitMenu> kits = Optional.empty();
            if (root.has("chest_menus")) {
                JsonArray menus;
                try {
                    menus = array(root.get("chest_menus"), "chest_menus");
                } catch (Refused r) {
                    errors.add(path + ": " + r.getMessage() + "; no chest menus");
                    menus = new JsonArray();
                }
                for (int i = 0; i < menus.size(); i++) {
                    String at = "chest_menus[" + i + "]";
                    try {
                        JsonObject menu = object(menus.get(i), at);
                        String what = string(menu, "what");
                        switch (what) {
                            case "shop" -> shops.add(shop(menu, at));
                            case "kit_choice" -> {
                                if (kits.isPresent()) {
                                    throw new Refused(at + ": a second kit choice");
                                }
                                kits = Optional.of(kitMenu(menu, at));
                            }
                            default -> throw new Refused(at + ".what: '" + what + "' is not shop or kit_choice");
                        }
                    } catch (Refused r) {
                        errors.add(path + ": " + r.getMessage() + "; that menu stays a dialog");
                    }
                }
            }
            return new Result(Optional.of(new GameFile(path, game, name, dimension, round, lobby, protect, noDeathScreen, freshWorld,
                    ban, shops, kits)), errors, warnings);
        } catch (Refused r) {
            return new Result(Optional.empty(), List.of(path + ": " + r.getMessage() + "; this game's Paper settings are off"),
                    warnings);
        }
    }

    private static Round round(JsonObject round) throws Refused {
        String objective = string(round, "objective");
        String state = string(round, "state");
        JsonObject states = object(round.get("states"), "round.states");
        Map<String, String> tags = stringMap(object(round.get("tags"), "round.tags"), "round.tags");
        for (String tag : List.of("player", "in", "out", "dead", "watching")) {
            if (!tags.containsKey(tag)) {
                throw new Refused("round.tags has no " + tag);
            }
        }
        Map<String, String> hooks = stringMap(object(round.get("hooks"), "round.hooks"), "round.hooks");
        if (hooks.isEmpty()) {
            throw new Refused("round.hooks is empty");
        }
        for (Map.Entry<String, String> hook : hooks.entrySet()) {
            String id = hook.getValue().startsWith("#") ? hook.getValue().substring(1) : hook.getValue();
            if (!ID.matcher(id).matches() || !id.endsWith("/" + hook.getKey())) {
                throw new Refused("round.hooks." + hook.getKey() + ": '" + hook.getValue() + "' is not a hook tag of the game");
            }
        }
        return new Round(objective, state, integer(states, "waiting"), integer(states, "countdown"), integer(states, "playing"),
                integer(states, "ending"), tags, hooks);
    }

    private static Protect protect(JsonObject protect) throws Refused {
        List<Box> breaks = boxes(protect, "break");
        List<Box> places = boxes(protect, "place");
        Optional<String> plotObjective = protect.has("plot_objective") ? Optional.of(string(protect, "plot_objective")) : Optional.empty();
        boolean plots = breaks.stream().anyMatch(b -> b.plot().isPresent()) || places.stream().anyMatch(b -> b.plot().isPresent());
        if (plots && plotObjective.isEmpty()) {
            throw new Refused("protect_blocks has plots but no plot_objective");
        }
        return new Protect(breaks, places, plotObjective);
    }

    private static List<Box> boxes(JsonObject parent, String key) throws Refused {
        List<Box> out = new ArrayList<>();
        if (!parent.has(key)) {
            return out;
        }
        JsonArray array = array(parent.get(key), "protect_blocks." + key);
        for (int i = 0; i < array.size(); i++) {
            String at = "protect_blocks." + key + "[" + i + "]";
            JsonObject box = object(array.get(i), at);
            Pos a = pos(box.get("min"), at + ".min");
            Pos b = pos(box.get("max"), at + ".max");
            Pos min = new Pos(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z));
            Pos max = new Pos(Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z));
            out.add(new Box(string(box, "what"), min, max, box.has("name") ? Optional.of(string(box, "name")) : Optional.empty(),
                    box.has("plot") ? OptionalInt.of(integer(box, "plot")) : OptionalInt.empty(),
                    box.has("team") ? Optional.of(string(box, "team")) : Optional.empty()));
        }
        return out;
    }

    private static Ban ban(JsonObject ban) throws Refused {
        int seconds = integer(ban, "seconds");
        if (seconds < 1) {
            throw new Refused("real_time_ban.seconds: " + seconds + " is not 1 or more");
        }
        String back = string(ban, "back");
        if (!ID.matcher(back).matches()) {
            throw new Refused("real_time_ban.back: '" + back + "' is not a function id");
        }
        return new Ban(seconds, string(ban, "tag"), string(ban, "until"), back);
    }

    private static ShopMenu shop(JsonObject menu, String at) throws Refused {
        JsonArray offers = array(menu.get("offers"), at + ".offers");
        List<Offer> list = new ArrayList<>();
        for (int j = 0; j < offers.size(); j++) {
            String where = at + ".offers[" + j + "]";
            JsonObject offer = object(offers.get(j), where);
            list.add(new Offer(integer(offer, "value"), stack(offer.get("cost"), where + ".cost"),
                    offer.has("cost_b") ? Optional.of(stack(offer.get("cost_b"), where + ".cost_b")) : Optional.empty(),
                    stack(offer.get("gives"), where + ".gives")));
        }
        return new ShopMenu(integer(menu, "shop"), string(menu, "name"), pos(menu.get("at"), at + ".at"),
                menu.has("team") ? Optional.of(string(menu, "team")) : Optional.empty(), string(menu, "trigger"), list);
    }

    private static KitMenu kitMenu(JsonObject menu, String at) throws Refused {
        JsonArray kits = array(menu.get("kits"), at + ".kits");
        List<Kit> list = new ArrayList<>();
        for (int j = 0; j < kits.size(); j++) {
            JsonObject kit = object(kits.get(j), at + ".kits[" + j + "]");
            String give = string(kit, "give");
            if (!ID.matcher(give).matches()) {
                throw new Refused(at + ".kits[" + j + "].give: '" + give + "' is not a function id");
            }
            list.add(new Kit(integer(kit, "value"), string(kit, "kit"), string(kit, "name"), string(kit, "icon"), give));
        }
        return new KitMenu(string(menu, "trigger"), string(menu, "kept"), list,
                menu.has("default_kit") ? Optional.of(string(menu, "default_kit")) : Optional.empty());
    }

    private static Stack stack(JsonElement json, String at) throws Refused {
        JsonObject stack = object(json, at);
        String item = string(stack, "item");
        if (!ID.matcher(item).matches()) {
            throw new Refused(at + ".item: '" + item + "' is not an item id");
        }
        int count = integer(stack, "count");
        if (count < 1) {
            throw new Refused(at + ".count: " + count + " is not 1 or more");
        }
        return new Stack(item, count, stack.has("components") ? Optional.of(stack.get("components")) : Optional.empty());
    }

    private static boolean flag(JsonObject root, String key, String path, List<String> errors) {
        if (!root.has(key)) {
            return false;
        }
        JsonElement value = root.get(key);
        if (value.isJsonPrimitive() && value.getAsJsonPrimitive().isBoolean()) {
            return value.getAsBoolean();
        }
        errors.add(path + ": " + key + " is not true or false; it is off");
        return false;
    }

    private static Map<String, String> stringMap(JsonObject object, String at) throws Refused {
        Map<String, String> out = new LinkedHashMap<>();
        for (String key : object.keySet()) {
            out.put(key, asString(object.get(key), at + "." + key));
        }
        return out;
    }

    private static Pos pos(JsonElement json, String at) throws Refused {
        if (json == null || !json.isJsonArray() || json.getAsJsonArray().size() != 3) {
            throw new Refused(at + ": not a position [x, y, z]");
        }
        JsonArray array = json.getAsJsonArray();
        return new Pos(asInt(array.get(0), at + "[0]"), asInt(array.get(1), at + "[1]"), asInt(array.get(2), at + "[2]"));
    }

    private static JsonObject object(JsonElement json, String at) throws Refused {
        if (json == null || !json.isJsonObject()) {
            throw new Refused(at + " is not an object");
        }
        return json.getAsJsonObject();
    }

    private static JsonArray array(JsonElement json, String at) throws Refused {
        if (json == null || !json.isJsonArray()) {
            throw new Refused(at + " is not a list");
        }
        return json.getAsJsonArray();
    }

    private static String string(JsonObject object, String key) throws Refused {
        return asString(object.get(key), key);
    }

    private static String asString(JsonElement json, String at) throws Refused {
        if (json == null || !json.isJsonPrimitive() || !json.getAsJsonPrimitive().isString()) {
            throw new Refused(at + " is missing or not text");
        }
        return json.getAsString();
    }

    private static int integer(JsonObject object, String key) throws Refused {
        return asInt(object.get(key), key);
    }

    private static int asInt(JsonElement json, String at) throws Refused {
        if (json == null || !json.isJsonPrimitive() || !json.getAsJsonPrimitive().isNumber()) {
            throw new Refused(at + " is missing or not a number");
        }
        JsonPrimitive primitive = json.getAsJsonPrimitive();
        double value = primitive.getAsDouble();
        if (value != Math.rint(value) || Math.abs(value) > Integer.MAX_VALUE) {
            throw new Refused(at + ": " + primitive + " is not a whole number");
        }
        return (int) value;
    }
}
