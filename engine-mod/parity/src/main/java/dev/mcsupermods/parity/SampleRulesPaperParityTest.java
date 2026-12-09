package dev.mcsupermods.parity;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.mcsupermods.parity.SampleCommunityGamesParityTest.StandIn;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.core.BlockPos;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.chat.ChatType;
import net.minecraft.network.chat.PlayerChatMessage;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.permissions.LevelBasedPermissionSet;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.phys.Vec3;

/**
 * Behaviour parity over {@code fixtures/sample-rules-paper} (ADR 0144 D11; plan {@code docs/PLAN-rules-on-paper.md}
 * B1105): the rule books that run on a Paper server, played on the real Fabric server by stand-in players. Vanilla and
 * Fabric API only (ADR 0033 D5).
 *
 * <p>The test has no scenario of its own: it reads the fixture's {@code scenarios.json} (format 1; the fixture's README is
 * its reference), which the parity build puts into this jar as {@code sample_rules_paper/scenarios.json}, and plays every
 * scenario of this run's column, one after another in the file's order, in the one world:
 *
 * <ul>
 *   <li>{@code fabric}: the content jar is loaded (the project's commands are registered). Today's routes: every rule
 *       book is a script, the games triggers reach it through the signal command, the plain gift is its command's own
 *       event (ADR 0144 A1).</li>
 *   <li>{@code datapack}: the fixture's vanilla data pack is loaded as a mod of its own, with no runtime. Only the rules
 *       on the function route play: the overlay's run functions in the games kinds' hook tags, and the tick function of
 *       the four player triggers (ADR 0144 A2 and A9).</li>
 * </ul>
 *
 * <p>The {@code paper} column is read by {@code tools/run-paper-server} (B1106), not here. Without the fixture in the run
 * the test passes at once and says so: its name matches the older filter {@code sample_rules_*}, which CI runs against
 * {@code fixtures/sample-rules}.
 *
 * <p>The stand-ins are {@link SampleCommunityGamesParityTest.StandIn}: real players without a client, who do not move or
 * fall by themselves, so a scenario moves them with {@code tp}. A scenario is a list of actions: a console command, a
 * thing a stand-in does (joining, leaving, respawning, chatting, typing a command, breaking a block, using a block, the
 * held item or a mob, clicking a slot), a wait in ticks, or an expectation: reads that are asked again each tick until
 * each has held once, within its ticks. A scenario that fails is reported with the read it stopped on and what the
 * player heard; its cleanup still runs, its players leave, and the next scenario starts. The test fails at the end with
 * every failed scenario, and logs one line a scenario and the count ({@code [msm_parity] sample rules paper ...}).
 */
public class SampleRulesPaperParityTest {
    static final String NAMESPACE = "msm_sample_rules_paper";
    private static final String SCENARIOS = "sample_rules_paper/scenarios.json";
    private static final String LOG = "[msm_parity] sample rules paper ";
    /** The ticks an expectation is given when it names none. */
    private static final int WITHIN = 40;
    /** The ticks the world's own readiness reads are given (chunks forced and ticking). */
    private static final int WORLD_WITHIN = 400;
    /** With {@code MSM_PARITY_ECHO} set, every console command and its result is logged (for writing scenarios). */
    private static final boolean ECHO = System.getenv("MSM_PARITY_ECHO") != null;
    /** With {@code MSM_PARITY_SCENARIOS} set, the scenarios are read from that file, not from this jar (the same use). */
    private static final String FILE = System.getenv("MSM_PARITY_SCENARIOS");

    /** The column of this run, or null when the fixture is not in it. */
    private static String column(MinecraftServer server) {
        boolean pack = server.getFunctions().get(Identifier.fromNamespaceAndPath(NAMESPACE, "reward")).isPresent();
        if (!pack) {
            return null;
        }
        // The content jar registers the project's commands; a data pack has none.
        return server.getCommands().getDispatcher().getRoot().getChild("rp_gift") == null ? "datapack" : "fabric";
    }

    @GameTest(maxTicks = 40000)
    public void scenarios(GameTestHelper helper) {
        MinecraftServer server = helper.getLevel().getServer();
        String column = column(server);
        if (column == null) {
            System.out.println(LOG + "skipped: " + NAMESPACE + " is not in this run");
            helper.succeed();
            return;
        }
        JsonObject file = read();
        helper.assertValueEqual(file.get("format").getAsInt(), 1, "the scenarios' format");
        helper.assertValueEqual(file.get("namespace").getAsString(), NAMESPACE, "the scenarios' namespace");
        Run run = new Run(helper, column, file);
        helper.onEachTick(run::tick);
        helper.succeedWhen(() -> helper.assertTrue(run.done, "playing " + run.where()));
    }

    private static JsonObject read() {
        if (FILE != null) {
            try {
                return JsonParser.parseString(Files.readString(Path.of(FILE), StandardCharsets.UTF_8)).getAsJsonObject();
            } catch (IOException e) {
                throw new IllegalStateException("cannot read " + FILE, e);
            }
        }
        try (InputStream in = SampleRulesPaperParityTest.class.getClassLoader().getResourceAsStream(SCENARIOS)) {
            if (in == null) {
                throw new IllegalStateException("no " + SCENARIOS + " in the parity jar");
            }
            return JsonParser.parseReader(new InputStreamReader(in, StandardCharsets.UTF_8)).getAsJsonObject();
        } catch (IOException e) {
            throw new IllegalStateException("cannot read " + SCENARIOS, e);
        }
    }

    /** Whether {@code entry} is for {@code column}: an entry without {@code columns} is for every column. */
    private static boolean inColumn(JsonObject entry, String column) {
        if (!entry.has("columns")) {
            return true;
        }
        for (JsonElement name : entry.getAsJsonArray("columns")) {
            if (name.getAsString().equals(column)) {
                return true;
            }
        }
        return false;
    }

    private static List<JsonObject> objects(JsonElement array) {
        List<JsonObject> out = new ArrayList<>();
        if (array != null) {
            for (JsonElement entry : array.getAsJsonArray()) {
                out.add(entry.getAsJsonObject());
            }
        }
        return out;
    }

    private static List<String> strings(JsonElement array) {
        List<String> out = new ArrayList<>();
        if (array != null) {
            for (JsonElement entry : array.getAsJsonArray()) {
                out.add(entry.getAsString());
            }
        }
        return out;
    }

    /** One scenario failed: the message is the scenario's line in the report. */
    private static final class ScenarioFailure extends RuntimeException {
        ScenarioFailure(String message) {
            super(message);
        }
    }

    /** The run: the world's setup, then every scenario of the column, a few actions a tick. */
    private static final class Run {
        private final GameTestHelper helper;
        private final MinecraftServer server;
        private final String column;
        private final List<String> worldSetup;
        private final List<JsonObject> worldReady;
        private final List<JsonObject> scenarios = new ArrayList<>();
        /** The stand-ins online, by name; a scenario's players leave at its end. */
        private final Map<String, StandIn> players = new LinkedHashMap<>();
        final List<String> failures = new ArrayList<>();
        int played;
        boolean done;

        private boolean worldMade;
        private boolean worldIsReady;
        private int index;
        private JsonObject scenario;
        private List<JsonObject> actions;
        private int action;
        /** The ticks the action now running has waited. */
        private int waited;
        /** The ticks this run has taken, the world's setup among them. */
        private int ticks;
        /** The reads of the expectation now running that have not held yet. */
        private List<JsonObject> open;
        private boolean broken;

        Run(GameTestHelper helper, String column, JsonObject file) {
            this.helper = helper;
            this.server = helper.getLevel().getServer();
            this.column = column;
            JsonObject world = file.getAsJsonObject("world");
            this.worldSetup = strings(world.get("setup"));
            this.worldReady = objects(world.get("ready"));
            for (JsonObject entry : objects(file.get("scenarios"))) {
                if (inColumn(entry, column)) {
                    scenarios.add(entry);
                }
            }
        }

        String where() {
            if (!worldIsReady) {
                return "the world's setup";
            }
            return scenario == null ? "between scenarios" : scenario.get("id").getAsString() + ", action " + (action + 1);
        }

        void tick() {
            if (done || broken) {
                return;
            }
            ticks++;
            try {
                for (StandIn player : List.copyOf(players.values())) {
                    player.tick();
                }
                if (!worldIsReady) {
                    world();
                    return;
                }
                if (scenario == null && !next()) {
                    return;
                }
                try {
                    while (scenario != null && step()) {
                        action++;
                        waited = 0;
                        open = null;
                        if (action >= actions.size()) {
                            finish(null);
                        }
                    }
                } catch (ScenarioFailure failure) {
                    finish(failure.getMessage());
                }
            } catch (RuntimeException e) {
                // A failed test ticks once more after its failure, and a second failure would replace the first
                // one's message: run nothing after one.
                broken = true;
                throw e;
            }
        }

        /** The world's setup commands once, then its readiness reads until each holds. */
        private void world() {
            if (!worldMade) {
                worldMade = true;
                for (String command : worldSetup) {
                    run(command);
                }
                open = new ArrayList<>(worldReady);
                return;
            }
            open.removeIf(this::holds);
            if (open.isEmpty()) {
                worldIsReady = true;
                open = null;
                waited = 0;
                return;
            }
            helper.assertTrue(++waited <= WORLD_WITHIN, "the world was not ready within " + WORLD_WITHIN + " ticks: " + open);
        }

        /** Starts the next scenario; false when there is none left. */
        private boolean next() {
            if (index >= scenarios.size()) {
                System.out.println(LOG + column + ": " + (played - failures.size()) + " of " + played + " scenarios green in "
                        + ticks + " ticks");
                // Thrown from the tick, a failure ends the test at once with this message.
                helper.assertTrue(failures.isEmpty(), failures.size() + " of " + played + " scenarios failed in the " + column
                        + " column: " + String.join(" | ", failures));
                done = true;
                return false;
            }
            scenario = scenarios.get(index++);
            actions = new ArrayList<>();
            for (JsonObject entry : objects(scenario.get("actions"))) {
                if (inColumn(entry, column)) {
                    actions.add(entry);
                }
            }
            action = 0;
            waited = 0;
            open = null;
            return true;
        }

        /** Ends the scenario: its cleanup, its players gone, its line in the log. */
        private void finish(String failure) {
            String id = scenario.get("id").getAsString();
            for (String command : strings(scenario.get("cleanup"))) {
                run(command);
            }
            for (StandIn player : List.copyOf(players.values())) {
                player.close();
            }
            players.clear();
            played++;
            if (failure == null) {
                System.out.println(LOG + column + " ok " + id);
            } else {
                failures.add(id + ": " + failure);
                System.out.println(LOG + column + " FAILED " + id + ": " + failure);
            }
            scenario = null;
        }

        /** Runs the action now due; true when it is done, false to be called again on the next tick. */
        private boolean step() {
            JsonObject entry = actions.get(action);
            if (entry.has("console")) {
                run(entry.get("console").getAsString());
                return true;
            }
            if (entry.has("wait")) {
                return waited++ >= entry.get("wait").getAsInt();
            }
            if (entry.has("expect")) {
                if (open == null) {
                    open = new ArrayList<>();
                    for (JsonObject read : objects(entry.get("expect"))) {
                        if (inColumn(read, column)) {
                            open.add(read);
                        }
                    }
                }
                open.removeIf(this::holds);
                if (open.isEmpty()) {
                    return true;
                }
                int within = entry.has("within") ? entry.get("within").getAsInt() : WITHIN;
                if (++waited > within) {
                    throw new ScenarioFailure("action " + (action + 1) + ", not within " + within + " ticks: " + describe(open));
                }
                return false;
            }
            if (entry.has("player")) {
                does(entry);
                return true;
            }
            throw new ScenarioFailure("action " + (action + 1) + " is none of console, player, wait and expect: " + entry);
        }

        // What a stand-in does ----------------------------------------------------------------------

        private StandIn standIn(String name) {
            StandIn player = players.get(name);
            if (player == null) {
                throw new ScenarioFailure("action " + (action + 1) + ": " + name + " is not online");
            }
            return player;
        }

        private static BlockPos pos(JsonObject entry) {
            JsonArray at = entry.getAsJsonArray("at");
            return new BlockPos(at.get(0).getAsInt(), at.get(1).getAsInt(), at.get(2).getAsInt());
        }

        private Entity tagged(String tag) {
            for (ServerLevel level : server.getAllLevels()) {
                for (Entity entity : level.getAllEntities()) {
                    if (entity.entityTags().contains(tag)) {
                        return entity;
                    }
                }
            }
            throw new ScenarioFailure("action " + (action + 1) + ": no entity is tagged " + tag);
        }

        private void does(JsonObject entry) {
            String name = entry.get("player").getAsString();
            String does = entry.get("does").getAsString();
            if (does.equals("join")) {
                if (players.containsKey(name)) {
                    throw new ScenarioFailure("action " + (action + 1) + ": " + name + " is online already");
                }
                // A player without a saved place joins at the world spawn.
                Vec3 spawn = Vec3.atBottomCenterOf(helper.getLevel().getRespawnData().pos());
                players.put(name, new StandIn(helper, name, spawn));
                return;
            }
            StandIn player = standIn(name);
            switch (does) {
                case "leave" -> {
                    player.close();
                    players.remove(name);
                }
                case "respawn" -> player.respawn();
                case "chat" -> {
                    // As the network handler does for a chat packet (ParityEars.chat).
                    ServerPlayer sender = player.player();
                    server.getPlayerList().broadcastChatMessage(PlayerChatMessage.system(entry.get("text").getAsString()), sender,
                            ChatType.bind(ChatType.CHAT, sender));
                    player.answer();
                }
                case "command" -> player.command(entry.get("text").getAsString());
                case "break" -> {
                    player.standOnGround();
                    player.startBreaking(pos(entry));
                }
                case "use_on" -> player.useOn(pos(entry));
                case "use_item" -> player.useItem();
                case "interact" -> player.interact(tagged(entry.get("entity").getAsString()));
                case "click" -> {
                    ServerPlayer clicker = player.player();
                    clicker.containerMenu.clicked(entry.get("slot").getAsInt(), 0, ContainerInput.PICKUP, clicker);
                    clicker.containerMenu.broadcastChanges();
                    player.answer();
                }
                default -> throw new ScenarioFailure("action " + (action + 1) + ": a player cannot \"" + does + "\"");
            }
        }

        // Reads -------------------------------------------------------------------------------------

        /** The server's own source in the overworld, permission level 4, output suppressed. */
        private CommandSourceStack console() {
            return server.createCommandSourceStack().withLevel(helper.getLevel()).withPermission(LevelBasedPermissionSet.GAMEMASTER)
                    .withSuppressedOutput();
        }

        /** Runs {@code command} as the server; its result, or {@link Integer#MIN_VALUE} when it failed. */
        private int run(String command) {
            AtomicInteger result = new AtomicInteger(Integer.MIN_VALUE);
            CommandSourceStack source = console().withCallback((success, value) -> result.set(success ? value : Integer.MIN_VALUE));
            server.getCommands().performPrefixedCommand(source, command);
            if (ECHO) {
                System.out.println(LOG + "echo " + (result.get() == Integer.MIN_VALUE ? "failed" : result.get()) + " <- " + command);
            }
            return result.get();
        }

        /** A command's count: its result, or 0 when it failed (as {@code clear} and {@code execute if} fail on none). */
        private int count(String command) {
            int result = run(command);
            return result == Integer.MIN_VALUE ? 0 : result;
        }

        private boolean holds(JsonObject read) {
            if (read.has("test")) {
                return run("execute " + read.get("test").getAsString()) > 0;
            }
            if (read.has("count")) {
                return count("execute if entity " + read.get("count").getAsString()) == read.get("is").getAsInt();
            }
            if (read.has("items")) {
                return count("clear " + read.get("of").getAsString() + " " + read.get("items").getAsString() + " 0") == read.get("is")
                        .getAsInt();
            }
            if (read.has("heard")) {
                String text = read.get("heard").getAsString();
                return standIn(read.get("by").getAsString()).chat.stream().anyMatch(line -> line.contains(text));
            }
            if (read.has("not_heard")) {
                String text = read.get("not_heard").getAsString();
                return standIn(read.get("by").getAsString()).chat.stream().noneMatch(line -> line.contains(text));
            }
            if (read.has("title")) {
                return standIn(read.get("by").getAsString()).titles.contains(read.get("title").getAsString());
            }
            if (read.has("dialogs")) {
                return standIn(read.get("by").getAsString()).dialogs >= read.get("dialogs").getAsInt();
            }
            throw new ScenarioFailure("action " + (action + 1) + ": a read is none of test, count, items, heard, not_heard, title and "
                    + "dialogs: " + read);
        }

        /** The reads that did not hold, each with what was there instead where the test can say. */
        private String describe(List<JsonObject> reads) {
            List<String> out = new ArrayList<>();
            for (JsonObject read : reads) {
                String text = read.toString();
                if (read.has("count")) {
                    text += " (was " + count("execute if entity " + read.get("count").getAsString()) + ")";
                } else if (read.has("items")) {
                    text += " (was " + count("clear " + read.get("of").getAsString() + " " + read.get("items").getAsString() + " 0") + ")";
                } else if (read.has("by") && players.containsKey(read.get("by").getAsString())) {
                    StandIn player = players.get(read.get("by").getAsString());
                    List<String> chat = player.chat;
                    text += " (heard " + chat.subList(Math.max(0, chat.size() - 24), chat.size()) + ", titles " + player.titles
                            + ", dialogs " + player.dialogs + ")";
                }
                out.add(text);
            }
            return String.join("; ", out);
        }
    }
}
