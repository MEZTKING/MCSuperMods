package dev.mcsupermods.parity;

import com.mojang.authlib.GameProfile;
import io.netty.channel.embedded.EmbeddedChannel;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.BooleanSupplier;
import java.util.function.Supplier;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.advancements.AdvancementHolder;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.GlobalPos;
import net.minecraft.core.UUIDUtil;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.component.DataComponents;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.Connection;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.PacketFlow;
import net.minecraft.network.protocol.common.ClientboundKeepAlivePacket;
import net.minecraft.network.protocol.common.ServerboundKeepAlivePacket;
import net.minecraft.network.protocol.game.ClientboundBundlePacket;
import net.minecraft.network.protocol.game.ClientboundPlayerPositionPacket;
import net.minecraft.network.protocol.game.ClientboundSystemChatPacket;
import net.minecraft.network.protocol.game.ServerboundAcceptTeleportationPacket;
import net.minecraft.network.protocol.game.ServerboundClientCommandPacket;
import net.minecraft.network.protocol.game.ServerboundMovePlayerPacket;
import net.minecraft.network.protocol.game.ServerboundPlayerActionPacket;
import net.minecraft.network.protocol.game.ServerboundPlayerLoadedPacket;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.CommonListenerCookie;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.component.LodestoneTracker;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.BedBlock;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.scores.PlayerTeam;

/**
 * Behaviour parity over {@code fixtures/sample-community-games} (ADR 0132; plan {@code docs/PLAN-game-studio.md} B736): the
 * Game and map Studio's first four game types, each made by its library starter in a project of its own (a mod has one
 * game, ADR 0132 D6), played on the real server by stand-in players. Vanilla and Fabric API only (ADR 0033 D5).
 *
 * <p>One test a game, and one game a run: every game acts on every player ({@code @a}), so two games in one world, or
 * two tests of one game in one batch, would play each other's rounds. CI runs each test with its own game's jar and the
 * filter {@code msm_parity_tests:sample_community_games_parity_test_<game>_*}, once on the content jar (the runtime
 * nested; the games need none of it) and once on the vanilla data pack as a mod of its own ({@code --no-runtime}): the
 * games are plain data pack files, so both runs expect the same. A test fails at once when its game is not loaded.
 *
 * <p>The stand-in players are the B720 spike's (K20): a real {@link ServerPlayer} on a vanilla {@code Connection} inside a
 * Netty {@code EmbeddedChannel} (as {@link ParityEars}), which each tick runs its network listener's own {@code tick()} and
 * answers what a client answers at once: keep-alives, teleport confirmations and the end of loading (after joining and
 * after each respawn). They act through the handlers a client's packets reach: respawning by the client command, breaking
 * a block by the start-breaking action; a kill is {@code hurtServer} with a player's melee damage source, which scores and
 * credits as a hit does (K20). The stand-ins have no client, so they do not move or fall by themselves: where a player
 * would walk or fall, the test moves them (a {@code tp}, which the stand-in confirms). The games' positions are world
 * positions (their arenas near 0 0), not test-relative ones, and the games' waits are game time; where a test would
 * otherwise wait out a ten second countdown it sets the countdown's holder to 1 (the round itself is not shortened).
 *
 * <ul>
 *   <li>{@link #lifestealAKillMovesAHeartAndAPlayerWithNoneIsKeptOutForATime}: a kill moves a heart from the loser to the
 *       winner and the most health follows; a player at zero is kept out as a spectator and comes back after the
 *       fixture's 5 seconds with 3 hearts; the last one with hearts wins, the hearts are forgotten and the next round
 *       counts down.</li>
 *   <li>{@link #manhuntTheCompassFollowsTheRunnerAndTheHuntEndsAtTheRunnersDeath}: the hunter is held for the head start
 *       and gets the Tracker, which points at the runner and turns to each new place within a second; the runner's
 *       death wins the hunt for the hunters.</li>
 *   <li>{@link #bedWarsABrokenBedStopsRespawnsAndTheLastTeamWins}: a generator fills to its cap and stops; a player of a
 *       team whose bed stands comes back at the base after 5 seconds with the kit; a broken bed stops that; the last team
 *       wins, everyone goes back to the lobby and the islands are placed again (a bridge gone, the bed back).</li>
 *   <li>{@link #spleefABrokenFloorDropsAPlayerOutAndTheLastOneWins}: the floor is rebuilt at a round's start, the shovel
 *       breaks the snow at once with no drop, a player below the floor is out, the last one up wins, everyone goes back
 *       to the balcony and the next round fills the hole again.</li>
 * </ul>
 */
public final class SampleCommunityGamesParityTest {
    private static final Game LIFESTEAL = new Game("msm_sample_lifesteal", "lifesteal");
    private static final Game MANHUNT = new Game("msm_sample_manhunt", "manhunt");
    private static final Game BED_WARS = new Game("msm_sample_bed_wars", "bed_wars");
    private static final Game SPLEEF = new Game("msm_sample_spleef", "spleef");

    /** A game's states, as {@code #<path>.state} holds them. */
    private static final int WAITING = 0;
    private static final int COUNTDOWN = 1;
    private static final int PLAYING = 2;
    private static final int ENDING = 3;

    /** One game of the fixture: its namespace and the id path of its {@code msm:game}. */
    record Game(String namespace, String path) {
        String objective() {
            return namespace + ".msm_game";
        }

        /** An objective of the game's mechanics, {@code <ns>.msm_<name>}. */
        String mechanic(String name) {
            return namespace + ".msm_" + name;
        }

        /** The game's entity tag {@code <ns>.game.<path>.<name>}. */
        String tag(String name) {
            return namespace + ".game." + path + "." + name;
        }

        String function(String name) {
            return namespace + ":msm_games/game/" + path + "/" + name;
        }

        Integer holder(GameTestHelper helper, String name) {
            return SampleGameModesParityTest.score(helper.getLevel().getServer(), "#" + path + "." + name, objective());
        }

        int state(GameTestHelper helper) {
            Integer state = holder(helper, "state");
            return state == null ? -1 : state;
        }

        void setHolder(GameTestHelper helper, String name, int value) {
            run(helper, "scoreboard players set #" + path + "." + name + " " + objective() + " " + value);
        }

        /** Fails the test when this game's data is not loaded (the run has another game's jar). */
        void require(GameTestHelper helper) {
            boolean loaded = helper.getLevel().getServer().getFunctions().get(Identifier.parse(function("tick"))).isPresent();
            helper.assertTrue(loaded, "the game " + namespace + ":" + path + " is not loaded: run this test with its own jar");
        }

        AdvancementHolder firstJoin(GameTestHelper helper) {
            Identifier id = Identifier.fromNamespaceAndPath(namespace, "msm_games/first_join");
            AdvancementHolder holder = helper.getLevel().getServer().getAdvancements().get(id);
            helper.assertTrue(holder != null, "no advancement " + id);
            return holder;
        }
    }

    // Stand-in players (B720 K20) -----------------------------------------------------------------

    /** A stand-in player: a real {@link ServerPlayer} whose client the test plays. */
    static final class StandIn implements AutoCloseable {
        final String name;
        final UUID id;
        private final MinecraftServer server;
        private final EmbeddedChannel channel;
        /** The system chat lines the player was sent, in order. */
        final List<String> chat = new ArrayList<>();
        private int sequence = 1;

        StandIn(GameTestHelper helper, String name, Vec3 at) {
            this.name = name;
            this.server = helper.getLevel().getServer();
            this.id = UUIDUtil.createOfflinePlayerUUID(name);
            GameProfile profile = new GameProfile(id, name);
            CommonListenerCookie cookie = CommonListenerCookie.createInitial(profile, false);
            ServerPlayer player = new ServerPlayer(server, helper.getLevel(), profile, cookie.clientInformation());
            Connection connection = new Connection(PacketFlow.SERVERBOUND);
            channel = new EmbeddedChannel(connection);
            server.getPlayerList().placeNewPlayer(connection, player, cookie);
            player.snapTo(at.x, at.y, at.z);
            player().connection.handleAcceptPlayerLoad(new ServerboundPlayerLoadedPacket());
            answer();
        }

        /** The player now (a respawn makes a new one on the same connection). */
        ServerPlayer player() {
            ServerPlayer player = server.getPlayerList().getPlayer(id);
            if (player == null) {
                throw new IllegalStateException("the stand-in " + name + " is not online");
            }
            return player;
        }

        /** What a client does each tick: its listener's tick, then the answers to what it was sent. */
        void tick() {
            ServerPlayer player = player();
            if (!player.isRemoved()) {
                player.connection.tick();
            }
            answer();
        }

        /** Reads what the player was sent; answers keep-alives and teleports, keeps the chat lines. */
        void answer() {
            channel.flushOutbound();
            List<Packet<?>> packets = new ArrayList<>();
            for (Object message = channel.readOutbound(); message != null; message = channel.readOutbound()) {
                if (message instanceof Packet<?> packet) {
                    open(packet, packets);
                }
            }
            ServerPlayer player = player();
            for (Packet<?> packet : packets) {
                switch (packet) {
                    case ClientboundKeepAlivePacket k -> player.connection.handleKeepAlive(new ServerboundKeepAlivePacket(k.getId()));
                    case ClientboundPlayerPositionPacket p -> player.connection.handleAcceptTeleportPacket(
                            new ServerboundAcceptTeleportationPacket(p.id(), player.getX(), player.getY(), player.getZ(), player.getYRot(),
                                    player.getXRot()));
                    case ClientboundSystemChatPacket c when !c.overlay() -> chat.add(c.content().getString());
                    default -> {}
                }
            }
        }

        private static void open(Packet<?> packet, List<Packet<?>> out) {
            if (packet instanceof ClientboundBundlePacket bundle) {
                bundle.subPackets().forEach(p -> open(p, out));
            } else {
                out.add(packet);
            }
        }

        /** The respawn button: the client command, then the end of loading. */
        void respawn() {
            player().connection.handleClientCommand(new ServerboundClientCommandPacket(ServerboundClientCommandPacket.Action.PERFORM_RESPAWN));
            player().connection.handleAcceptPlayerLoad(new ServerboundPlayerLoadedPacket());
            answer();
        }

        /**
         * Says it stands on the ground, as a client's movement packets do (the server takes a player's footing from them;
         * off the ground a player breaks blocks at a fifth of the speed).
         */
        void standOnGround() {
            player().connection.handleMovePlayer(new ServerboundMovePlayerPacket.StatusOnly(true, false));
            answer();
        }

        /** Starts breaking the block at {@code pos} from above, as a click does. */
        void startBreaking(BlockPos pos) {
            answer();
            player().connection.handlePlayerAction(new ServerboundPlayerActionPacket(
                    ServerboundPlayerActionPacket.Action.START_DESTROY_BLOCK, pos, Direction.UP, sequence++));
            answer();
        }

        boolean has(String tag) {
            return player().entityTags().contains(tag);
        }

        GameType mode() {
            return player().gameMode.getGameModeForPlayer();
        }

        boolean heard(String line) {
            return chat.contains(line);
        }

        @Override
        public void close() {
            ServerPlayer player = server.getPlayerList().getPlayer(id);
            if (player != null) {
                server.getPlayerList().remove(player);
            }
            channel.close();
        }
    }

    // Steps ---------------------------------------------------------------------------------------

    /** A step: returns true when done, false to be called again on the next tick. */
    @FunctionalInterface
    interface Step {
        boolean run();
    }

    /**
     * Runs {@code steps} in order on the test's ticks, the stand-ins ticked first each tick: each step is called once a
     * tick until it returns true, and the next starts on the following tick (so the server's own tick, with the game's
     * functions, runs between two steps). A failed assertion fails the test at once; the last step closes the players.
     */
    private static void steps(GameTestHelper helper, List<StandIn> players, List<Step> steps) {
        int[] at = {0};
        helper.onEachTick(() -> {
            if (at[0] >= steps.size()) {
                return;
            }
            for (StandIn player : players) {
                player.tick();
            }
            if (steps.get(at[0]).run()) {
                at[0]++;
            }
        });
        helper.succeedWhen(() -> helper.assertTrue(at[0] == steps.size(), "waiting at step " + (at[0] + 1) + " of " + steps.size()));
    }

    private static Step once(Runnable body) {
        return () -> {
            body.run();
            return true;
        };
    }

    private static Step waitTicks(int ticks) {
        int[] left = {ticks};
        return () -> left[0]-- <= 0;
    }

    /** A step that waits until {@code done}, failing with {@code what} after {@code ticks} ticks. */
    private static Step within(GameTestHelper helper, int ticks, String what, BooleanSupplier done) {
        int[] waited = {0};
        return () -> {
            if (done.getAsBoolean()) {
                return true;
            }
            helper.assertTrue(++waited[0] <= ticks, "not within " + ticks + " ticks: " + what);
            return false;
        };
    }

    /** A step that waits until every player's first join has run (the world setup's first-join advancement). */
    private static Step untilJoined(GameTestHelper helper, Game game, StandIn... players) {
        return within(helper, 100, "the first joins of " + game.namespace, () -> {
            AdvancementHolder firstJoin = game.firstJoin(helper);
            for (StandIn player : players) {
                if (!player.player().getAdvancements().getOrStartProgress(firstJoin).isDone()) {
                    return false;
                }
            }
            return true;
        });
    }

    /**
     * A step that has {@code killer} land a killing blow on {@code victim} (a melee hit's damage source, K20), again each
     * tick while the victim is still protected after joining or respawning.
     */
    private static Step kill(GameTestHelper helper, StandIn killer, StandIn victim) {
        return kill(helper, () -> killer, () -> victim);
    }

    /** As {@link #kill(GameTestHelper, StandIn, StandIn)}, the players read when the step runs (roles dealt in the round). */
    private static Step kill(GameTestHelper helper, Supplier<StandIn> killer, Supplier<StandIn> victim) {
        return within(helper, 100, "a killing blow", () -> {
            ServerPlayer target = victim.get().player();
            ServerLevel level = (ServerLevel) target.level();
            target.hurtServer(level, level.damageSources().playerAttack(killer.get().player()), 1000.0f);
            return target.isDeadOrDying();
        });
    }

    /** A step that waits until the game is in {@code state}. */
    private static Step untilState(GameTestHelper helper, Game game, int state, int ticks) {
        return within(helper, ticks, game.path + " in state " + state, () -> game.state(helper) == state);
    }

    /** A step that waits for the countdown and cuts it to its last second. */
    private static Step shortenCountdown(GameTestHelper helper, Game game) {
        return within(helper, 100, game.path + " counting down", () -> {
            if (game.state(helper) != COUNTDOWN) {
                return false;
            }
            game.setHolder(helper, "time", 1);
            return true;
        });
    }

    // Reading the world ---------------------------------------------------------------------------

    private static int run(GameTestHelper helper, String command) {
        return SampleGameModesParityTest.run(helper, command);
    }

    private static Integer score(GameTestHelper helper, StandIn player, String objective) {
        return SampleGameModesParityTest.score(helper.getLevel().getServer(), player.name, objective);
    }

    private static double maxHealth(StandIn player) {
        return player.player().getAttribute(Attributes.MAX_HEALTH).getBaseValue();
    }

    private static String teamOf(GameTestHelper helper, StandIn player) {
        PlayerTeam team = helper.getLevel().getServer().getScoreboard().getPlayersTeam(player.name);
        return team == null ? null : team.getName();
    }

    private static int count(StandIn player, Item item) {
        return SampleGameModesParityTest.count(player.player(), item);
    }

    private static void assertAt(GameTestHelper helper, StandIn player, double x, double y, double z, String what) {
        ServerPlayer p = player.player();
        helper.assertTrue(Math.abs(p.getX() - x) < 0.01 && Math.abs(p.getY() - y) < 0.01 && Math.abs(p.getZ() - z) < 0.01,
                what + ": " + player.name + " at " + p.position() + ", not " + x + " " + y + " " + z);
    }

    /** Every item of {@code item} within {@code radius} of the block centre at {@code x y z}. */
    private static int itemsNear(GameTestHelper helper, double x, double y, double z, double radius, Item item) {
        AABB box = new AABB(x, y, z, x, y, z).inflate(radius);
        int total = 0;
        for (ItemEntity entity : helper.getLevel().getEntitiesOfClass(ItemEntity.class, box, e -> e.getItem().is(item))) {
            total += entity.getItem().getCount();
        }
        return total;
    }

    private static boolean isBed(GameTestHelper helper, BlockPos pos) {
        return helper.getLevel().getBlockState(pos).getBlock() instanceof BedBlock;
    }

    private static String nameOf(GameTestHelper helper, BlockPos pos) {
        return BuiltInRegistries.BLOCK.getKey(helper.getLevel().getBlockState(pos).getBlock()).toString();
    }

    /** The place the Tracker in the player's main hand points at, or {@code null}. */
    private static GlobalPos tracked(StandIn player) {
        ItemStack held = player.player().getMainHandItem();
        LodestoneTracker tracker = held.get(DataComponents.LODESTONE_TRACKER);
        return tracker == null ? null : tracker.target().orElse(null);
    }

    // Lifesteal -----------------------------------------------------------------------------------

    /**
     * Lifesteal with three players. A round starts once two are on (its countdown cut short); everyone has 10 hearts and
     * the most health of 20. Amy kills Ben: Amy has 11 hearts and a most of 22, Ben 9 and 18, kept through his respawn.
     * Cat is set to one heart and killed: she has none left, is told so, is kept out as a spectator (tags {@code ran_out},
     * {@code kept_out} and {@code out}) and is back after the fixture's 5 seconds of game time (100 ticks) in survival with
     * 3 hearts and a most of 6, said in chat. Ben and Cat at one heart each are killed in turn: Amy is the last one with
     * hearts and wins; the round's end forgets the hearts (most health 20 again, no score) and the next round counts down.
     */
    @GameTest(maxTicks = 1200)
    public void lifestealAKillMovesAHeartAndAPlayerWithNoneIsKeptOutForATime(GameTestHelper helper) {
        Game game = LIFESTEAL;
        game.require(helper);
        String hearts = game.mechanic("hearts");
        StandIn amy = new StandIn(helper, "ls_amy", new Vec3(4.5, 100, 4.5));
        StandIn ben = new StandIn(helper, "ls_ben", new Vec3(6.5, 100, 4.5));
        StandIn cat = new StandIn(helper, "ls_cat", new Vec3(8.5, 100, 4.5));
        List<StandIn> players = List.of(amy, ben, cat);
        long[] keptOutAt = {0};
        steps(helper, players, List.of(
                untilJoined(helper, game, amy, ben, cat),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    for (StandIn p : players) {
                        helper.assertTrue(p.has(game.tag("in")), p.name + " is not in the round");
                        helper.assertValueEqual(score(helper, p, hearts), 10, p.name + "'s hearts at the start");
                        helper.assertValueEqual(maxHealth(p), 20.0, p.name + "'s most health at the start");
                        helper.assertValueEqual(p.mode(), GameType.SURVIVAL, p.name + "'s game mode");
                    }
                }),
                kill(helper, amy, ben),
                waitTicks(1),
                once(() -> {
                    helper.assertValueEqual(score(helper, amy, hearts), 11, "the winner's hearts after a kill");
                    helper.assertValueEqual(maxHealth(amy), 22.0, "the winner's most health after a kill");
                    helper.assertValueEqual(score(helper, ben, hearts), 9, "the loser's hearts after a kill");
                    helper.assertValueEqual(maxHealth(ben), 18.0, "the loser's most health after a kill");
                    helper.assertTrue(amy.heard("ls_amy took a heart from ls_ben."), "no line for the heart taken: " + amy.chat);
                    ben.respawn();
                }),
                within(helper, 5, "ben respawned in the round", () -> !ben.has(game.tag("dead"))),
                once(() -> {
                    helper.assertValueEqual(maxHealth(ben), 18.0, "the loser's most health after respawning");
                    helper.assertValueEqual(ben.mode(), GameType.SURVIVAL, "ben after respawning");
                    run(helper, "scoreboard players set ls_cat " + hearts + " 1");
                }),
                kill(helper, amy, cat),
                waitTicks(1),
                once(() -> {
                    keptOutAt[0] = helper.getLevel().getGameTime();
                    helper.assertValueEqual(score(helper, cat, hearts), 0, "cat's hearts at zero");
                    helper.assertValueEqual(score(helper, amy, hearts), 12, "amy's hearts after a second kill");
                    helper.assertValueEqual(maxHealth(amy), 24.0, "amy's most health after a second kill");
                    for (String tag : List.of("ran_out", "kept_out", "out")) {
                        helper.assertTrue(cat.has(game.tag(tag)), "cat is not tagged " + tag);
                    }
                    helper.assertFalse(cat.has(game.tag("in")), "cat is still in the round at zero hearts");
                    helper.assertValueEqual(cat.mode(), GameType.SPECTATOR, "cat at zero hearts");
                    helper.assertTrue(amy.heard("ls_cat has no hearts left."), "no line for no hearts left: " + amy.chat);
                    helper.assertValueEqual(game.state(helper), PLAYING, "the round with two players in");
                    cat.respawn();
                }),
                within(helper, 5, "cat respawned", () -> !cat.has(game.tag("dead"))),
                once(() -> helper.assertValueEqual(cat.mode(), GameType.SPECTATOR, "cat after respawning while kept out")),
                within(helper, 140, "cat back after the time kept out", () -> cat.has(game.tag("in"))),
                once(() -> {
                    long away = helper.getLevel().getGameTime() - keptOutAt[0];
                    helper.assertTrue(away >= 95 && away <= 125, "cat came back after " + away + " ticks, not about 100");
                    helper.assertFalse(cat.has(game.tag("kept_out")), "cat still kept out");
                    helper.assertValueEqual(cat.mode(), GameType.SURVIVAL, "cat back in the round");
                    helper.assertValueEqual(score(helper, cat, hearts), 3, "cat's hearts when back");
                    helper.assertValueEqual(maxHealth(cat), 6.0, "cat's most health when back");
                    helper.assertTrue(amy.heard("ls_cat is back with 3 hearts."), "no line for cat's return: " + amy.chat);
                    run(helper, "scoreboard players set ls_ben " + hearts + " 1");
                    run(helper, "scoreboard players set ls_cat " + hearts + " 1");
                }),
                kill(helper, amy, ben),
                waitTicks(1),
                once(() -> {
                    helper.assertTrue(ben.has(game.tag("out")), "ben is not out at zero hearts");
                    helper.assertValueEqual(game.state(helper), PLAYING, "the round with amy and cat in");
                }),
                kill(helper, amy, cat),
                waitTicks(1),
                once(() -> {
                    helper.assertValueEqual(game.state(helper), ENDING, "the round after the last one with hearts is left");
                    helper.assertTrue(amy.has(game.tag("winner")), "amy did not win");
                    helper.assertFalse(ben.has(game.tag("winner")) || cat.has(game.tag("winner")), "a loser won");
                    helper.assertTrue(amy.heard("ls_amy won the round of Lifesteal!"), "no winner's line: " + amy.chat);
                    // The round's end forgets the hearts.
                    for (StandIn p : players) {
                        helper.assertValueEqual(maxHealth(p), 20.0, p.name + "'s most health after the round");
                        helper.assertTrue(score(helper, p, hearts) == null, p.name + " still has hearts after the round");
                    }
                    ben.respawn();
                    cat.respawn();
                }),
                // After the ending (5 seconds) the next round counts down at once.
                untilState(helper, game, COUNTDOWN, 140),
                once(() -> {
                    for (StandIn p : players) {
                        helper.assertValueEqual(p.mode(), GameType.SURVIVAL, p.name + " before the next round");
                        helper.assertFalse(p.has(game.tag("out")), p.name + " still out before the next round");
                    }
                    game.setHolder(helper, "state", WAITING);
                    players.forEach(StandIn::close);
                })));
    }

    // Manhunt -------------------------------------------------------------------------------------

    /**
     * Manhunt with two players. An operator's {@code start} begins the countdown (cut short); one player is dealt the
     * runner and joins the runner's team, the other the hunters'. The hunter is held still for the head start (speed 0)
     * and holds the Tracker, which points at the runner's block and, when the runner moves, at the new place within a
     * second. The head start ends ("Go! Hunters can move.", speed back). The hunter kills the runner: the hunters win at
     * once, and after the ending everyone stays where they are with the round's tags gone.
     */
    @GameTest(maxTicks = 1200)
    public void manhuntTheCompassFollowsTheRunnerAndTheHuntEndsAtTheRunnersDeath(GameTestHelper helper) {
        Game game = MANHUNT;
        game.require(helper);
        StandIn one = new StandIn(helper, "mh_amy", new Vec3(4.5, 100, 4.5));
        StandIn two = new StandIn(helper, "mh_ben", new Vec3(6.5, 100, 4.5));
        List<StandIn> players = List.of(one, two);
        StandIn[] runner = {null};
        StandIn[] hunter = {null};
        Vec3[] hunterAt = {null};
        String tracker = "minecraft:compass[minecraft:custom_data~{msm_tracker_" + game.namespace + ":1b}]";
        steps(helper, players, List.of(
                untilJoined(helper, game, one, two),
                once(() -> {
                    helper.assertValueEqual(game.state(helper), WAITING, "the hunt before its start");
                    run(helper, "function " + game.function("start"));
                    helper.assertValueEqual(game.state(helper), COUNTDOWN, "the hunt after its start");
                    game.setHolder(helper, "time", 1);
                }),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    for (StandIn p : players) {
                        if (p.has(game.tag("role.runner"))) {
                            runner[0] = p;
                        } else if (p.has(game.tag("role.hunter"))) {
                            hunter[0] = p;
                        }
                    }
                    helper.assertTrue(runner[0] != null && hunter[0] != null && runner[0] != hunter[0], "not one runner and one hunter");
                    helper.assertValueEqual(teamOf(helper, runner[0]), game.namespace + ".manhunt.runner", "the runner's team");
                    helper.assertValueEqual(teamOf(helper, hunter[0]), game.namespace + ".manhunt.hunters", "the hunter's team");
                    helper.assertTrue(hunter[0].has(game.tag("held")), "the hunter is not held for the head start");
                    helper.assertValueEqual(hunter[0].player().getAttributeValue(Attributes.MOVEMENT_SPEED), 0.0, "the held hunter's speed");
                    helper.assertTrue(SampleGameModesParityTest.test(helper, "items entity " + hunter[0].name + " weapon.mainhand " + tracker),
                            "the hunter does not hold the Tracker");
                    helper.assertFalse(SampleGameModesParityTest.test(helper, "items entity " + runner[0].name + " container.* " + tracker),
                            "the runner has a Tracker");
                    run(helper, "tp " + runner[0].name + " 20.5 100 30.5");
                }),
                within(helper, 30, "the Tracker pointing at the runner at 20 100 30",
                        () -> GlobalPos.of(Level.OVERWORLD, new BlockPos(20, 100, 30)).equals(tracked(hunter[0]))),
                once(() -> run(helper, "tp " + runner[0].name + " -15.5 110 40.5")),
                within(helper, 30, "the Tracker turning to the runner at -16 110 40",
                        () -> GlobalPos.of(Level.OVERWORLD, new BlockPos(-16, 110, 40)).equals(tracked(hunter[0]))),
                once(() -> game.setHolder(helper, "head_start", 1)),
                within(helper, 30, "the head start's end", () -> !hunter[0].has(game.tag("held"))),
                once(() -> {
                    helper.assertTrue(hunter[0].player().getAttributeValue(Attributes.MOVEMENT_SPEED) > 0.0, "the hunter is still held");
                    helper.assertTrue(hunter[0].heard("Go! Hunters can move."), "no line for the head start's end: " + hunter[0].chat);
                    hunterAt[0] = hunter[0].player().position();
                }),
                kill(helper, () -> hunter[0], () -> runner[0]),
                waitTicks(1),
                once(() -> {
                    helper.assertValueEqual(game.state(helper), ENDING, "the hunt after the runner's death");
                    helper.assertTrue(hunter[0].has(game.tag("winner")), "the hunter did not win");
                    helper.assertFalse(runner[0].has(game.tag("winner")), "the runner won by dying");
                    helper.assertTrue(hunter[0].chat.stream().anyMatch(line -> line.endsWith(" won the round of Manhunt!")
                            && line.contains(hunter[0].name)), "no winner's line: " + hunter[0].chat);
                    runner[0].respawn();
                }),
                untilState(helper, game, WAITING, 140),
                once(() -> {
                    for (StandIn p : players) {
                        helper.assertFalse(p.has(game.tag("in")) || p.has(game.tag("player")), p.name + " keeps the round's tags");
                    }
                    assertAt(helper, hunter[0], hunterAt[0].x, hunterAt[0].y, hunterAt[0].z, "the hunter stays where they are");
                    players.forEach(StandIn::close);
                })));
    }

    // Bed Wars-style ------------------------------------------------------------------------------

    /** A team's island in the fixture's four-team arena (corner -23 98 -23). */
    private record Base(String team, BlockPos bedFoot, Vec3 spawn) {}

    private static final Base RED = new Base("red", new BlockPos(20, 101, 0), new Vec3(18.5, 101, 0.5));
    private static final Base BLUE = new Base("blue", new BlockPos(-20, 101, 0), new Vec3(-17.5, 101, 0.5));
    /** Red's iron generator (every 2 seconds, at most 32). */
    private static final Vec3 RED_IRON = new Vec3(19.5, 101, 2.5);
    /** A block of a bridge across the gap between the middle island and red's. */
    private static final BlockPos BRIDGE = new BlockPos(9, 100, 0);
    private static final Vec3 LOBBY = new Vec3(0.5, 101, 0.5);
    /** A place on the middle island away from its generators, where blue fights red. */
    private static final Vec3 MIDDLE = new Vec3(-1.5, 101, 2.5);

    /**
     * Bed Wars-style with two players (four teams; two players are split into red and blue). The first join places the
     * islands with every bed; both wait in the lobby on the middle island in adventure mode. A round starts (its
     * countdown cut short): each is sent to their island in survival with the starter kit. Red's iron generator, given a
     * stack of 30 as if it had run a minute, fills to 32 and stops there. Red kills blue on the middle island while blue's bed stands: blue
     * waits as a spectator and is back at blue's island 5 seconds later with the kit. Red breaks blue's bed (both halves
     * go; the game says so the next second) and kills blue again: blue is out, red is the last team and wins. After the
     * ending everyone is back in the lobby in adventure mode and the islands are placed again: blue's bed stands, red's
     * bridge is gone and so are the generator's items.
     */
    @GameTest(maxTicks = 1600)
    public void bedWarsABrokenBedStopsRespawnsAndTheLastTeamWins(GameTestHelper helper) {
        Game game = BED_WARS;
        game.require(helper);
        StandIn one = new StandIn(helper, "bw_amy", new Vec3(4.5, 100, 4.5));
        StandIn two = new StandIn(helper, "bw_ben", new Vec3(6.5, 100, 4.5));
        List<StandIn> players = List.of(one, two);
        StandIn[] red = {null};
        StandIn[] blue = {null};
        String team = game.namespace + ".bed_wars.";
        steps(helper, players, List.of(
                untilJoined(helper, game, one, two),
                once(() -> {
                    helper.assertTrue(isBed(helper, RED.bedFoot) && isBed(helper, BLUE.bedFoot), "the islands' beds were not placed");
                    helper.assertValueEqual(helper.getLevel().getRespawnData().pos(), new BlockPos(0, 101, 0), "the world spawn");
                }),
                within(helper, 40, "both players in the lobby", () -> players.stream().allMatch(p -> p.player().position().equals(LOBBY))),
                once(() -> players.forEach(p -> helper.assertValueEqual(p.mode(), GameType.ADVENTURE, p.name + " in the lobby"))),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    for (StandIn p : players) {
                        String name = teamOf(helper, p);
                        if ((team + RED.team).equals(name)) {
                            red[0] = p;
                        } else if ((team + BLUE.team).equals(name)) {
                            blue[0] = p;
                        }
                    }
                    helper.assertTrue(red[0] != null && blue[0] != null, "the two players are not split into red and blue");
                    assertAt(helper, red[0], RED.spawn.x, RED.spawn.y, RED.spawn.z, "red sent to its island");
                    assertAt(helper, blue[0], BLUE.spawn.x, BLUE.spawn.y, BLUE.spawn.z, "blue sent to its island");
                    for (StandIn p : players) {
                        helper.assertValueEqual(p.mode(), GameType.SURVIVAL, p.name + " in the round");
                        helper.assertValueEqual(count(p, Items.WOODEN_SWORD), 1, p.name + "'s starter kit");
                    }
                    // A bridge red built, and the iron the generator has dropped in a minute.
                    run(helper, "setblock " + BRIDGE.getX() + " " + BRIDGE.getY() + " " + BRIDGE.getZ() + " minecraft:red_wool");
                    run(helper, "summon minecraft:item " + RED_IRON.x + " " + RED_IRON.y + " " + RED_IRON.z
                            + " {Item:{id:\"minecraft:iron_ingot\",count:30},Motion:[0.0d,0.0d,0.0d]}");
                }),
                within(helper, 120, "red's iron generator filling to 32",
                        () -> itemsNear(helper, RED_IRON.x, RED_IRON.y, RED_IRON.z, 1.5, Items.IRON_INGOT) >= 32),
                waitTicks(60),
                once(() -> {
                    helper.assertValueEqual(itemsNear(helper, RED_IRON.x, RED_IRON.y, RED_IRON.z, 1.5, Items.IRON_INGOT), 32,
                            "red's iron 3 seconds after reaching its cap");
                    // Blue crosses to the middle island, so what blue drops there is not under blue's spawn.
                    run(helper, "tp " + blue[0].name + " " + MIDDLE.x + " " + MIDDLE.y + " " + MIDDLE.z);
                }),
                kill(helper, () -> red[0], () -> blue[0]),
                waitTicks(1),
                once(() -> {
                    helper.assertTrue(blue[0].has(game.tag("team_base.waiting")), "blue is not waiting to come back");
                    helper.assertTrue(blue[0].has(game.tag("in")), "blue is out with its bed standing");
                    helper.assertValueEqual(blue[0].mode(), GameType.SPECTATOR, "blue while waiting");
                    helper.assertTrue(blue[0].heard("You come back at your base in 5 seconds."), "no line for the wait: " + blue[0].chat);
                    blue[0].respawn();
                }),
                within(helper, 140, "blue back at its island", () -> !blue[0].has(game.tag("team_base.waiting"))),
                once(() -> {
                    helper.assertValueEqual(blue[0].mode(), GameType.SURVIVAL, "blue back in the round");
                    assertAt(helper, blue[0], BLUE.spawn.x, BLUE.spawn.y, BLUE.spawn.z, "blue back at its island");
                    helper.assertValueEqual(count(blue[0], Items.WOODEN_SWORD), 1, "blue's kit after respawning");
                    helper.assertTrue(red[0].player().gameMode.destroyBlock(BLUE.bedFoot), "red could not break blue's bed");
                    for (Direction side : Direction.Plane.HORIZONTAL) {
                        helper.assertFalse(isBed(helper, BLUE.bedFoot.relative(side)), "half of blue's bed is left");
                    }
                    helper.assertFalse(isBed(helper, BLUE.bedFoot), "blue's bed stands after breaking");
                }),
                within(helper, 30, "the game seeing blue's bed broken", () -> Integer.valueOf(0).equals(game.holder(helper, "bed.1"))),
                once(() -> helper.assertTrue(red[0].heard("Blue's bed was broken: its players no longer come back."),
                        "no line for the broken bed: " + red[0].chat)),
                kill(helper, () -> red[0], () -> blue[0]),
                waitTicks(1),
                once(() -> {
                    helper.assertTrue(blue[0].has(game.tag("out")), "blue is not out with its bed broken");
                    helper.assertFalse(blue[0].has(game.tag("team_base.waiting")), "blue waits to come back with no bed");
                    helper.assertValueEqual(game.state(helper), ENDING, "the round with one team left");
                    helper.assertTrue(red[0].has(game.tag("winner")), "red did not win");
                    helper.assertFalse(blue[0].has(game.tag("winner")), "blue won");
                    helper.assertTrue(red[0].chat.stream().anyMatch(line -> line.endsWith(" won the round of Bed Wars!")
                            && line.contains(red[0].name)), "no winner's line: " + red[0].chat);
                    blue[0].respawn();
                }),
                untilState(helper, game, WAITING, 140),
                once(() -> {
                    for (StandIn p : players) {
                        assertAt(helper, p, LOBBY.x, LOBBY.y, LOBBY.z, p.name + " back in the lobby");
                        helper.assertValueEqual(p.mode(), GameType.ADVENTURE, p.name + " back in the lobby");
                        helper.assertTrue(teamOf(helper, p) == null, p.name + " is still on a team");
                    }
                    helper.assertTrue(isBed(helper, BLUE.bedFoot) && isBed(helper, RED.bedFoot), "the beds were not placed again");
                    helper.assertValueEqual(nameOf(helper, BRIDGE), "minecraft:air", "red's bridge after the islands were placed again");
                    helper.assertValueEqual(itemsNear(helper, RED_IRON.x, RED_IRON.y, RED_IRON.z, 1.5, Items.IRON_INGOT), 0,
                            "red's iron after the islands were placed again");
                    game.setHolder(helper, "state", WAITING);
                    players.forEach(StandIn::close);
                })));
    }

    // Spleef --------------------------------------------------------------------------------------

    /** The snow floor's height and the middle of its hole the test makes before the round. */
    private static final int FLOOR_Y = 100;
    private static final BlockPos OLD_HOLE = new BlockPos(0, FLOOR_Y, 0);
    private static final Vec3 BALCONY = new Vec3(0.5, 103, -15.5);

    /**
     * Spleef with two players. The first join places the arena; both wait on the balcony in adventure mode. A hole left
     * in the floor is filled when the round starts (after its own 5 second countdown); everyone is spread over the floor
     * and gets the shovel. Amy walks up to Ben and breaks the snow under him: at once, with no drop (block drops off for
     * the round), while the shovel does not break a stone block. Ben falls through into the water below the floor: he fell out and
     * is a spectator, Amy is the last one up and wins. After the ending both are back on the balcony, block drops are on
     * again, and the next round fills the hole Ben fell through.
     */
    @GameTest(maxTicks = 1600)
    public void spleefABrokenFloorDropsAPlayerOutAndTheLastOneWins(GameTestHelper helper) {
        Game game = SPLEEF;
        game.require(helper);
        StandIn amy = new StandIn(helper, "sp_amy", new Vec3(4.5, 100, 4.5));
        StandIn ben = new StandIn(helper, "sp_ben", new Vec3(6.5, 100, 4.5));
        List<StandIn> players = List.of(amy, ben);
        BlockPos[] hole = {null};
        steps(helper, players, List.of(
                untilJoined(helper, game, amy, ben),
                within(helper, 40, "both players on the balcony", () -> players.stream().allMatch(p -> p.player().position().equals(BALCONY))),
                once(() -> {
                    helper.assertValueEqual(nameOf(helper, OLD_HOLE), "minecraft:snow_block", "the floor placed at the first join");
                    players.forEach(p -> helper.assertValueEqual(p.mode(), GameType.ADVENTURE, p.name + " on the balcony"));
                    run(helper, "setblock " + OLD_HOLE.getX() + " " + OLD_HOLE.getY() + " " + OLD_HOLE.getZ() + " minecraft:air");
                }),
                untilState(helper, game, PLAYING, 200),
                once(() -> {
                    helper.assertValueEqual(nameOf(helper, OLD_HOLE), "minecraft:snow_block", "the floor rebuilt at the round's start");
                    helper.assertValueEqual(run(helper, "gamerule block_drops"), 0, "block drops during the round");
                    for (StandIn p : players) {
                        ServerPlayer player = p.player();
                        helper.assertTrue(p.has(game.tag("in")), p.name + " is not in the round");
                        helper.assertTrue(Math.abs(player.getY() - (FLOOR_Y + 1)) < 0.01 && Math.abs(player.getX()) <= 12
                                && Math.abs(player.getZ()) <= 12, p.name + " was not spread over the floor: " + player.position());
                    }
                }),
                within(helper, 5, "both players given the shovel",
                        () -> players.stream().allMatch(p -> count(p, Items.DIAMOND_SHOVEL) == 1)),
                once(() -> {
                    players.forEach(p -> helper.assertValueEqual(p.mode(), GameType.ADVENTURE, p.name + " on the floor"));
                    ServerPlayer target = ben.player();
                    hole[0] = BlockPos.containing(target.getX(), FLOOR_Y, target.getZ());
                    int side = hole[0].getX() <= 0 ? 2 : -2;
                    run(helper, "tp sp_amy " + (hole[0].getX() + side + 0.5) + " " + (FLOOR_Y + 1) + " " + (hole[0].getZ() + 0.5));
                }),
                once(() -> {
                    // The shovel breaks only snow: not a stone block beside Amy on the floor.
                    amy.standOnGround();
                    BlockPos stone = hole[0].offset(hole[0].getX() <= 0 ? 1 : -1, 1, 0);
                    run(helper, "setblock " + stone.getX() + " " + stone.getY() + " " + stone.getZ() + " minecraft:stone");
                    amy.startBreaking(stone);
                    helper.assertValueEqual(nameOf(helper, stone), "minecraft:stone", "the stone after the shovel's click");
                    run(helper, "setblock " + stone.getX() + " " + stone.getY() + " " + stone.getZ() + " minecraft:air");
                    helper.assertValueEqual(nameOf(helper, hole[0]), "minecraft:snow_block", "the snow under ben");
                    amy.startBreaking(hole[0]);
                    helper.assertValueEqual(nameOf(helper, hole[0]), "minecraft:air", "the snow under ben after one click");
                }),
                waitTicks(2),
                once(() -> {
                    helper.assertValueEqual(itemsNear(helper, hole[0].getX() + 0.5, FLOOR_Y, hole[0].getZ() + 0.5, 3, Items.SNOWBALL)
                            + itemsNear(helper, hole[0].getX() + 0.5, FLOOR_Y, hole[0].getZ() + 0.5, 3, Items.SNOW_BLOCK), 0,
                            "drops from the broken snow");
                    // Ben falls through the hole into the water at the bottom of the pit.
                    run(helper, "tp sp_ben " + (hole[0].getX() + 0.5) + " " + (FLOOR_Y - 3) + " " + (hole[0].getZ() + 0.5));
                }),
                within(helper, 5, "ben out after falling", () -> ben.has(game.tag("out"))),
                waitTicks(1),
                once(() -> {
                    helper.assertValueEqual(ben.mode(), GameType.SPECTATOR, "ben after falling out");
                    helper.assertTrue(amy.heard("sp_ben fell out."), "no line for the fall: " + amy.chat);
                    helper.assertValueEqual(game.state(helper), ENDING, "the round with one player up");
                    helper.assertTrue(amy.has(game.tag("winner")), "amy did not win");
                    helper.assertFalse(ben.has(game.tag("winner")), "ben won");
                    helper.assertTrue(amy.heard("sp_amy won the round of Spleef!"), "no winner's line: " + amy.chat);
                }),
                untilState(helper, game, WAITING, 140),
                once(() -> {
                    for (StandIn p : players) {
                        assertAt(helper, p, BALCONY.x, BALCONY.y, BALCONY.z, p.name + " back on the balcony");
                        helper.assertValueEqual(p.mode(), GameType.ADVENTURE, p.name + " back on the balcony");
                    }
                    helper.assertValueEqual(run(helper, "gamerule block_drops"), 1, "block drops after the round");
                    helper.assertValueEqual(nameOf(helper, hole[0]), "minecraft:air", "the hole before the next round");
                }),
                untilState(helper, game, PLAYING, 200),
                once(() -> {
                    helper.assertValueEqual(nameOf(helper, hole[0]), "minecraft:snow_block", "the hole after the next round's start");
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
    }
}
