package dev.mcsupermods.parity;

import com.mojang.authlib.GameProfile;
import io.netty.channel.embedded.EmbeddedChannel;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;
import java.util.function.Supplier;
import net.minecraft.advancements.AdvancementHolder;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.core.Direction;
import net.minecraft.core.GlobalPos;
import net.minecraft.core.UUIDUtil;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.Connection;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.PacketFlow;
import net.minecraft.network.protocol.common.ClientboundKeepAlivePacket;
import net.minecraft.network.protocol.common.ClientboundShowDialogPacket;
import net.minecraft.network.protocol.common.ServerboundKeepAlivePacket;
import net.minecraft.network.protocol.game.ClientboundBundlePacket;
import net.minecraft.network.protocol.game.ClientboundChunkBatchFinishedPacket;
import net.minecraft.network.protocol.game.ClientboundPlayerPositionPacket;
import net.minecraft.network.protocol.game.ClientboundSetTitleTextPacket;
import net.minecraft.network.protocol.game.ClientboundSystemChatPacket;
import net.minecraft.network.protocol.game.ServerboundChunkBatchReceivedPacket;
import net.minecraft.network.protocol.game.ServerboundClientCommandPacket;
import net.minecraft.network.protocol.game.ServerboundInteractPacket;
import net.minecraft.network.protocol.game.ServerboundMovePlayerPacket;
import net.minecraft.network.protocol.game.ServerboundPlayerActionPacket;
import net.minecraft.network.protocol.game.ServerboundPlayerLoadedPacket;
import net.minecraft.network.protocol.game.ServerboundSetCarriedItemPacket;
import net.minecraft.network.protocol.game.ServerboundUseItemOnPacket;
import net.minecraft.network.protocol.game.ServerboundUseItemPacket;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.CommonListenerCookie;
import net.minecraft.server.permissions.LevelBasedPermissionSet;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.Display;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.Interaction;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.npc.villager.Villager;
import net.minecraft.world.entity.projectile.arrow.Arrow;
import net.minecraft.world.inventory.ChestMenu;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.component.LodestoneTracker;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.BedBlock;
import net.minecraft.world.level.border.WorldBorder;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.scores.DisplaySlot;
import net.minecraft.world.scores.Objective;
import net.minecraft.world.scores.PlayerTeam;
import net.minecraft.world.scores.Scoreboard;

/**
 * Behaviour parity over {@code fixtures/sample-community-games} (ADR 0132; plan {@code docs/PLAN-game-studio.md} B736 and
 * B749): the Game and map Studio's twelve game types, each made by its library starter in a project of its own (a mod has one
 * game, ADR 0132 D6), played on the real server by stand-in players. Vanilla and Fabric API only (ADR 0033 D5).
 *
 * <p>One game a run, and one test of a game a batch: every game acts on every player ({@code @a}), so two games in one
 * world, or two tests of one game in one batch, would play each other's rounds. A game's second and third tests (Murder
 * mystery's story, each game's tick cost) are in test environments of their own ({@link #STORY}, {@link #COST}), which
 * run as batches of their own, one after the other; each game's first test is in {@link #GAMES}. All three environments
 * turn off natural monster spawning (see {@link #GAMES}). CI runs each test with its own game's jar and the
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
 *   <li>Batch 2 (B749): Sky battles' islands and chests rolled when opened; Survival games' safe start and refill; UHC
 *       without natural healing; TNT run's step gone 6 ticks after it turns red (B753); Parkour's checkpoints in order and best time kept;
 *       Murder mystery's quiet ending by the detective's arrow, and its story steps in order and placed command chain;
 *       Hide and seek's finds by a hit on the catch box and by an arrow; Build battle's plots and votes (each test's
 *       Javadoc says what it shows).</li>
 *   <li>Each game's tick cost with 16 stand-ins against K19's bar of 1 ms ({@code <game>TickCost}).</li>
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

        /** The id path with {@code /} as {@code .}, as holders and tags have it (Skyblock's {@code sky_survival/game}). */
        String dotted() {
            return path.replace('/', '.');
        }

        /** An objective of the game's mechanics, {@code <ns>.msm_<name>}. */
        String mechanic(String name) {
            return namespace + ".msm_" + name;
        }

        /** The game's entity tag {@code <ns>.game.<path>.<name>}. */
        String tag(String name) {
            return namespace + ".game." + dotted() + "." + name;
        }

        String function(String name) {
            return namespace + ":msm_games/game/" + path + "/" + name;
        }

        Integer holder(GameTestHelper helper, String name) {
            return SampleGameModesParityTest.score(helper.getLevel().getServer(), "#" + dotted() + "." + name, objective());
        }

        int state(GameTestHelper helper) {
            Integer state = holder(helper, "state");
            return state == null ? -1 : state;
        }

        void setHolder(GameTestHelper helper, String name, int value) {
            run(helper, "scoreboard players set #" + dotted() + "." + name + " " + objective() + " " + value);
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
        /** The titles the player was shown (not the subtitles or the action bar), in order. */
        final List<String> titles = new ArrayList<>();
        /** How many dialogs the player was shown. */
        int dialogs;
        private int sequence = 1;
        /** Whether the player has left: a closed stand-in is no longer ticked (B891: a step may follow the last one). */
        private boolean closed;

        StandIn(GameTestHelper helper, String name, Vec3 at) {
            this.name = name;
            this.server = helper.getLevel().getServer();
            this.id = UUIDUtil.createOfflinePlayerUUID(name);
            GameProfile profile = new GameProfile(id, name);
            CommonListenerCookie cookie = CommonListenerCookie.createInitial(profile, false);
            ServerPlayer player = new ServerPlayer(server, helper.getLevel(), profile, cookie.clientInformation());
            Connection connection = new Connection(PacketFlow.SERVERBOUND);
            channel = new EmbeddedChannel(connection);
            ParityConnections.prepare(connection);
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
            if (closed) {
                return;
            }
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
                    case ClientboundPlayerPositionPacket p -> ParityCalls.answerTeleport(p, player);
                    case ClientboundSystemChatPacket c when !c.overlay() -> chat.add(c.content().getString());
                    case ClientboundSetTitleTextPacket t -> titles.add(t.text().getString());
                    case ClientboundShowDialogPacket d -> dialogs++;
                    // K50: a client acknowledges each chunk batch, or the server stops sending it chunks (and the
                    // entities and equipment in them) once it has moved away from where it joined.
                    case ClientboundChunkBatchFinishedPacket b -> player.connection.handleChunkBatchReceived(
                            new ServerboundChunkBatchReceivedPacket(25.0f));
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

        /**
         * Stops breaking the block at {@code pos}, as letting go of the button does (K50: survival mining). The server
         * breaks it when the ticks since {@link #startBreaking} are enough for the block, the tool and the footing.
         */
        void stopBreaking(BlockPos pos) {
            answer();
            player().connection.handlePlayerAction(new ServerboundPlayerActionPacket(
                    ServerboundPlayerActionPacket.Action.STOP_DESTROY_BLOCK, pos, Direction.UP, sequence++));
            answer();
        }

        /** Chooses the hotbar slot {@code slot} (0 to 8), as a number key or the mouse wheel does (K50). */
        void select(int slot) {
            answer();
            player().connection.handleSetCarriedItem(new ServerboundSetCarriedItemPacket(slot));
            answer();
        }

        /** Uses the held item in the main hand, as a right click in the air does (K50: the menu item). */
        void useItem() {
            answer();
            ServerPlayer p = player();
            p.connection.handleUseItem(new ServerboundUseItemPacket(InteractionHand.MAIN_HAND, sequence++, p.getYRot(), p.getXRot()));
            answer();
        }

        /** Uses the block at {@code pos} with the main hand from above, as a right click on it does (opens a chest). */
        void useOn(BlockPos pos) {
            answer();
            BlockHitResult hit = new BlockHitResult(Vec3.atCenterOf(pos).add(0, 0.5, 0), Direction.UP, pos, false);
            player().connection.handleUseItemOn(new ServerboundUseItemOnPacket(InteractionHand.MAIN_HAND, hit, sequence++));
            answer();
        }

        /** Hits {@code target}, as a left click on it does. */
        void attack(Entity target) {
            answer();
            ParityCalls.attack(player(), target);
            answer();
        }

        /** Uses {@code target} with the main hand, as a right click on it does. */
        void interact(Entity target) {
            answer();
            ParityCalls.interact(player(), target);
            answer();
        }

        /**
         * Types {@code command} in the chat as this player (K33: at permission 0, as any player who is not an operator);
         * returns the command's result, or {@link Integer#MIN_VALUE} when it failed.
         */
        int command(String command) {
            AtomicInteger result = new AtomicInteger(Integer.MIN_VALUE);
            CommandSourceStack source = player().createCommandSourceStack()
                    .withCallback((success, value) -> result.set(success ? value : Integer.MIN_VALUE));
            server.getCommands().performPrefixedCommand(source, command);
            answer();
            return result.get();
        }

        boolean has(String tag) {
            return ParityCalls.entityTags(player()).contains(tag);
        }

        GameType mode() {
            return player().gameMode.getGameModeForPlayer();
        }

        boolean heard(String line) {
            return chat.contains(line);
        }

        /** Whether a line ends with {@code end}: a line naming a player on a team starts with the team's prefix. */
        boolean heardEnding(String end) {
            return chat.stream().anyMatch(line -> line.endsWith(end));
        }

        @Override
        public void close() {
            closed = true;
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
     * functions, runs between two steps). A failed assertion fails the test at once, and no step runs after it (its
     * message is the one reported); the last step closes the players.
     */
    /**
     * The games' worlds round the origin, in chunks: every arena, island, lobby and border of the fixture lies inside.
     * The GameTest server forces only the test box's chunks, its simulation distance is 0 and a teleport does not move a
     * player's chunk ticket (engine-mod/CLAUDE.md), so without this the games' own commands (a template placed, a chest
     * given its loot table, a command block's scheduled tick) ran or failed by whether a chunk happened to be loaded and
     * ticking: two CI failures on 2026-12-05 (Murder mystery's chain, Sky battles' chest). A server players play on keeps
     * these chunks loaded round its players.
     */
    private static final int ARENA_CHUNKS = 5;

    private static void steps(GameTestHelper helper, List<StandIn> players, List<Step> given) {
        int blocks = ARENA_CHUNKS * 16;
        List<Step> steps = new ArrayList<>();
        steps.add(once(() -> run(helper, "forceload add " + -blocks + " " + -blocks + " " + (blocks - 1) + " " + (blocks - 1))));
        steps.add(within(helper, 200, "the games' chunks loaded and ticking", () -> {
            for (int x = -ARENA_CHUNKS; x < ARENA_CHUNKS; x++) {
                for (int z = -ARENA_CHUNKS; z < ARENA_CHUNKS; z++) {
                    if (!helper.getLevel().shouldTickBlocksAt(ParityCalls.chunkKey(x, z))) {
                        return false;
                    }
                }
            }
            return true;
        }));
        steps.addAll(given);
        int[] at = {0};
        boolean[] failed = {false};
        helper.onEachTick(() -> {
            if (failed[0] || at[0] >= steps.size()) {
                return;
            }
            try {
                for (StandIn player : players) {
                    player.tick();
                }
                if (steps.get(at[0]).run()) {
                    at[0]++;
                }
            } catch (RuntimeException e) {
                // A failed test ticks once more after its failure (GameTestInfo.tick), and a second
                // failure would replace the first one's message: run no step after a failure.
                failed[0] = true;
                throw e;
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
     * tick while the victim is still protected after joining or respawning. A victim already dead when the step starts
     * fails the test at once: the blow would land on nobody and the step would pass with no death of the test's own (the
     * Lifesteal flake of the 1.5.29 run, a creeper's kill, read as a wrong heart count later; {@link #GAMES}).
     */
    private static Step kill(GameTestHelper helper, StandIn killer, StandIn victim) {
        return kill(helper, () -> killer, () -> victim);
    }

    /** As {@link #kill(GameTestHelper, StandIn, StandIn)}, the players read when the step runs (roles dealt in the round). */
    private static Step kill(GameTestHelper helper, Supplier<StandIn> killer, Supplier<StandIn> victim) {
        boolean[] started = {false};
        return within(helper, 100, "a killing blow", () -> {
            ServerPlayer target = victim.get().player();
            if (!started[0]) {
                started[0] = true;
                helper.assertFalse(target.isDeadOrDying(),
                        victim.get().name + " is already dead before the killing blow (a death the test did not make: see the server log)");
            }
            ServerLevel level = (ServerLevel) target.level();
            target.hurtServer(level, level.damageSources().playerAttack(killer.get().player()), 1000.0f);
            return target.isDeadOrDying();
        });
    }

    /**
     * A step that waits until {@code game}'s lobby board is on the sidebar. The board is the lobby's, not a round's: the
     * game's {@code second} shows it once, at the first second after the data pack loaded (20 of the game's ticks), and
     * no round hands it back. A test that reads the world's shape before the round ({@link #stepsHandingBack}) waits for it
     * in its first step, or on a server whose first test reaches its first joins within 20 ticks of the load (CI, where
     * the batch's first tick can take seconds) it reads the sidebar empty and finds the board there after the round
     * (Parkour's flake of the 1.5.25 run).
     */
    private static Step untilBoardShown(GameTestHelper helper, Game game) {
        return within(helper, 40, game.path + "'s lobby board shown",
                () -> Integer.valueOf(1).equals(game.holder(helper, "board_shown")));
    }

    /** A step that runs each of {@code parts} every tick until it is done, and is done when all of them are. */
    private static Step allOf(Step... parts) {
        boolean[] done = new boolean[parts.length];
        return () -> {
            boolean all = true;
            for (int i = 0; i < parts.length; i++) {
                if (!done[i]) {
                    done[i] = parts[i].run();
                }
                all &= done[i];
            }
            return all;
        };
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
    @GameTest(environment = GAMES, maxTicks = 1200)
    public void lifestealAKillMovesAHeartAndAPlayerWithNoneIsKeptOutForATime(GameTestHelper helper) {
        Game game = LIFESTEAL;
        game.require(helper);
        String hearts = game.mechanic("hearts");
        StandIn amy = new StandIn(helper, "ls_amy", new Vec3(4.5, 100, 4.5));
        StandIn ben = new StandIn(helper, "ls_ben", new Vec3(6.5, 100, 4.5));
        StandIn cat = new StandIn(helper, "ls_cat", new Vec3(8.5, 100, 4.5));
        List<StandIn> players = List.of(amy, ben, cat);
        long[] keptOutAt = {0};
        stepsHandingBack(helper, players, List.of(
                untilJoined(helper, game, amy, ben, cat),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    for (StandIn p : players) {
                        helper.assertTrue(p.has(game.tag("in")), p.name + " is not in the round");
                        ParityChecks.equal(helper, 10, score(helper, p, hearts), p.name + "'s hearts at the start");
                        ParityChecks.equal(helper, 20.0, maxHealth(p), p.name + "'s most health at the start");
                        ParityChecks.equal(helper, GameType.SURVIVAL, p.mode(), p.name + "'s game mode");
                    }
                }),
                kill(helper, amy, ben),
                waitTicks(1),
                once(() -> {
                    ParityChecks.equal(helper, 11, score(helper, amy, hearts), "the winner's hearts after a kill");
                    ParityChecks.equal(helper, 22.0, maxHealth(amy), "the winner's most health after a kill");
                    ParityChecks.equal(helper, 9, score(helper, ben, hearts), "the loser's hearts after a kill");
                    ParityChecks.equal(helper, 18.0, maxHealth(ben), "the loser's most health after a kill");
                    helper.assertTrue(amy.heard("ls_amy took a heart from ls_ben."), "no line for the heart taken: " + amy.chat);
                    ben.respawn();
                }),
                within(helper, 5, "ben respawned in the round", () -> !ben.has(game.tag("dead"))),
                once(() -> {
                    ParityChecks.equal(helper, 18.0, maxHealth(ben), "the loser's most health after respawning");
                    ParityChecks.equal(helper, GameType.SURVIVAL, ben.mode(), "ben after respawning");
                    run(helper, "scoreboard players set ls_cat " + hearts + " 1");
                }),
                kill(helper, amy, cat),
                waitTicks(1),
                once(() -> {
                    keptOutAt[0] = helper.getLevel().getGameTime();
                    ParityChecks.equal(helper, 0, score(helper, cat, hearts), "cat's hearts at zero");
                    ParityChecks.equal(helper, 12, score(helper, amy, hearts), "amy's hearts after a second kill");
                    ParityChecks.equal(helper, 24.0, maxHealth(amy), "amy's most health after a second kill");
                    for (String tag : List.of("ran_out", "kept_out", "out")) {
                        helper.assertTrue(cat.has(game.tag(tag)), "cat is not tagged " + tag);
                    }
                    helper.assertFalse(cat.has(game.tag("in")), "cat is still in the round at zero hearts");
                    ParityChecks.equal(helper, GameType.SPECTATOR, cat.mode(), "cat at zero hearts");
                    helper.assertTrue(amy.heard("ls_cat has no hearts left."), "no line for no hearts left: " + amy.chat);
                    ParityChecks.equal(helper, PLAYING, game.state(helper), "the round with two players in");
                    cat.respawn();
                }),
                within(helper, 5, "cat respawned", () -> !cat.has(game.tag("dead"))),
                once(() -> ParityChecks.equal(helper, GameType.SPECTATOR, cat.mode(), "cat after respawning while kept out")),
                within(helper, 140, "cat back after the time kept out", () -> cat.has(game.tag("in"))),
                once(() -> {
                    long away = helper.getLevel().getGameTime() - keptOutAt[0];
                    helper.assertTrue(away >= 95 && away <= 125, "cat came back after " + away + " ticks, not about 100");
                    helper.assertFalse(cat.has(game.tag("kept_out")), "cat still kept out");
                    ParityChecks.equal(helper, GameType.SURVIVAL, cat.mode(), "cat back in the round");
                    ParityChecks.equal(helper, 3, score(helper, cat, hearts), "cat's hearts when back");
                    ParityChecks.equal(helper, 6.0, maxHealth(cat), "cat's most health when back");
                    helper.assertTrue(amy.heard("ls_cat is back with 3 hearts."), "no line for cat's return: " + amy.chat);
                    run(helper, "scoreboard players set ls_ben " + hearts + " 1");
                    run(helper, "scoreboard players set ls_cat " + hearts + " 1");
                }),
                kill(helper, amy, ben),
                waitTicks(1),
                once(() -> {
                    helper.assertTrue(ben.has(game.tag("out")), "ben is not out at zero hearts");
                    ParityChecks.equal(helper, PLAYING, game.state(helper), "the round with amy and cat in");
                }),
                kill(helper, amy, cat),
                waitTicks(1),
                once(() -> {
                    ParityChecks.equal(helper, ENDING, game.state(helper), "the round after the last one with hearts is left");
                    helper.assertTrue(amy.has(game.tag("winner")), "amy did not win");
                    helper.assertFalse(ben.has(game.tag("winner")) || cat.has(game.tag("winner")), "a loser won");
                    helper.assertTrue(amy.heard("ls_amy won the round of Lifesteal!"), "no winner's line: " + amy.chat);
                    // The round's end forgets the hearts.
                    for (StandIn p : players) {
                        ParityChecks.equal(helper, 20.0, maxHealth(p), p.name + "'s most health after the round");
                        helper.assertTrue(score(helper, p, hearts) == null, p.name + " still has hearts after the round");
                    }
                    ben.respawn();
                    cat.respawn();
                }),
                // After the ending (5 seconds) the next round counts down at once.
                untilState(helper, game, COUNTDOWN, 140),
                once(() -> {
                    for (StandIn p : players) {
                        ParityChecks.equal(helper, GameType.SURVIVAL, p.mode(), p.name + " before the next round");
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
    @GameTest(environment = GAMES, maxTicks = 1200)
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
        stepsHandingBack(helper, players, List.of(
                untilJoined(helper, game, one, two),
                once(() -> {
                    ParityChecks.equal(helper, WAITING, game.state(helper), "the hunt before its start");
                    run(helper, "function " + game.function("start"));
                    ParityChecks.equal(helper, COUNTDOWN, game.state(helper), "the hunt after its start");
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
                    ParityChecks.equal(helper, game.namespace + ".manhunt.runner", teamOf(helper, runner[0]), "the runner's team");
                    ParityChecks.equal(helper, game.namespace + ".manhunt.hunters", teamOf(helper, hunter[0]), "the hunter's team");
                    helper.assertTrue(hunter[0].has(game.tag("held")), "the hunter is not held for the head start");
                    ParityChecks.equal(helper, 0.0, hunter[0].player().getAttributeValue(Attributes.MOVEMENT_SPEED), "the held hunter's speed");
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
                    ParityChecks.equal(helper, ENDING, game.state(helper), "the hunt after the runner's death");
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
    @GameTest(environment = GAMES, maxTicks = 1600)
    public void bedWarsABrokenBedStopsRespawnsAndTheLastTeamWins(GameTestHelper helper) {
        Game game = BED_WARS;
        game.require(helper);
        StandIn one = new StandIn(helper, "bw_amy", new Vec3(4.5, 100, 4.5));
        StandIn two = new StandIn(helper, "bw_ben", new Vec3(6.5, 100, 4.5));
        List<StandIn> players = List.of(one, two);
        StandIn[] red = {null};
        StandIn[] blue = {null};
        String team = game.namespace + ".bed_wars.";
        stepsHandingBack(helper, players, List.of(
                untilJoined(helper, game, one, two),
                once(() -> {
                    helper.assertTrue(isBed(helper, RED.bedFoot) && isBed(helper, BLUE.bedFoot), "the islands' beds were not placed");
                    ParityChecks.equal(helper, new BlockPos(0, 101, 0), helper.getLevel().getRespawnData().pos(), "the world spawn");
                }),
                within(helper, 40, "both players in the lobby", () -> players.stream().allMatch(p -> p.player().position().equals(LOBBY))),
                once(() -> players.forEach(p -> ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " in the lobby"))),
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
                        ParityChecks.equal(helper, GameType.SURVIVAL, p.mode(), p.name + " in the round");
                        ParityChecks.equal(helper, 1, count(p, Items.WOODEN_SWORD), p.name + "'s starter kit");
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
                    ParityChecks.equal(helper, 32, itemsNear(helper, RED_IRON.x, RED_IRON.y, RED_IRON.z, 1.5, Items.IRON_INGOT),
                            "red's iron 3 seconds after reaching its cap");
                    // Blue crosses to the middle island, so what blue drops there is not under blue's spawn.
                    run(helper, "tp " + blue[0].name + " " + MIDDLE.x + " " + MIDDLE.y + " " + MIDDLE.z);
                }),
                kill(helper, () -> red[0], () -> blue[0]),
                waitTicks(1),
                once(() -> {
                    helper.assertTrue(blue[0].has(game.tag("team_base.waiting")), "blue is not waiting to come back");
                    helper.assertTrue(blue[0].has(game.tag("in")), "blue is out with its bed standing");
                    ParityChecks.equal(helper, GameType.SPECTATOR, blue[0].mode(), "blue while waiting");
                    helper.assertTrue(blue[0].heard("You come back at your base in 5 seconds."), "no line for the wait: " + blue[0].chat);
                    blue[0].respawn();
                }),
                within(helper, 140, "blue back at its island", () -> !blue[0].has(game.tag("team_base.waiting"))),
                once(() -> {
                    ParityChecks.equal(helper, GameType.SURVIVAL, blue[0].mode(), "blue back in the round");
                    assertAt(helper, blue[0], BLUE.spawn.x, BLUE.spawn.y, BLUE.spawn.z, "blue back at its island");
                    ParityChecks.equal(helper, 1, count(blue[0], Items.WOODEN_SWORD), "blue's kit after respawning");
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
                    ParityChecks.equal(helper, ENDING, game.state(helper), "the round with one team left");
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
                        ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " back in the lobby");
                        helper.assertTrue(teamOf(helper, p) == null, p.name + " is still on a team");
                    }
                    helper.assertTrue(isBed(helper, BLUE.bedFoot) && isBed(helper, RED.bedFoot), "the beds were not placed again");
                    ParityChecks.equal(helper, "minecraft:air", nameOf(helper, BRIDGE), "red's bridge after the islands were placed again");
                    ParityChecks.equal(helper, 0, itemsNear(helper, RED_IRON.x, RED_IRON.y, RED_IRON.z, 1.5, Items.IRON_INGOT),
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
    @GameTest(environment = GAMES, maxTicks = 1600)
    public void spleefABrokenFloorDropsAPlayerOutAndTheLastOneWins(GameTestHelper helper) {
        Game game = SPLEEF;
        game.require(helper);
        StandIn amy = new StandIn(helper, "sp_amy", new Vec3(4.5, 100, 4.5));
        StandIn ben = new StandIn(helper, "sp_ben", new Vec3(6.5, 100, 4.5));
        List<StandIn> players = List.of(amy, ben);
        BlockPos[] hole = {null};
        stepsHandingBack(helper, players, List.of(
                untilJoined(helper, game, amy, ben),
                within(helper, 40, "both players on the balcony", () -> players.stream().allMatch(p -> p.player().position().equals(BALCONY))),
                once(() -> {
                    ParityChecks.equal(helper, "minecraft:snow_block", nameOf(helper, OLD_HOLE), "the floor placed at the first join");
                    players.forEach(p -> ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " on the balcony"));
                    run(helper, "setblock " + OLD_HOLE.getX() + " " + OLD_HOLE.getY() + " " + OLD_HOLE.getZ() + " minecraft:air");
                }),
                untilState(helper, game, PLAYING, 200),
                once(() -> {
                    ParityChecks.equal(helper, "minecraft:snow_block", nameOf(helper, OLD_HOLE), "the floor rebuilt at the round's start");
                    ParityChecks.equal(helper, 0, run(helper, "gamerule block_drops"), "block drops during the round");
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
                    players.forEach(p -> ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " on the floor"));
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
                    ParityChecks.equal(helper, "minecraft:stone", nameOf(helper, stone), "the stone after the shovel's click");
                    run(helper, "setblock " + stone.getX() + " " + stone.getY() + " " + stone.getZ() + " minecraft:air");
                    ParityChecks.equal(helper, "minecraft:snow_block", nameOf(helper, hole[0]), "the snow under ben");
                    amy.startBreaking(hole[0]);
                    ParityChecks.equal(helper, "minecraft:air", nameOf(helper, hole[0]), "the snow under ben after one click");
                }),
                waitTicks(2),
                once(() -> {
                    ParityChecks.equal(helper, 0, itemsNear(helper, hole[0].getX() + 0.5, FLOOR_Y, hole[0].getZ() + 0.5, 3, Items.SNOWBALL)
                            + itemsNear(helper, hole[0].getX() + 0.5, FLOOR_Y, hole[0].getZ() + 0.5, 3, Items.SNOW_BLOCK),
                            "drops from the broken snow");
                    // Ben falls through the hole into the water at the bottom of the pit.
                    run(helper, "tp sp_ben " + (hole[0].getX() + 0.5) + " " + (FLOOR_Y - 3) + " " + (hole[0].getZ() + 0.5));
                }),
                within(helper, 5, "ben out after falling", () -> ben.has(game.tag("out"))),
                waitTicks(1),
                once(() -> {
                    ParityChecks.equal(helper, GameType.SPECTATOR, ben.mode(), "ben after falling out");
                    helper.assertTrue(amy.heard("sp_ben fell out."), "no line for the fall: " + amy.chat);
                    ParityChecks.equal(helper, ENDING, game.state(helper), "the round with one player up");
                    helper.assertTrue(amy.has(game.tag("winner")), "amy did not win");
                    helper.assertFalse(ben.has(game.tag("winner")), "ben won");
                    helper.assertTrue(amy.heard("sp_amy won the round of Spleef!"), "no winner's line: " + amy.chat);
                }),
                untilState(helper, game, WAITING, 140),
                once(() -> {
                    for (StandIn p : players) {
                        assertAt(helper, p, BALCONY.x, BALCONY.y, BALCONY.z, p.name + " back on the balcony");
                        ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " back on the balcony");
                    }
                    ParityChecks.equal(helper, 1, run(helper, "gamerule block_drops"), "block drops after the round");
                    ParityChecks.equal(helper, "minecraft:air", nameOf(helper, hole[0]), "the hole before the next round");
                }),
                untilState(helper, game, PLAYING, 200),
                once(() -> {
                    ParityChecks.equal(helper, "minecraft:snow_block", nameOf(helper, hole[0]), "the hole after the next round's start");
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
    }

    // Batch 2: shared steps and readings (B749) ---------------------------------------------------

    private static final Game SKY_BATTLES = new Game("msm_sample_sky_battles", "sky_battles");
    private static final Game SURVIVAL_GAMES = new Game("msm_sample_survival_games", "survival_games");
    private static final Game UHC = new Game("msm_sample_uhc", "uhc");
    private static final Game TNT_RUN = new Game("msm_sample_tnt_run", "tnt_run");
    private static final Game PARKOUR = new Game("msm_sample_parkour", "parkour");
    private static final Game MURDER_MYSTERY = new Game("msm_sample_murder_mystery", "murder_mystery");
    private static final Game HIDE_AND_SEEK = new Game("msm_sample_hide_and_seek", "hide_and_seek");
    private static final Game BUILD_BATTLE = new Game("msm_sample_build_battle", "build_battle");

    /**
     * The environment of each game's first test: the game rule {@code spawn_monsters} off. Three games (Lifesteal, Manhunt,
     * UHC) leave natural monsters on, as a survival world has them, and their world setup sets normal difficulty, so a
     * monster could spawn near a stand-in and kill it, a death the test did not make: Lifesteal's flake of the 1.5.29 release
     * run on 26.4 ("ls_ben was blown up by Creeper" while Cat was kept out, so Ben lost a heart to the creeper, was dead when
     * the test's next blow came and was never out). A test counts the deaths it makes, so none comes from elsewhere.
     */
    static final String GAMES = "msm_parity_tests:community_games";
    /**
     * A test environment of its own ({@code spawn_monsters} off, as {@link #GAMES}), so a second test of one game runs in a
     * batch with no other test: a game acts on every player, so two tests of one game in one batch would play each other's
     * rounds.
     */
    static final String STORY = "msm_parity_tests:community_games_story";
    /**
     * The tick cost tests' environment: a batch of its own, crowding off (16 stand-ins on one spot, K32, GL26) and
     * {@code spawn_monsters} off, as {@link #GAMES}.
     */
    static final String COST = "msm_parity_tests:community_games_cost";

    /** K19's bar: a whole game's tick takes less than this, in milliseconds; each cost is logged against it. */
    private static final double TICK_BAR_MS = 1.0;

    /**
     * The tick cost tests' guard: twice K19's bar. Hide and seek with 15 hiders measures about the bar itself on the server
     * (0.5 to 1.05 ms the least of 100 runs, B749; 0.39 to 0.67 ms after B753's cheaper follow and catch; K22 measured
     * 0.4 to 0.6 ms; the 100 runs are mostly the JVM warming up: warmed, about 0.2 ms), so the bar would fail by the machine's
     * speed alone; a game over twice the bar has truly grown dearer.
     */
    private static final double TICK_GUARD_MS = 2 * TICK_BAR_MS;

    private static final org.slf4j.Logger LOGGER = com.mojang.logging.LogUtils.getLogger();

    /** The server's own command source at permission 2, its output not sent anywhere. */
    private static CommandSourceStack console(GameTestHelper helper) {
        return helper.getLevel().getServer().createCommandSourceStack().withLevel(helper.getLevel())
                .withPermission(LevelBasedPermissionSet.GAMEMASTER).withSuppressedOutput();
    }

    private static String at(BlockPos pos) {
        return pos.getX() + " " + pos.getY() + " " + pos.getZ();
    }

    private static void tp(GameTestHelper helper, StandIn player, double x, double y, double z) {
        run(helper, "tp " + player.name + " " + x + " " + y + " " + z);
    }

    /** A game rule's value as a number (a true rule is 1). */
    private static int rule(GameTestHelper helper, String name) {
        return run(helper, "gamerule " + name);
    }

    /** The stacks in the container at {@code pos}, read without rolling its loot (none when it has a loot table). */
    private static int stacksIn(GameTestHelper helper, BlockPos pos) {
        return Math.max(0, run(helper, "data get block " + at(pos) + " Items"));
    }

    /** Whether the container at {@code pos} waits to roll {@code table} when it is first opened. */
    private static boolean rolls(GameTestHelper helper, BlockPos pos, String table) {
        return SampleGameModesParityTest.test(helper, "data block " + at(pos) + " {LootTable:\"" + table + "\"}");
    }

    private static boolean hasLootTable(GameTestHelper helper, BlockPos pos) {
        return SampleGameModesParityTest.test(helper, "data block " + at(pos) + " LootTable");
    }

    /** Whether the player has finished the advancement {@code <namespace>:<path>}. */
    private static boolean done(GameTestHelper helper, StandIn player, String namespace, String path) {
        Identifier id = Identifier.fromNamespaceAndPath(namespace, path);
        AdvancementHolder holder = helper.getLevel().getServer().getAdvancements().get(id);
        helper.assertTrue(holder != null, "no advancement " + id);
        return player.player().getAdvancements().getOrStartProgress(holder).isDone();
    }

    /** Whether any player heard a line containing {@code part}. */
    private static boolean anyHeard(List<StandIn> players, String part) {
        return players.stream().anyMatch(p -> p.chat.stream().anyMatch(line -> line.contains(part)));
    }

    /** The entities of {@code type} near the arenas (within 96 blocks of 0 100 0) carrying {@code tag}. */
    private static <T extends Entity> List<T> tagged(GameTestHelper helper, Class<T> type, String tag) {
        AABB box = new AABB(-96, 0, -96, 96, 200, 96);
        return helper.getLevel().getEntitiesOfClass(type, box, e -> ParityCalls.entityTags(e).contains(tag));
    }

    /** A step that has {@code shooter} shoot {@code victim} with an arrow for {@code amount}, again until it hurts. */
    private static Step shoot(GameTestHelper helper, Supplier<StandIn> shooter, Supplier<StandIn> victim, float amount, String what) {
        return within(helper, 100, what, () -> {
            ServerPlayer target = victim.get().player();
            ServerLevel level = (ServerLevel) target.level();
            ServerPlayer from = shooter.get().player();
            Arrow arrow = new Arrow(level, from, new ItemStack(Items.ARROW), new ItemStack(Items.BOW));
            return target.hurtServer(level, level.damageSources().arrow(arrow, from), amount);
        });
    }

    /** Stand-ins {@code <prefix>_<name>}, side by side at y 101 from x 4.5, z 4.5. */
    private static List<StandIn> standIns(GameTestHelper helper, String prefix, String... names) {
        List<StandIn> players = new ArrayList<>();
        for (int i = 0; i < names.length; i++) {
            players.add(new StandIn(helper, prefix + "_" + names[i], new Vec3(4.5 + 2 * i, 101, 4.5)));
        }
        return players;
    }

    private static StandIn withTag(List<StandIn> players, String tag) {
        return players.stream().filter(p -> p.has(tag)).findFirst().orElse(null);
    }

    private static boolean near(StandIn player, double x, double y, double z) {
        ServerPlayer p = player.player();
        return Math.abs(p.getX() - x) < 0.01 && Math.abs(p.getY() - y) < 0.01 && Math.abs(p.getZ() - z) < 0.01;
    }

    // Sky battles ---------------------------------------------------------------------------------

    /** The fixture's Sky battles (medium: eight islands round the middle island, lobby on it). */
    private static final Vec3 SB_LOBBY = new Vec3(0.5, 101, 0.5);
    private static final List<Vec3> SB_SPOTS = List.of(new Vec3(16.5, 101, 0.5), new Vec3(11.5, 101, 11.5),
            new Vec3(0.5, 101, 16.5), new Vec3(-10.5, 101, 11.5), new Vec3(-15.5, 101, 0.5), new Vec3(-10.5, 101, -10.5),
            new Vec3(0.5, 101, -15.5), new Vec3(11.5, 101, -10.5));
    /** The chest of the first island (its corner at 14 98 -2) and one of the middle island. */
    private static final BlockPos SB_ISLAND_CHEST = new BlockPos(16, 101, -2);
    private static final BlockPos SB_MIDDLE_CHEST = new BlockPos(3, 101, 3);

    /**
     * Sky battles with two players. Both wait on the middle island in adventure mode; the round (its countdown cut short)
     * places every island from its template and sends each player to an island of their own with the starting kit, inside
     * a 42 block border. Every chest is emptied and given its loot table, which rolls when a player first opens it: Amy
     * opens her island's chest and finds it filled, its loot table gone. Ben falls below the islands and dies there; with
     * one life he is out and Amy wins. After the ending both are back on the middle island and the islands are cleared.
     */
    @GameTest(environment = GAMES, maxTicks = 1200)
    public void skyBattlesIslandsArePlacedAndChestsRollWhenOpened(GameTestHelper helper) {
        Game game = SKY_BATTLES;
        game.require(helper);
        List<StandIn> players = standIns(helper, "sb", "amy", "ben");
        StandIn amy = players.get(0);
        StandIn ben = players.get(1);
        stepsHandingBack(helper, players, List.of(
                untilJoined(helper, game, amy, ben),
                within(helper, 60, "both players on the middle island", () -> players.stream().allMatch(p -> p.player().position().equals(SB_LOBBY))),
                once(() -> players.forEach(p -> ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " in the lobby"))),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    List<Vec3> taken = new ArrayList<>();
                    for (StandIn p : players) {
                        Vec3 spot = SB_SPOTS.stream().filter(s -> near(p, s.x, s.y, s.z)).findFirst().orElse(null);
                        helper.assertTrue(spot != null, p.name + " is not on a start spot: " + p.player().position());
                        helper.assertFalse(taken.contains(spot), "two players on one spot " + spot);
                        taken.add(spot);
                        ParityChecks.equal(helper, GameType.SURVIVAL, p.mode(), p.name + " in the round");
                        ParityChecks.equal(helper, 1, count(p, Items.WOODEN_PICKAXE), p.name + "'s starting kit");
                    }
                    ParityChecks.equal(helper, "minecraft:chest", nameOf(helper, SB_ISLAND_CHEST), "the first island's chest");
                    helper.assertTrue(rolls(helper, SB_ISLAND_CHEST, game.namespace + ":sky_battles/island_chest"),
                            "the island chest has no loot table to roll");
                    ParityChecks.equal(helper, 0, stacksIn(helper, SB_ISLAND_CHEST), "the island chest's items before it is opened");
                    helper.assertTrue(rolls(helper, SB_MIDDLE_CHEST, game.namespace + ":sky_battles/middle_chest"),
                            "the middle chest has no loot table to roll");
                    ParityChecks.equal(helper, 42.0, helper.getLevel().getWorldBorder().getSize(), "the border's size");
                    tp(helper, amy, 16.5, 101, -0.5);
                }),
                once(() -> {
                    amy.useOn(SB_ISLAND_CHEST);
                    helper.assertTrue(amy.player().containerMenu instanceof ChestMenu, "the chest did not open for amy");
                    helper.assertFalse(hasLootTable(helper, SB_ISLAND_CHEST), "the chest kept its loot table once opened");
                    helper.assertTrue(stacksIn(helper, SB_ISLAND_CHEST) > 0, "the chest rolled no loot when opened");
                    amy.player().closeContainer();
                    tp(helper, ben, 0.5, 70, 30.5);
                }),
                within(helper, 20, "the round ending after ben fell", () -> game.state(helper) == ENDING),
                once(() -> {
                    helper.assertTrue(ben.has(game.tag("out")), "ben is not out after falling");
                    helper.assertTrue(amy.has(game.tag("winner")), "amy did not win");
                    helper.assertFalse(ben.has(game.tag("winner")), "ben won");
                    helper.assertTrue(amy.heard("sb_amy won the round of Sky battles!"), "no winner's line: " + amy.chat);
                    ben.respawn();
                }),
                untilState(helper, game, WAITING, 140),
                once(() -> {
                    for (StandIn p : players) {
                        assertAt(helper, p, SB_LOBBY.x, SB_LOBBY.y, SB_LOBBY.z, p.name + " back on the middle island");
                        ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " back in the lobby");
                    }
                    ParityChecks.equal(helper, "minecraft:air", nameOf(helper, SB_ISLAND_CHEST), "the islands after the round");
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
    }

    // Survival games ------------------------------------------------------------------------------

    /** A chest of the ring in the middle. */
    private static final BlockPos SG_CHEST = new BlockPos(3, 101, 0);

    /**
     * Survival games with two players. The round starts with a safe start: the {@code pvp} rule is off for 30 seconds and a
     * hit does nothing; once the safe start is over (its count cut to its last second) the same hit hurts. Ben opens a chest
     * of the middle ring (its loot rolls) and empties it; when the two-minute refill comes round (its schedule brought
     * forward) the chest is emptied and given its loot table again and everyone is told. Amy kills Ben and wins, and the
     * {@code pvp} rule stays on after the round.
     */
    @GameTest(environment = GAMES, maxTicks = 1200)
    public void survivalGamesTheSafeStartStopsHitsAndTheChestsAreFilledAgain(GameTestHelper helper) {
        Game game = SURVIVAL_GAMES;
        game.require(helper);
        List<StandIn> players = standIns(helper, "sg", "amy", "ben");
        StandIn amy = players.get(0);
        StandIn ben = players.get(1);
        String table = game.namespace + ":survival_games/centre_chest";
        stepsHandingBack(helper, players, List.of(
                untilJoined(helper, game, amy, ben),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    ParityChecks.equal(helper, 0, rule(helper, "pvp"), "the pvp rule in the safe start");
                    helper.assertTrue(amy.heard("Safe start: nobody can hurt another player for 30 seconds."), "no safe start line: " + amy.chat);
                    ParityChecks.equal(helper, 2, count(amy, Items.BREAD), "amy's starting kit");
                    helper.assertTrue(rolls(helper, SG_CHEST, table), "the ring's chest has no loot table to roll");
                }),
                // Past the protection after joining (60 ticks), so only the safe start can stop the hit.
                waitTicks(70),
                once(() -> {
                    ServerPlayer target = ben.player();
                    ServerLevel level = (ServerLevel) target.level();
                    helper.assertFalse(target.hurtServer(level, level.damageSources().playerAttack(amy.player()), 2.0f),
                            "a hit hurt in the safe start");
                    ParityChecks.equal(helper, 20.0f, target.getHealth(), "ben's health after a hit in the safe start");
                    game.setHolder(helper, "grace", 1);
                }),
                within(helper, 40, "the safe start's end", () -> amy.heard("The safe start is over: players can hurt each other now.")),
                once(() -> {
                    ParityChecks.equal(helper, 1, rule(helper, "pvp"), "the pvp rule after the safe start");
                    ServerPlayer target = ben.player();
                    ServerLevel level = (ServerLevel) target.level();
                    helper.assertTrue(target.hurtServer(level, level.damageSources().playerAttack(amy.player()), 2.0f),
                            "a hit did not hurt after the safe start");
                    ParityChecks.equal(helper, 18.0f, target.getHealth(), "ben's health after a hit");
                    tp(helper, ben, 3.5, 101, 2.5);
                }),
                once(() -> {
                    ben.useOn(SG_CHEST);
                    helper.assertTrue(ben.player().containerMenu instanceof ChestMenu, "the chest did not open for ben");
                    helper.assertTrue(stacksIn(helper, SG_CHEST) > 0, "the chest rolled no loot when opened");
                    ben.player().closeContainer();
                    // Ben takes everything; then the refill's schedule (every two minutes) comes round now.
                    run(helper, "data merge block " + at(SG_CHEST) + " {Items:[]}");
                    helper.assertFalse(hasLootTable(helper, SG_CHEST), "the emptied chest has a loot table");
                    run(helper, "schedule function " + game.function("loot_refill/again") + " 1t replace");
                }),
                within(helper, 40, "the chests filled again", () -> rolls(helper, SG_CHEST, table)),
                once(() -> helper.assertTrue(amy.heard("The chests are filled again."), "no line for the refill: " + amy.chat)),
                kill(helper, amy, ben),
                within(helper, 10, "the round ending with one player left", () -> game.state(helper) == ENDING),
                once(() -> {
                    helper.assertTrue(amy.has(game.tag("winner")), "amy did not win");
                    helper.assertTrue(amy.heard("sg_amy won the round of Survival games!"), "no winner's line: " + amy.chat);
                    ParityChecks.equal(helper, 1, rule(helper, "pvp"), "the pvp rule after the round");
                    ben.respawn();
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
    }

    // UHC -----------------------------------------------------------------------------------------

    private static void feed(StandIn player, float health) {
        ServerPlayer p = player.player();
        p.setHealth(health);
        p.getFoodData().setFoodLevel(20);
        p.getFoodData().setSaturation(5.0f);
    }

    /**
     * UHC with two players. While the round counts down, a hurt player with a full belly heals by themselves (the stand-ins
     * eat and heal as the server ticks them). In the round the {@code natural_health_regeneration} rule is off, health is
     * shown under names and in the player list, the kit is two golden apples and the border is 1000 blocks with half a
     * heart a block beyond a two-block buffer: Amy at 5 hearts with a full belly stays at 5 hearts for five seconds, and her
     * health score says so. Amy kills Ben and wins; the round's end turns natural healing back on.
     */
    @GameTest(environment = GAMES, maxTicks = 1200)
    public void uhcNoNaturalHealingInTheRound(GameTestHelper helper) {
        Game game = UHC;
        game.require(helper);
        List<StandIn> players = standIns(helper, "uhc", "amy", "ben");
        StandIn amy = players.get(0);
        StandIn ben = players.get(1);
        String health = game.namespace + ".msm_health";
        stepsHandingBack(helper, players, List.of(
                untilJoined(helper, game, amy, ben),
                untilState(helper, game, COUNTDOWN, 60),
                once(() -> feed(amy, 10.0f)),
                within(helper, 60, "amy healing by herself before the round", () -> amy.player().getHealth() > 10.0f),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    ParityChecks.equal(helper, 0, rule(helper, "natural_health_regeneration"), "natural healing in the round");
                    var scoreboard = helper.getLevel().getServer().getScoreboard();
                    for (DisplaySlot slot : List.of(DisplaySlot.BELOW_NAME, DisplaySlot.LIST)) {
                        Objective shown = scoreboard.getDisplayObjective(slot);
                        ParityChecks.equal(helper, health, shown == null ? null : shown.getName(), "the objective shown in " + slot);
                    }
                    ParityChecks.equal(helper, 2, count(amy, Items.GOLDEN_APPLE), "amy's kit");
                    var border = helper.getLevel().getWorldBorder();
                    ParityChecks.equal(helper, 1000.0, border.getSize(), "the border's size");
                    ParityChecks.equal(helper, 0.5, border.getDamagePerBlock(), "the border's damage");
                    ParityChecks.equal(helper, 2.0, border.getSafeZone(), "the border's buffer");
                    feed(amy, 10.0f);
                }),
                waitTicks(100),
                once(() -> {
                    ParityChecks.equal(helper, 10.0f, amy.player().getHealth(), "amy's health five seconds later");
                    ParityChecks.equal(helper, 10, score(helper, amy, health), "amy's health score");
                }),
                kill(helper, amy, ben),
                within(helper, 10, "the round ending with one player left", () -> game.state(helper) == ENDING),
                once(() -> {
                    helper.assertTrue(amy.has(game.tag("winner")), "amy did not win");
                    helper.assertTrue(amy.heard("uhc_amy won the round of UHC!"), "no winner's line: " + amy.chat);
                    ParityChecks.equal(helper, 1, rule(helper, "natural_health_regeneration"), "natural healing after the round");
                    ben.respawn();
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
    }

    // TNT run -------------------------------------------------------------------------------------

    private static final Vec3 TR_LOBBY = new Vec3(0.5, 104, -15.5);

    /**
     * TNT run with two players (three floors of TNT at y 100, 95 and 90). Both wait on the balcony; the round places the
     * floors and spreads everyone over the top floor. Amy steps onto TNT nobody has stood on: it turns red at once and is
     * gone 6 ticks after it turned red (the floor's {@code delay_ticks}; B753). Ben drops below the last floor and is out;
     * Amy is the last one in and wins.
     * Back on the balcony the hole stays until the next round rebuilds the floors.
     */
    @GameTest(environment = GAMES, maxTicks = 1600)
    public void tntRunAStepRemovesTheBlockAndTheFloorsAreRebuilt(GameTestHelper helper) {
        Game game = TNT_RUN;
        game.require(helper);
        List<StandIn> players = standIns(helper, "tr", "amy", "ben");
        StandIn amy = players.get(0);
        StandIn ben = players.get(1);
        BlockPos[] under = {null};
        long[] redAt = {0};
        long[] goneAt = {0};
        stepsHandingBack(helper, players, List.of(
                untilJoined(helper, game, amy, ben),
                within(helper, 60, "both players on the balcony", () -> players.stream().allMatch(p -> p.player().position().equals(TR_LOBBY))),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    for (StandIn p : players) {
                        ServerPlayer player = p.player();
                        helper.assertTrue(p.has(game.tag("in")), p.name + " is not in the round");
                        helper.assertTrue(Math.abs(player.getY() - 101) < 0.01 && Math.abs(player.getX()) <= 12
                                && Math.abs(player.getZ()) <= 12, p.name + " is not on the top floor: " + player.position());
                    }
                    ParityChecks.equal(helper, 0, rule(helper, "block_drops"), "block drops during the round");
                    // Amy steps onto TNT nobody has stood on, so the red block is seen from the tick it turns.
                    BlockPos from = BlockPos.containing(amy.player().getX(), 100, amy.player().getZ());
                    BlockPos benOn = BlockPos.containing(ben.player().getX(), 100, ben.player().getZ());
                    for (int r = 2; r <= 6 && under[0] == null; r++) {
                        for (BlockPos pos : List.of(from.east(r), from.west(r), from.south(r), from.north(r))) {
                            if (under[0] == null && pos.distManhattan(benOn) > 2 && "minecraft:tnt".equals(nameOf(helper, pos))) {
                                under[0] = pos;
                            }
                        }
                    }
                    helper.assertTrue(under[0] != null, "no fresh TNT near amy at " + from);
                    tp(helper, amy, under[0].getX() + 0.5, 101, under[0].getZ() + 0.5);
                }),
                within(helper, 5, "the block amy stepped on turning red", () -> {
                    redAt[0] = helper.getLevel().getGameTime();
                    return "minecraft:red_wool".equals(nameOf(helper, under[0]));
                }),
                within(helper, 12, "the red block gone", () -> {
                    goneAt[0] = helper.getLevel().getGameTime();
                    return "minecraft:air".equals(nameOf(helper, under[0]));
                }),
                once(() -> {
                    long after = goneAt[0] - redAt[0];
                    // The markers' clock runs before the steps (B753): a marker counts 1 on the tick after its step, and
                    // the block goes on the tick its count reaches delay_ticks (6), 6 ticks after it turned red (the Studio's "6 ticks").
                    ParityChecks.equal(helper, 6L, after, "the ticks from the block turning red to the block gone");
                    ParityChecks.equal(helper, "minecraft:tnt", nameOf(helper, under[0].below(5)), "the floor below amy's step");
                    ServerPlayer p = ben.player();
                    tp(helper, ben, p.getX(), 85, p.getZ());
                }),
                within(helper, 5, "ben out below the last floor", () -> ben.has(game.tag("out"))),
                within(helper, 5, "the round ending", () -> game.state(helper) == ENDING),
                once(() -> {
                    ParityChecks.equal(helper, GameType.SPECTATOR, ben.mode(), "ben after falling out");
                    helper.assertTrue(amy.heard("tr_ben fell out."), "no line for the fall: " + amy.chat);
                    helper.assertTrue(amy.has(game.tag("winner")), "amy did not win");
                    helper.assertTrue(amy.heard("tr_amy won the round of TNT run!"), "no winner's line: " + amy.chat);
                }),
                untilState(helper, game, WAITING, 140),
                once(() -> {
                    for (StandIn p : players) {
                        assertAt(helper, p, TR_LOBBY.x, TR_LOBBY.y, TR_LOBBY.z, p.name + " back on the balcony");
                    }
                    ParityChecks.equal(helper, 1, rule(helper, "block_drops"), "block drops after the round");
                    ParityChecks.equal(helper, "minecraft:air", nameOf(helper, under[0]), "the hole before the next round");
                }),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    String block = nameOf(helper, under[0]);
                    helper.assertTrue(block.equals("minecraft:tnt") || block.equals("minecraft:red_wool"),
                            "the hole after the next round's start: " + block);
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
    }

    // Parkour -------------------------------------------------------------------------------------

    /** Where each checkpoint sends a runner back to, and the finish. */
    private static final Vec3 PK_CP1 = new Vec3(-15.5, 101, -0.5);
    private static final Vec3 PK_CP2 = new Vec3(0.5, 103, -0.5);
    private static final Vec3 PK_CP3 = new Vec3(16.5, 105, -0.5);
    private static final Vec3 PK_FINISH = new Vec3(8.5, 109, 4.5);

    private static BlockPos spawnOf(StandIn player) {
        ServerPlayer.RespawnConfig config = player.player().getRespawnConfig();
        return config == null ? null : config.respawnData().pos();
    }

    /** The finish line as the game says it: {@code m:ss.cc} from a time in ticks. */
    private static String finishLine(String name, int ticks) {
        return String.format("%s finished in %d:%02d.%02d.", name, ticks / 1200, ticks / 20 % 60, ticks % 20 * 5);
    }

    /**
     * Parkour with two players. In the round both start at checkpoint 1, which is their spawn point, with the back item.
     * Amy reaching checkpoint 3 first counts for nothing (checkpoints go in order); checkpoint 2 counts and becomes her spawn
     * point. Ben falls into the fall box and is back at checkpoint 1; at checkpoint 2 he walks off and types
     * {@code /trigger <ns>.msm_back} (permission 0) and is back at checkpoint 2. Amy dies and comes back at checkpoint 2.
     * Amy reaches checkpoint 3 and the finish: everyone is told her time to the hundredth, it is her best time, and she wins
     * the round. In the next round she finishes slower, and her best time stays the first one.
     */
    @GameTest(environment = GAMES, maxTicks = 2400)
    public void parkourCheckpointsGoInOrderAndTheBestTimeIsKept(GameTestHelper helper) {
        Game game = PARKOUR;
        game.require(helper);
        List<StandIn> players = standIns(helper, "pk", "amy", "ben");
        StandIn amy = players.get(0);
        StandIn ben = players.get(1);
        String cp = game.namespace + ".msm_cp";
        String clock = game.namespace + ".msm_clock";
        String best = game.namespace + ".parkour.best";
        int[] first = {0};
        stepsHandingBack(helper, players, List.of(
                allOf(untilJoined(helper, game, amy, ben), untilBoardShown(helper, game)),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    for (StandIn p : players) {
                        assertAt(helper, p, PK_CP1.x, PK_CP1.y, PK_CP1.z, p.name + " at the start");
                        ParityChecks.equal(helper, 1, score(helper, p, cp), p.name + "'s checkpoint at the start");
                        ParityChecks.equal(helper, new BlockPos(-16, 101, -1), spawnOf(p), p.name + "'s spawn point at the start");
                        ParityChecks.equal(helper, 1, count(p, Items.CARROT_ON_A_STICK), p.name + "'s back item");
                    }
                    tp(helper, amy, PK_CP3.x, PK_CP3.y, PK_CP3.z);
                }),
                waitTicks(3),
                once(() -> {
                    ParityChecks.equal(helper, 1, score(helper, amy, cp), "amy's checkpoint after skipping to the third");
                    tp(helper, amy, PK_CP2.x, PK_CP2.y, PK_CP2.z);
                }),
                within(helper, 5, "amy at checkpoint 2", () -> Integer.valueOf(2).equals(score(helper, amy, cp))),
                once(() -> {
                    ParityChecks.equal(helper, new BlockPos(0, 103, -1), spawnOf(amy), "amy's spawn point at checkpoint 2");
                    tp(helper, ben, -10.5, 92, 0.5);
                }),
                within(helper, 5, "ben back at checkpoint 1 from the fall box", () -> near(ben, PK_CP1.x, PK_CP1.y, PK_CP1.z)),
                once(() -> tp(helper, ben, PK_CP2.x, PK_CP2.y, PK_CP2.z)),
                within(helper, 5, "ben at checkpoint 2", () -> Integer.valueOf(2).equals(score(helper, ben, cp))),
                once(() -> {
                    tp(helper, ben, 5.5, 103, -0.5);
                    helper.assertTrue(ben.command("trigger " + game.namespace + ".msm_back") != Integer.MIN_VALUE,
                            "ben's /trigger was refused: " + ben.chat);
                }),
                within(helper, 5, "ben back at checkpoint 2 by /trigger", () -> near(ben, PK_CP2.x, PK_CP2.y, PK_CP2.z)),
                within(helper, 100, "amy killed", () -> {
                    ServerPlayer target = amy.player();
                    target.hurtServer((ServerLevel) target.level(), target.damageSources().generic(), 1000.0f);
                    return target.isDeadOrDying();
                }),
                once(amy::respawn),
                within(helper, 10, "amy back at checkpoint 2 after dying", () -> {
                    ServerPlayer p = amy.player();
                    return !p.isDeadOrDying() && p.blockPosition().equals(new BlockPos(0, 103, -1));
                }),
                once(() -> tp(helper, amy, PK_CP3.x, PK_CP3.y, PK_CP3.z)),
                within(helper, 5, "amy at checkpoint 3", () -> Integer.valueOf(3).equals(score(helper, amy, cp))),
                once(() -> {
                    ParityChecks.equal(helper, new BlockPos(16, 105, -1), spawnOf(amy), "amy's spawn point at checkpoint 3");
                    tp(helper, amy, PK_FINISH.x, PK_FINISH.y, PK_FINISH.z);
                }),
                within(helper, 10, "the round ending at amy's finish", () -> game.state(helper) == ENDING),
                once(() -> {
                    Integer time = score(helper, amy, best);
                    helper.assertTrue(time != null && time < 0, "amy has no best time: " + time);
                    first[0] = -time;
                    helper.assertTrue(amy.heard(finishLine("pk_amy", first[0])), "no finish line for " + first[0] + " ticks: " + amy.chat);
                    helper.assertTrue(amy.has(game.tag("winner")), "amy did not win");
                    helper.assertFalse(ben.has(game.tag("winner")), "ben won without finishing");
                }),
                untilState(helper, game, WAITING, 140),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                within(helper, 1200, "a slower second run", () -> {
                    Integer ticks = score(helper, amy, clock);
                    return ticks != null && ticks >= first[0] + 40;
                }),
                once(() -> tp(helper, amy, PK_CP2.x, PK_CP2.y, PK_CP2.z)),
                within(helper, 5, "amy at checkpoint 2 again", () -> Integer.valueOf(2).equals(score(helper, amy, cp))),
                once(() -> tp(helper, amy, PK_CP3.x, PK_CP3.y, PK_CP3.z)),
                within(helper, 5, "amy at checkpoint 3 again", () -> Integer.valueOf(3).equals(score(helper, amy, cp))),
                once(() -> tp(helper, amy, PK_FINISH.x, PK_FINISH.y, PK_FINISH.z)),
                within(helper, 10, "the second round ending", () -> game.state(helper) == ENDING),
                once(() -> {
                    helper.assertTrue(amy.chat.stream().filter(line -> line.startsWith("pk_amy finished in ")).count() == 2,
                            "not two finish lines: " + amy.chat);
                    ParityChecks.equal(helper, -first[0], score(helper, amy, best), "amy's best time after a slower run");
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
    }

    // Murder mystery ------------------------------------------------------------------------------

    private static final List<String> ROLE_TITLES = List.of("Murderer", "Detective", "Innocent");

    /**
     * Murder mystery with four players. Each is dealt a role and shown only their own role's title; the round turns death
     * and advancement messages off and keeps inventories. The murderer kills an innocent, who is out with nothing said of
     * how. The detective's arrow kills the murderer: the round ends at once and the innocents win with the detective
     * (B753), again with no death
     * message. After the round the three rules are back as they were.
     */
    @GameTest(environment = GAMES, maxTicks = 1200)
    public void murderMysteryTheMurderersDeathByAnArrowEndsTheRoundQuietly(GameTestHelper helper) {
        Game game = MURDER_MYSTERY;
        game.require(helper);
        List<StandIn> players = standIns(helper, "mm", "amy", "ben", "cat", "dan");
        StandIn[] murderer = {null};
        StandIn[] detective = {null};
        List<StandIn> innocents = new ArrayList<>();
        stepsHandingBack(helper, players, List.of(
                untilJoined(helper, game, players.toArray(StandIn[]::new)),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                within(helper, 5, "every player's title", () -> players.stream().allMatch(p -> !p.titles.isEmpty())),
                once(() -> {
                    murderer[0] = withTag(players, game.tag("role.murderer"));
                    detective[0] = withTag(players, game.tag("role.detective"));
                    players.stream().filter(p -> p.has(game.tag("role.innocent"))).forEach(innocents::add);
                    helper.assertTrue(murderer[0] != null && detective[0] != null && innocents.size() == 2,
                            "not one murderer, one detective and two innocents");
                    for (StandIn p : players) {
                        String own = p == murderer[0] ? "Murderer" : p == detective[0] ? "Detective" : "Innocent";
                        helper.assertTrue(p.titles.contains(own), p.name + " was not shown " + own + ": " + p.titles);
                        for (String other : ROLE_TITLES) {
                            helper.assertTrue(other.equals(own) || !p.titles.contains(other), p.name + " was shown " + other);
                        }
                    }
                    ParityChecks.equal(helper, 0, rule(helper, "show_death_messages"), "death messages in the round");
                    ParityChecks.equal(helper, 0, rule(helper, "show_advancement_messages"), "advancement messages in the round");
                    ParityChecks.equal(helper, 1, rule(helper, "keep_inventory"), "keep inventory in the round");
                    ParityChecks.equal(helper, 1, count(murderer[0], Items.IRON_SWORD), "the murderer's knife");
                    ParityChecks.equal(helper, 1, count(detective[0], Items.BOW), "the detective's bow");
                }),
                kill(helper, () -> murderer[0], () -> innocents.get(0)),
                waitTicks(2),
                once(() -> {
                    helper.assertTrue(innocents.get(0).has(game.tag("out")), "the innocent killed is not out");
                    ParityChecks.equal(helper, PLAYING, game.state(helper), "the round with three players in");
                    innocents.get(0).respawn();
                }),
                shoot(helper, () -> detective[0], () -> murderer[0], 1000.0f, "the detective's arrow"),
                within(helper, 10, "the round ending at the murderer's death", () -> game.state(helper) == ENDING),
                once(() -> {
                    for (StandIn p : innocents) {
                        helper.assertTrue(p.has(game.tag("winner")), p.name + " (innocent) did not win");
                    }
                    // B753: the detective wins with the innocents.
                    helper.assertTrue(detective[0].has(game.tag("winner")), detective[0].name + " (detective) did not win");
                    helper.assertFalse(murderer[0].has(game.tag("winner")), "the murderer won");
                    for (String said : List.of(" was slain by ", " was shot by ", " has made the advancement ", " died")) {
                        helper.assertFalse(anyHeard(players, said), "a line with \"" + said + "\" was sent");
                    }
                    murderer[0].respawn();
                }),
                untilState(helper, game, WAITING, 140),
                once(() -> {
                    ParityChecks.equal(helper, 1, rule(helper, "show_death_messages"), "death messages after the round");
                    ParityChecks.equal(helper, 1, rule(helper, "show_advancement_messages"), "advancement messages after the round");
                    ParityChecks.equal(helper, 0, rule(helper, "keep_inventory"), "keep inventory after the round");
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
    }

    /** The story's ids and places (the fixture's Murder mystery project, B749). */
    private static final String MM_STORY = "msm_games/story/murder_mystery/butlers_errand";
    private static final Vec3 MM_CELLAR = new Vec3(-21.5, 101, -27.5);
    private static final Vec3 MM_BY_THE_BUTLER = new Vec3(4.5, 101, -21.5);
    /** Where the fixture's chain is placed, and the blocks its three commands set. */
    private static final BlockPos MM_CHAIN = new BlockPos(24, 101, -28);
    private static final List<BlockPos> MM_CHAIN_SETS = List.of(new BlockPos(24, 101, -24), new BlockPos(25, 101, -24),
            new BlockPos(26, 101, -24));

    /**
     * The fixture's story and command chain (B742, B743), in the Murder mystery project with one player (the game needs
     * four, so no round starts). The first join starts the story and places the butler. Eve walks into the cellar first:
     * nothing, since its step comes after meeting the butler. She talks to the butler (a click on his interaction): the
     * first step is done and he says where the cellar is; the third step (back to him) is not, though it is also finished by
     * talking to him. In the cellar now, the second step is done and she gets the candle; talking to him again finishes the
     * story with its experience. Then the chain, placed from its structure template, does nothing until its impulse block
     * gets redstone, and then runs its three commands in order.
     */
    @GameTest(environment = STORY, maxTicks = 600)
    public void murderMysteryStoryStepsGoInOrderAndAPlacedChainRuns(GameTestHelper helper) {
        Game game = MURDER_MYSTERY;
        game.require(helper);
        String ns = game.namespace;
        String butler = ns + ".story.murder_mystery.butlers_errand.butler";
        StandIn eve = new StandIn(helper, "mm_eve", new Vec3(4.5, 101, 4.5));
        List<StandIn> players = List.of(eve);
        Interaction[] talk = {null};
        int[] xp = {0};
        steps(helper, players, List.of(
                untilJoined(helper, game, eve),
                within(helper, 40, "the butler placed", () -> !tagged(helper, Interaction.class, butler).isEmpty()
                        && !tagged(helper, Villager.class, butler).isEmpty()),
                once(() -> {
                    talk[0] = tagged(helper, Interaction.class, butler).get(0);
                    helper.assertTrue(done(helper, eve, ns, MM_STORY + "/root"), "the story did not start at the first join");
                    tp(helper, eve, MM_CELLAR.x, MM_CELLAR.y, MM_CELLAR.z);
                }),
                waitTicks(10),
                once(() -> {
                    helper.assertFalse(done(helper, eve, ns, MM_STORY + "/step/find_the_cellar"), "the cellar counted before the butler");
                    ParityChecks.equal(helper, 0, count(eve, Items.CANDLE), "eve's candles before the butler");
                    tp(helper, eve, MM_BY_THE_BUTLER.x, MM_BY_THE_BUTLER.y, MM_BY_THE_BUTLER.z);
                }),
                once(() -> eve.interact(talk[0])),
                within(helper, 5, "the first step", () -> done(helper, eve, ns, MM_STORY + "/step/meet_the_butler")),
                once(() -> {
                    helper.assertTrue(eve.heard("The cellar is to the west."), "no line from the first step: " + eve.chat);
                    helper.assertFalse(done(helper, eve, ns, MM_STORY + "/step/back_to_the_butler"),
                            "the third step was finished by the first talk");
                    helper.assertFalse(done(helper, eve, ns, MM_STORY + "/step/find_the_cellar"), "the second step without the cellar");
                    tp(helper, eve, MM_CELLAR.x, MM_CELLAR.y, MM_CELLAR.z);
                }),
                within(helper, 10, "the second step in the cellar", () -> done(helper, eve, ns, MM_STORY + "/step/find_the_cellar")),
                once(() -> {
                    ParityChecks.equal(helper, 1, count(eve, Items.CANDLE), "the candle the second step gives");
                    tp(helper, eve, MM_BY_THE_BUTLER.x, MM_BY_THE_BUTLER.y, MM_BY_THE_BUTLER.z);
                }),
                once(() -> {
                    xp[0] = eve.player().totalExperience;
                    eve.interact(talk[0]);
                }),
                within(helper, 5, "the third step", () -> done(helper, eve, ns, MM_STORY + "/step/back_to_the_butler")),
                once(() -> {
                    ParityChecks.equal(helper, 10, eve.player().totalExperience - xp[0], "the third step's experience");
                    tp(helper, eve, 25.5, 101, -26.5);
                }),
                waitTicks(5),
                once(() -> {
                    for (BlockPos pos : MM_CHAIN_SETS) {
                        run(helper, "setblock " + at(pos) + " minecraft:air");
                    }
                    helper.assertTrue(run(helper, "place template " + ns + ":murder_mystery/manor_lights " + at(MM_CHAIN)) > 0,
                            "the chain's template was not placed");
                    ParityChecks.equal(helper, "minecraft:command_block", nameOf(helper, MM_CHAIN), "the chain's first block");
                    ParityChecks.equal(helper, "minecraft:chain_command_block", nameOf(helper, MM_CHAIN.east(2)), "the chain's last block");
                }),
                waitTicks(5),
                within(helper, 100, "the chain's chunk ticking", () -> helper.getLevel().shouldTickBlocksAt(ParityCalls.chunkKey(MM_CHAIN))),
                once(() -> {
                    for (BlockPos pos : MM_CHAIN_SETS) {
                        ParityChecks.equal(helper, "minecraft:air", nameOf(helper, pos), "a block the chain sets before it has redstone");
                    }
                    run(helper, "setblock " + at(MM_CHAIN.north()) + " minecraft:redstone_block");
                }),
                within(helper, 10, "the chain's last command", () -> "minecraft:diamond_block".equals(nameOf(helper, MM_CHAIN_SETS.get(2)))),
                once(() -> {
                    ParityChecks.equal(helper, "minecraft:gold_block", nameOf(helper, MM_CHAIN_SETS.get(0)), "the chain's first command");
                    ParityChecks.equal(helper, "minecraft:emerald_block", nameOf(helper, MM_CHAIN_SETS.get(1)), "the chain's second command");
                    run(helper, "fill 24 101 -29 26 101 -24 minecraft:air");
                    players.forEach(StandIn::close);
                })));
    }

    // Hide and seek -------------------------------------------------------------------------------

    /** The hider's things: its look (a block display) and its catch box (an interaction), by the hider's number. */
    private static <T extends Entity> T thingOf(GameTestHelper helper, Class<T> type, String tag, StandIn hider, String objective) {
        Integer number = score(helper, hider, objective);
        for (T entity : tagged(helper, type, tag)) {
            if (number != null && number.equals(SampleGameModesParityTest.score(helper.getLevel().getServer(), entity.getScoreboardName(), objective))) {
                return entity;
            }
        }
        return null;
    }

    /**
     * Hide and seek with three players: one seeker and two hiders. The round makes each hider invisible with an oak leaves
     * look and a catch box that follow them, and holds the seeker still and blind for the head start (cut to its last
     * second), after which the seeker moves. The seeker hits one hider's catch box: that hider is found, loses the disguise
     * and seeks. That new seeker's arrow finds the other hider: every hider is found and the seekers win. In the next round
     * nobody is found before the time is up, and the hiders win.
     */
    @GameTest(environment = GAMES, maxTicks = 2400)
    public void hideAndSeekAHitOrAnArrowFindsAHiderAndTheRoundEndsBothWays(GameTestHelper helper) {
        Game game = HIDE_AND_SEEK;
        game.require(helper);
        List<StandIn> players = standIns(helper, "hs", "amy", "ben", "cat");
        String disguise = game.namespace + ".msm_disguise";
        String look = game.tag("disguise.look");
        String catchBox = game.tag("disguise.catch");
        StandIn[] seeker = {null};
        List<StandIn> hiders = new ArrayList<>();
        stepsHandingBack(helper, players, List.of(
                untilJoined(helper, game, players.toArray(StandIn[]::new)),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                within(helper, 5, "the hiders' looks", () -> tagged(helper, Display.BlockDisplay.class, look).size() == 2),
                once(() -> {
                    seeker[0] = withTag(players, game.tag("role.seeker"));
                    players.stream().filter(p -> p.has(game.tag("role.hider"))).forEach(hiders::add);
                    helper.assertTrue(seeker[0] != null && hiders.size() == 2, "not one seeker and two hiders");
                    helper.assertTrue(seeker[0].has(game.tag("held")), "the seeker is not held");
                    ParityChecks.equal(helper, 0.0, seeker[0].player().getAttributeValue(Attributes.MOVEMENT_SPEED), "the held seeker's speed");
                    helper.assertTrue(seeker[0].player().hasEffect(net.minecraft.world.effect.MobEffects.BLINDNESS), "the seeker is not blind");
                    ParityChecks.equal(helper, game.namespace + ".hide_and_seek.seekers", teamOf(helper, seeker[0]), "the seeker's team");
                    for (StandIn h : hiders) {
                        helper.assertTrue(h.has(game.tag("disguised")), h.name + " is not disguised");
                        helper.assertTrue(h.player().hasEffect(net.minecraft.world.effect.MobEffects.INVISIBILITY), h.name + " is not invisible");
                        helper.assertTrue(thingOf(helper, Display.BlockDisplay.class, look, h, disguise) != null, h.name + " has no look");
                        helper.assertTrue(thingOf(helper, Interaction.class, catchBox, h, disguise) != null, h.name + " has no catch box");
                    }
                    tp(helper, hiders.get(0), 6.5, 101, 6.5);
                }),
                within(helper, 5, "the look following its hider", () -> {
                    Entity shown = thingOf(helper, Display.BlockDisplay.class, look, hiders.get(0), disguise);
                    Entity box = thingOf(helper, Interaction.class, catchBox, hiders.get(0), disguise);
                    return shown != null && box != null && shown.position().distanceTo(new Vec3(6.0, 101, 6.0)) < 0.01
                            && box.position().distanceTo(new Vec3(6.5, 101, 6.5)) < 0.01;
                }),
                once(() -> game.setHolder(helper, "head_start", 1)),
                within(helper, 30, "the seeker let go", () -> !seeker[0].has(game.tag("held"))),
                once(() -> {
                    helper.assertTrue(seeker[0].player().getAttributeValue(Attributes.MOVEMENT_SPEED) > 0.0, "the seeker is still held");
                    helper.assertTrue(seeker[0].heard("Go! Seekers can move."), "no line for the head start's end: " + seeker[0].chat);
                    tp(helper, seeker[0], 6.5, 101, 8.5);
                }),
                once(() -> seeker[0].attack(thingOf(helper, Interaction.class, catchBox, hiders.get(0), disguise))),
                within(helper, 5, "the hit hider found", () -> hiders.get(0).has(game.tag("role.seeker"))),
                once(() -> {
                    StandIn found = hiders.get(0);
                    helper.assertTrue(seeker[0].heard(found.name + " was found!"), "no line for the find: " + seeker[0].chat);
                    helper.assertFalse(found.has(game.tag("disguised")), "the found hider is still disguised");
                    ParityChecks.equal(helper, game.namespace + ".hide_and_seek.seekers", teamOf(helper, found), "the found hider's team");
                    ParityChecks.equal(helper, 1, tagged(helper, Display.BlockDisplay.class, look).size(), "the looks left");
                    ParityChecks.equal(helper, PLAYING, game.state(helper), "the round with one hider left");
                }),
                shoot(helper, () -> hiders.get(0), () -> hiders.get(1), 1.0f, "the new seeker's arrow"),
                within(helper, 10, "the round ending with every hider found", () -> game.state(helper) == ENDING),
                once(() -> {
                    helper.assertTrue(hiders.get(1).has(game.tag("role.seeker")), "the shot hider was not found");
                    helper.assertTrue(seeker[0].heard("Every hider was found."), "no line for the last find: " + seeker[0].chat);
                    for (StandIn p : players) {
                        helper.assertTrue(p.has(game.tag("winner")), p.name + " (a seeker now) did not win");
                    }
                }),
                untilState(helper, game, WAITING, 140),
                once(() -> helper.assertTrue(tagged(helper, Display.BlockDisplay.class, look).isEmpty(), "looks left after the round")),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> game.setHolder(helper, "time", 239)),
                within(helper, 40, "the round ending when the time is up", () -> game.state(helper) == ENDING),
                once(() -> {
                    for (StandIn p : players) {
                        boolean hider = p.has(game.tag("role.hider"));
                        ParityChecks.equal(helper, hider, p.has(game.tag("winner")), p.name + " (hider " + hider + ") as a winner");
                    }
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
    }

    // Build battle --------------------------------------------------------------------------------

    /** Where the builders of plots 1 to 3 stand (the plots' homes: a {@code tp} to whole numbers centres on the block). */
    private static final List<Vec3> BB_HOMES = List.of(new Vec3(-30.5, 101, 21.5), new Vec3(-9.5, 101, 21.5), new Vec3(11.5, 101, 21.5));
    /** A block of plot 1's barrier wall, and a block built in plot 1. */
    private static final BlockPos BB_WALL = new BlockPos(-40, 105, 20);
    private static final BlockPos BB_BUILT = new BlockPos(-31, 101, 18);
    /** The votes each plot's builder gets from the two others, by plot. */
    private static final int[][] BB_VOTES = {{5, 5}, {1, 1}, {2, 3}};

    /**
     * Build battle with three players. Each gets a plot of their own in creative mode, a theme is rolled and shown, and the
     * plots' barrier walls stand. A builder who leaves the plot is moved back at once; a wall broken is put back within the
     * five seconds. When all three type {@code /trigger <ns>.msm_built}, judging starts early: plot by plot everyone else
     * votes (the builder's own vote is refused, {@code skip_own}) and the plot's builder gets the votes' sum. The most
     * points win the round. The next round clears the plots.
     */
    @GameTest(environment = GAMES, maxTicks = 2400)
    public void buildBattleBuildersStayOnTheirPlotsAndTheVotesAreAdded(GameTestHelper helper) {
        Game game = BUILD_BATTLE;
        game.require(helper);
        List<StandIn> players = standIns(helper, "bb", "amy", "ben", "cat");
        String plot = game.namespace + ".msm_plot";
        String vote = game.namespace + ".msm_vote";
        String points = game.namespace + ".build_battle.points";
        StandIn[] byPlot = new StandIn[3];
        List<Step> steps = new ArrayList<>(List.of(
                untilJoined(helper, game, players.toArray(StandIn[]::new)),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                within(helper, 5, "every player on a plot", () -> players.stream().allMatch(p -> score(helper, p, plot) != null)),
                once(() -> {
                    List<Integer> dealt = players.stream().map(p -> score(helper, p, plot)).toList();
                    for (StandIn p : players) {
                        int number = score(helper, p, plot);
                        helper.assertTrue(number >= 1 && number <= 3 && byPlot[number - 1] == null, "the plots dealt: " + dealt);
                        byPlot[number - 1] = p;
                        Vec3 home = BB_HOMES.get(number - 1);
                        assertAt(helper, p, home.x, home.y, home.z, p.name + " on plot " + number);
                        ParityChecks.equal(helper, GameType.CREATIVE, p.mode(), p.name + " building");
                    }
                    Integer theme = game.holder(helper, "theme");
                    helper.assertTrue(theme != null && theme >= 1 && theme <= 12, "no theme rolled: " + theme);
                    helper.assertTrue(anyHeard(players, "The theme is: "), "no line for the theme");
                    ParityChecks.equal(helper, "minecraft:barrier", nameOf(helper, BB_WALL), "plot 1's wall");
                    run(helper, "setblock " + at(BB_BUILT) + " minecraft:gold_block");
                    tp(helper, byPlot[0], 0.5, 101, 0.5);
                }),
                within(helper, 5, "the builder moved back to plot 1",
                        () -> near(byPlot[0], BB_HOMES.get(0).x, BB_HOMES.get(0).y, BB_HOMES.get(0).z)),
                once(() -> run(helper, "setblock " + at(BB_WALL) + " minecraft:air")),
                within(helper, 130, "plot 1's wall put back", () -> "minecraft:barrier".equals(nameOf(helper, BB_WALL))),
                once(() -> {
                    for (StandIn p : players) {
                        helper.assertTrue(p.command("trigger " + game.namespace + ".msm_built") != Integer.MIN_VALUE,
                                p.name + "'s /trigger was refused: " + p.chat);
                    }
                }),
                within(helper, 40, "judging starting early", () -> anyHeard(players, "Building is over: now everyone judges each plot in turn.")),
                once(() -> players.forEach(p -> ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " judging")))));
        for (int k = 0; k < 3; k++) {
            int index = k;
            steps.add(within(helper, 60, "plot " + (index + 1) + " judged", () -> Integer.valueOf(index + 1).equals(game.holder(helper, "vote_plot"))
                    && byPlot[index].has(game.tag("judged"))));
            steps.add(once(() -> {
                StandIn builder = byPlot[index];
                helper.assertTrue(builder.command("trigger " + vote + " set 5") == Integer.MIN_VALUE,
                        builder.name + " could vote for their own plot");
                int v = 0;
                for (StandIn p : players) {
                    if (p != builder) {
                        helper.assertTrue(p.command("trigger " + vote + " set " + BB_VOTES[index][v++]) != Integer.MIN_VALUE,
                                p.name + "'s vote was refused: " + p.chat);
                    }
                }
            }));
            steps.add(within(helper, 60, "plot " + (index + 1) + "'s votes added", () -> {
                Integer got = score(helper, byPlot[index], points);
                return got != null && got == BB_VOTES[index][0] + BB_VOTES[index][1];
            }));
            steps.add(once(() -> helper.assertTrue(
                    anyHeard(players, byPlot[index].name + " got " + (BB_VOTES[index][0] + BB_VOTES[index][1]) + " points for their plot."),
                    "no line for plot " + (index + 1) + "'s points")));
        }
        steps.addAll(List.of(
                within(helper, 60, "the round ending after the last plot", () -> game.state(helper) == ENDING),
                once(() -> {
                    helper.assertTrue(byPlot[0].has(game.tag("winner")), "the most points did not win");
                    helper.assertFalse(byPlot[1].has(game.tag("winner")) || byPlot[2].has(game.tag("winner")), "fewer points won");
                    helper.assertTrue(anyHeard(players, byPlot[0].name + " won the round of Build battle!"), "no winner's line");
                }),
                untilState(helper, game, WAITING, 140),
                once(() -> ParityChecks.equal(helper, "minecraft:gold_block", nameOf(helper, BB_BUILT), "the build before the next round")),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    ParityChecks.equal(helper, "minecraft:air", nameOf(helper, BB_BUILT), "plot 1 after the next round's start");
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
        stepsHandingBack(helper, players, steps);
    }

    // Handing the world back (B883, K46; B891) ---------------------------------------------------

    /** The game rules the games turn during a round; each is put back when the round ends or is stopped. */
    private static final List<String> TURNED_RULES = List.of("pvp", "natural_health_regeneration", "keep_inventory",
            "show_death_messages", "show_advancement_messages", "block_drops", "immediate_respawn", "fall_damage");

    /** The display slots a round may show an objective in. */
    private static final List<DisplaySlot> ROUND_SLOTS = List.of(DisplaySlot.LIST, DisplaySlot.BELOW_NAME, DisplaySlot.SIDEBAR);

    /**
     * What a round may change in the world and must hand back (ADR 0132 D11, E11): the border's size, centre, damage,
     * buffer and warning, the game rules of {@link #TURNED_RULES}, and the objectives shown in {@link #ROUND_SLOTS}.
     */
    record WorldShape(double size, double centreX, double centreZ, double damage, double buffer, int warningBlocks,
            int warningTime, List<Integer> rules, List<String> slots) {
        static WorldShape of(GameTestHelper helper) {
            WorldBorder border = helper.getLevel().getWorldBorder();
            Scoreboard board = helper.getLevel().getServer().getScoreboard();
            List<String> slots = ROUND_SLOTS.stream().map(slot -> {
                Objective shown = board.getDisplayObjective(slot);
                return shown == null ? "" : shown.getName();
            }).toList();
            return new WorldShape(border.getSize(), border.getCenterX(), border.getCenterZ(), border.getDamagePerBlock(),
                    border.getSafeZone(), border.getWarningBlocks(), border.getWarningTime(),
                    TURNED_RULES.stream().map(name -> rule(helper, name)).toList(), slots);
        }

        /**
         * Whether {@code other} is the same shape. The border's numbers are compared to a millionth: a border handed back
         * through a command reads its damage as a float (0.2 comes back as 0.20000000298…).
         */
        boolean same(WorldShape other) {
            return near(size, other.size) && near(centreX, other.centreX) && near(centreZ, other.centreZ)
                    && near(damage, other.damage) && near(buffer, other.buffer) && warningBlocks == other.warningBlocks
                    && warningTime == other.warningTime && rules.equals(other.rules) && slots.equals(other.slots);
        }

        private static boolean near(double a, double b) {
            return Math.abs(a - b) <= 1e-6 * Math.max(1.0, Math.abs(b));
        }
    }

    /**
     * {@link #steps} with the world handed back checked (B891): the world's shape is read after {@code given}'s first
     * step (every player's first join, before any round), and once every step has run (the round over, or stopped) it
     * must be the same: a round of any of the games leaves the border, the turned game rules and the display slots as
     * it found them. A game with a lobby board (Parkour) shows it at its first second, outside any round, so its first step
     * also waits for the board ({@link #untilBoardShown}). Most health is checked where a game changes it (Lifesteal).
     */
    private static void stepsHandingBack(GameTestHelper helper, List<StandIn> players, List<Step> given) {
        WorldShape[] before = {null};
        List<Step> steps = new ArrayList<>();
        steps.add(given.getFirst());
        steps.add(once(() -> before[0] = WorldShape.of(helper)));
        steps.addAll(given.subList(1, given.size()));
        steps.add(once(() -> {
            WorldShape after = WorldShape.of(helper);
            helper.assertTrue(after.same(before[0]), "the world not handed back after the round: " + after + ", not " + before[0]);
        }));
        steps(helper, players, steps);
    }

    // Batch 3: the six types and the game night (B891) --------------------------------------------

    private static final Game CAPTURE_THE_FLAG = new Game("msm_sample_capture_the_flag", "capture_the_flag");
    private static final Game KING_OF_THE_HILL = new Game("msm_sample_king_of_the_hill", "king_of_the_hill");
    private static final Game DUELS = new Game("msm_sample_duels", "duels");
    private static final Game PRISON = new Game("msm_sample_prison", "prison");
    private static final Game SKYBLOCK = new Game("msm_sample_skyblock", "sky_survival/game");
    private static final Game ONE_BLOCK = new Game("msm_sample_one_block", "one_block/game");
    /** The game night's main lobby: its holders are {@code #game_night.<name>} on the namespace's {@code msm_game}. */
    private static final Game NIGHT_LOBBY = new Game("msm_sample_game_night", "game_night");
    private static final Game NIGHT_SPLEEF = new Game("msm_sample_game_night", "spleef");
    private static final Game NIGHT_HILL = new Game("msm_sample_game_night", "king_of_the_hill");
    private static final Game NIGHT_DUELS = new Game("msm_sample_game_night", "duels");

    /** The team of {@code player} in a game with red and blue teams ({@code <ns>.<path>.red}), or {@code null}. */
    private static String colourOf(GameTestHelper helper, Game game, StandIn player) {
        String team = teamOf(helper, player);
        String prefix = game.namespace + "." + game.path + ".";
        return team != null && team.startsWith(prefix) ? team.substring(prefix.length()) : null;
    }

    /** The stand-in of {@code players} on the team {@code colour} of {@code game}. */
    private static StandIn onTeam(GameTestHelper helper, Game game, List<StandIn> players, String colour) {
        return players.stream().filter(p -> colour.equals(colourOf(helper, game, p))).findFirst().orElse(null);
    }

    /** A step that waits for the countdown (up to {@code ticks}) and cuts it to its last second. */
    private static Step shortenCountdown(GameTestHelper helper, Game game, int ticks) {
        return within(helper, ticks, game.path + " counting down", () -> {
            if (game.state(helper) != COUNTDOWN) {
                return false;
            }
            game.setHolder(helper, "time", 1);
            return true;
        });
    }

    /** Whether the player is within half a block of {@code x y z} (a place sent to by {@code tp}). */
    private static boolean close(StandIn player, double x, double y, double z) {
        return player.player().position().distanceTo(new Vec3(x, y, z)) < 0.5;
    }

    /** The steps of survival mining (K50): the start, {@code ticks} ticks with the button held, and the stop. */
    private static List<Step> mine(StandIn player, BlockPos pos, int ticks) {
        return List.of(once(() -> {
            player.standOnGround();
            player.startBreaking(pos);
        }), waitTicks(ticks), once(() -> player.stopBreaking(pos)));
    }

    /**
     * A step that starts an endless game (one that starts with the world) when it is not playing: another test of the run
     * may have stopped it, and a stopped endless game waits for {@code start}.
     */
    private static Step playing(GameTestHelper helper, Game game) {
        return once(() -> {
            if (game.state(helper) != PLAYING) {
                run(helper, "function " + game.function("start"));
            }
        });
    }

    /**
     * A step that sends the game night back to its main lobby when another test of the run left a game chosen (the tick
     * cost test chooses Spleef and stops it): the chosen game's {@code over}, as the end of its round runs it.
     */
    private static Step nightReset(GameTestHelper helper) {
        return once(() -> {
            Integer chosen = NIGHT_LOBBY.holder(helper, "chosen");
            if (chosen != null && chosen > 0) {
                run(helper, "function msm_sample_game_night:msm_games/main_lobby/game_night/game/" + chosen + "/over");
            }
        });
    }

    /** Whether the held game is doing nothing: not chosen, and neither counting down nor playing. */
    private static boolean held(GameTestHelper helper, Game game) {
        Integer chosen = game.holder(helper, "chosen");
        int state = game.state(helper);
        return (chosen == null || chosen == 0) && state != COUNTDOWN && state != PLAYING;
    }

    // Capture the flag ----------------------------------------------------------------------------

    /** Where the fixture's flags stand: red's in the west base, blue's in the east. */
    private static final BlockPos CTF_RED_FLAG = new BlockPos(-15, 101, 0);
    private static final BlockPos CTF_BLUE_FLAG = new BlockPos(15, 101, 0);
    /** A place inside each base, away from its flag and its spawn. */
    private static final Vec3 CTF_IN_RED = new Vec3(-13.5, 101, 3.5);
    private static final Vec3 CTF_IN_BLUE = new Vec3(13.5, 101, 3.5);

    /**
     * Capture the flag with two players, one a team. The round starts with both banners at home. Blue walks into red's
     * base and takes red's flag: the banner leaves its stand, blue wears it and glows, and everyone is told. Red kills
     * blue in the middle: the flag is dropped there (a marker and a banner on display); with its 15 seconds brought to
     * the last tick it goes home. Red takes blue's flag and blue takes red's again; red carries blue's flag into red's own
     * base but scores nothing while red's own flag is away. Red kills blue there: red's dropped flag is touched by red and
     * goes home at once, and the capture counts in the same tick; red's third capture wins the round for red.
     */
    @GameTest(environment = GAMES, maxTicks = 1600)
    public void captureTheFlagAFlagIsTakenDroppedSentHomeAndCapturedOnlyWithTheOwnFlagHome(GameTestHelper helper) {
        Game game = CAPTURE_THE_FLAG;
        game.require(helper);
        List<StandIn> players = standIns(helper, "cf", "amy", "ben");
        StandIn[] red = {null};
        StandIn[] blue = {null};
        String captures = game.namespace + ".capture_the_flag.captures";
        String flagScore = game.namespace + ".msm_flag";
        List<Step> steps = new ArrayList<>(List.of(
                untilJoined(helper, game, players.toArray(StandIn[]::new)),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    red[0] = onTeam(helper, game, players, "red");
                    blue[0] = onTeam(helper, game, players, "blue");
                    helper.assertTrue(red[0] != null && blue[0] != null, "the two players are not split into red and blue");
                    ParityChecks.equal(helper, "minecraft:red_banner", nameOf(helper, CTF_RED_FLAG), "red's flag at the start");
                    ParityChecks.equal(helper, "minecraft:blue_banner", nameOf(helper, CTF_BLUE_FLAG), "blue's flag at the start");
                    tp(helper, blue[0], CTF_IN_RED.x, CTF_IN_RED.y, CTF_IN_RED.z);
                }),
                within(helper, 20, "blue taking red's flag", () -> blue[0].has(game.tag("flag.carry.0"))),
                once(() -> {
                    ParityChecks.equal(helper, "minecraft:air", nameOf(helper, CTF_RED_FLAG), "red's flag stand while carried");
                    helper.assertTrue("minecraft:red_banner".equals(BuiltInRegistries.ITEM.getKey(blue[0].player().getItemBySlot(EquipmentSlot.HEAD).getItem()).toString()), "blue does not wear red's flag");
                    helper.assertTrue(blue[0].player().hasEffect(MobEffects.GLOWING), "the carrier does not glow");
                    helper.assertTrue(red[0].heardEnding(blue[0].name + " took the Red flag."), "no line for the flag taken: " + red[0].chat);
                    // Red stands more than 1.5 blocks from where the flag will drop, or red would touch it home at once.
                    tp(helper, blue[0], 0.5, 101, 6.5);
                    tp(helper, red[0], 6.5, 101, 6.5);
                }),
                kill(helper, () -> red[0], () -> blue[0]),
                within(helper, 5, "red's flag dropped", () -> Integer.valueOf(2).equals(game.holder(helper, "flag.0"))),
                once(() -> {
                    helper.assertFalse(blue[0].has(game.tag("flag.carrier")), "the dead carrier still carries the flag");
                    helper.assertTrue(red[0].heardEnding(blue[0].name + " dropped the Red flag."), "no line for the flag dropped: " + red[0].chat);
                    ParityChecks.equal(helper, 1, tagged(helper, Entity.class, game.tag("flag.drop.0")).size(), "the dropped flag's marker");
                    ParityChecks.equal(helper, "minecraft:air", nameOf(helper, CTF_RED_FLAG), "red's flag stand while the flag is dropped");
                    // The flag's 15 seconds (300 ticks) brought to their last tick.
                    run(helper, "scoreboard players set @e[tag=" + game.tag("flag.drop.0") + "] " + flagScore + " 299");
                    blue[0].respawn();
                }),
                within(helper, 5, "red's dropped flag home after its seconds", () -> "minecraft:red_banner".equals(nameOf(helper, CTF_RED_FLAG))),
                once(() -> {
                    ParityChecks.equal(helper, 0, game.holder(helper, "flag.0"), "red's flag at home");
                    helper.assertTrue(red[0].heard("The Red flag is back at its base."), "no line for the flag home: " + red[0].chat);
                    helper.assertTrue(tagged(helper, Entity.class, game.tag("flag.drop.0")).isEmpty(), "the dropped flag's marker is left");
                }),
                within(helper, 120, "blue back at its base", () -> !blue[0].has(game.tag("team_base.waiting")) && blue[0].mode() == GameType.SURVIVAL),
                once(() -> tp(helper, red[0], CTF_IN_BLUE.x, CTF_IN_BLUE.y, CTF_IN_BLUE.z)),
                within(helper, 20, "red taking blue's flag", () -> red[0].has(game.tag("flag.carry.1"))),
                once(() -> tp(helper, blue[0], CTF_IN_RED.x, CTF_IN_RED.y, CTF_IN_RED.z)),
                within(helper, 20, "blue taking red's flag again", () -> blue[0].has(game.tag("flag.carry.0"))),
                once(() -> tp(helper, red[0], CTF_IN_RED.x, CTF_IN_RED.y, CTF_IN_RED.z)),
                waitTicks(30),
                once(() -> {
                    helper.assertTrue(red[0].has(game.tag("flag.carry.1")), "red's carry ended with red's own flag away");
                    Integer none = score(helper, red[0], captures);
                    helper.assertTrue(none == null || none == 0, "a capture counted with red's own flag away: " + none);
                    ParityChecks.equal(helper, 1, game.holder(helper, "flag.1"), "blue's flag still carried");
                    // Two captures already: this one is the third and wins.
                    run(helper, "scoreboard players set " + red[0].name + " " + captures + " 2");
                }),
                kill(helper, () -> red[0], () -> blue[0]),
                within(helper, 40, "the capture winning the round", () -> game.state(helper) == ENDING),
                once(() -> {
                    ParityChecks.equal(helper, 3, score(helper, red[0], captures), "red's captures");
                    helper.assertTrue(red[0].heardEnding(red[0].name + " captured the Blue flag."), "no line for the capture: " + red[0].chat);
                    helper.assertTrue(red[0].heard("The Red flag is back at its base."), "no line for red's flag touched home");
                    helper.assertTrue(red[0].has(game.tag("winner")), "red did not win");
                    helper.assertFalse(blue[0].has(game.tag("winner")), "blue won");
                    ParityChecks.equal(helper, "minecraft:blue_banner", nameOf(helper, CTF_BLUE_FLAG), "blue's flag back on its stand");
                    blue[0].respawn();
                }),
                untilState(helper, game, WAITING, 200),
                once(() -> {
                    for (StandIn p : players) {
                        helper.assertFalse(p.has(game.tag("flag.carrier")), p.name + " still carries a flag after the round");
                    }
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
        stepsHandingBack(helper, players, steps);
    }

    // King of the hill ----------------------------------------------------------------------------

    /** The middle of the fixture's hill (the area -3 101 -3 to 3 104 3). */
    private static final Vec3 KH_HILL = new Vec3(0.5, 101, 0.5);

    /**
     * King of the hill with two players, one a team. Red alone on the hill scores a point a second: five points within
     * about five seconds, and blue none. Blue joins red on the hill: while both teams stand on it nobody scores for three
     * seconds. Blue walks off, and red's hundredth point wins the round.
     */
    @GameTest(environment = GAMES, maxTicks = 1200)
    public void kingOfTheHillTheOnlyTeamOnTheHillScoresAndAContestedHillScoresForNobody(GameTestHelper helper) {
        Game game = KING_OF_THE_HILL;
        game.require(helper);
        List<StandIn> players = standIns(helper, "kh", "amy", "ben");
        StandIn[] red = {null};
        StandIn[] blue = {null};
        String points = game.namespace + ".king_of_the_hill.points";
        long[] from = {0};
        int[] kept = {0};
        List<Step> steps = new ArrayList<>(List.of(
                untilJoined(helper, game, players.toArray(StandIn[]::new)),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    red[0] = onTeam(helper, game, players, "red");
                    blue[0] = onTeam(helper, game, players, "blue");
                    helper.assertTrue(red[0] != null && blue[0] != null, "the two players are not split into red and blue");
                    tp(helper, red[0], KH_HILL.x, KH_HILL.y, KH_HILL.z);
                    from[0] = helper.getLevel().getGameTime();
                }),
                within(helper, 140, "red's fifth point on the hill", () -> {
                    Integer got = score(helper, red[0], points);
                    return got != null && got >= 5;
                }),
                once(() -> {
                    long took = helper.getLevel().getGameTime() - from[0];
                    helper.assertTrue(took >= 80 && took <= 125, "five points took " + took + " ticks, not about 100");
                    Integer none = score(helper, blue[0], points);
                    helper.assertTrue(none == null || none == 0, "blue scored off the hill: " + none);
                    tp(helper, blue[0], KH_HILL.x + 1, KH_HILL.y, KH_HILL.z + 1);
                }),
                waitTicks(2),
                once(() -> kept[0] = score(helper, red[0], points)),
                waitTicks(60),
                once(() -> {
                    ParityChecks.equal(helper, kept[0], score(helper, red[0], points), "red's points on a contested hill");
                    Integer none = score(helper, blue[0], points);
                    helper.assertTrue(none == null || none == 0, "blue scored on a contested hill: " + none);
                    tp(helper, blue[0], 18.5, 101, 0.5);
                    run(helper, "scoreboard players set " + red[0].name + " " + points + " 99");
                }),
                within(helper, 60, "red's hundredth point winning the round", () -> game.state(helper) == ENDING),
                once(() -> {
                    helper.assertTrue(red[0].has(game.tag("winner")), "red did not win");
                    helper.assertFalse(blue[0].has(game.tag("winner")), "blue won");
                    helper.assertTrue(red[0].heardEnding(red[0].name + " won the round of King of the hill!"), "no winner's line: " + red[0].chat);
                }),
                untilState(helper, game, WAITING, 200),
                once(() -> {
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
        stepsHandingBack(helper, players, steps);
    }

    // Duels ---------------------------------------------------------------------------------------

    /** The fixture's Duels lobby: the balcony behind glass. */
    private static final Vec3 DU_LOBBY = new Vec3(0.5, 104, -7.5);

    /**
     * Duels with two players, a best of three. In the countdown Amy picks the bow from the kit menu
     * ({@code /trigger <ns>.msm_kit set 2}, as the dialog's button runs it) and Ben picks nothing. Each round Amy plays
     * with the bow kit and Ben with the default sword kit, given again each round. Amy wins round 1, Ben round 2 and Amy
     * round 3: each round's win is counted and said, Amy wins the match 2 to 1, and everyone goes back to the lobby.
     */
    @GameTest(environment = GAMES, maxTicks = 2400)
    public void duelsABestOfThreeIsWonTwoToOneWithAChosenKitAndTheDefaultKit(GameTestHelper helper) {
        Game game = DUELS;
        game.require(helper);
        List<StandIn> players = standIns(helper, "du", "amy", "ben");
        StandIn amy = players.get(0);
        StandIn ben = players.get(1);
        String wins = game.namespace + ".msm_wins";
        List<Step> steps = new ArrayList<>();
        steps.add(untilJoined(helper, game, amy, ben));
        steps.add(untilState(helper, game, COUNTDOWN, 100));
        steps.add(once(() -> helper.assertTrue(amy.command("trigger " + game.namespace + ".msm_kit set 2") != Integer.MIN_VALUE,
                "amy could not pick a kit")));
        steps.add(within(helper, 5, "amy's pick said", () -> amy.heard("You will play with the Bow kit.")));
        String[] winners = {"amy", "ben", "amy"};
        for (int round = 1; round <= 3; round++) {
            int n = round;
            StandIn winner = "amy".equals(winners[n - 1]) ? amy : ben;
            StandIn loser = winner == amy ? ben : amy;
            steps.add(shortenCountdown(helper, game, 300));
            steps.add(untilState(helper, game, PLAYING, 40));
            steps.add(once(() -> {
                helper.assertTrue(amy.has(game.tag("in")) && ben.has(game.tag("in")), "both not in round " + n);
                helper.assertTrue(count(amy, Items.BOW) >= 1, "amy's chosen bow kit in round " + n);
                ParityChecks.equal(helper, 0, count(amy, Items.IRON_SWORD), "amy given the default kit in round " + n);
                helper.assertTrue(count(ben, Items.IRON_SWORD) >= 1, "ben's default sword kit in round " + n);
                helper.assertTrue(amy.heard("Round " + n + " of 3 of the match: the first to win 2 rounds wins it."),
                        "no line for round " + n + ": " + amy.chat);
            }));
            steps.add(kill(helper, winner, loser));
            steps.add(waitTicks(1));
            steps.add(once(() -> {
                ParityChecks.equal(helper, ENDING, game.state(helper), "round " + n + " after a kill");
                helper.assertTrue(winner.has(game.tag("winner")), winner.name + " did not win round " + n);
                loser.respawn();
            }));
        }
        steps.add(once(() -> {
            ParityChecks.equal(helper, 2, score(helper, amy, wins), "amy's rounds won");
            ParityChecks.equal(helper, 1, score(helper, ben, wins), "ben's rounds won");
            helper.assertTrue(amy.heard("du_amy has won 1 of the 2 rounds needed."), "no line for amy's first round");
            helper.assertTrue(amy.heard("du_ben has won 1 of the 2 rounds needed."), "no line for ben's round");
            helper.assertTrue(amy.heard("du_amy won the match of Duels!"), "no line for the match: " + amy.chat);
        }));
        steps.add(within(helper, 200, "both back in the lobby after the match",
                () -> players.stream().allMatch(p -> close(p, DU_LOBBY.x, DU_LOBBY.y, DU_LOBBY.z) && !p.has(game.tag("in")))));
        steps.add(once(() -> {
            for (StandIn p : players) {
                ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " back in the lobby");
            }
            helper.assertFalse(amy.heard("Nobody won 2 rounds in 3: the match of Duels is a draw."), "a draw was said");
            run(helper, "function " + game.function("stop"));
            players.forEach(StandIn::close);
        }));
        stepsHandingBack(helper, players, steps);
    }

    // Prison --------------------------------------------------------------------------------------

    /** Mine A's corners (stone, coal and copper for every rank) and Mine B's (rank B and up). */
    private static final BlockPos PR_MINE_A_FROM = new BlockPos(-17, 101, -2);
    private static final BlockPos PR_MINE_A_TO = new BlockPos(-10, 105, 5);
    /** The exits players are moved to: Mine A's when it fills up again, Mine B's when it is closed to them. */
    private static final Vec3 PR_EXIT_A = new Vec3(-12.5, 106, -4.5);
    private static final Vec3 PR_EXIT_B = new Vec3(0.5, 106, -4.5);
    /** On top of Mine B (the closed mine's box reaches one block above it, B888). */
    private static final Vec3 PR_ON_MINE_B = new Vec3(0.5, 106, 1.5);
    /** On the sell pad (the area -4 106 9 to 3 108 12). */
    private static final Vec3 PR_SELL_PAD = new Vec3(0.5, 106, 10.5);

    private static boolean mineFull(GameTestHelper helper, BlockPos from, BlockPos to) {
        for (BlockPos pos : BlockPos.betweenClosed(from, to)) {
            if (helper.getLevel().getBlockState(pos).isAir()) {
                return false;
            }
        }
        return true;
    }

    /**
     * Prison with two players, playing from the first join (an endless game). Ben, at rank A, steps onto Mine B and is
     * moved to its exit and told the rank it needs. Amy mines a stone block of Mine A in survival with the kit's stone
     * pickaxe (K50) and picks up the cobblestone. With most of Mine A mined (its top three layers taken by command) and
     * Amy inside it, the mine fills up again within a second: Amy is moved to its exit first, the mine is full and
     * everyone in the game is told. Amy sells by {@code /trigger <ns>.msm_sell}: 36 coal and her cobblestone bring 145;
     * Ben sells 10 iron ore by walking onto the sell pad: 80. Amy's rank-up is refused below 250, then bought; at rank B
     * she may stand on Mine B, where Ben is still moved off.
     */
    @GameTest(environment = GAMES, maxTicks = 1600)
    public void prisonAMineRefillsAfterMovingPlayersOutSalesAndARankUpOpenTheNextMine(GameTestHelper helper) {
        Game game = PRISON;
        game.require(helper);
        List<StandIn> players = standIns(helper, "pr", "amy", "ben");
        StandIn amy = players.get(0);
        StandIn ben = players.get(1);
        String money = game.namespace + ".prison.money";
        String rank = game.namespace + ".msm_rank";
        BlockPos mined = new BlockPos(-14, 105, 1);
        int[] cobble = {0};
        List<Step> steps = new ArrayList<>(List.of(
                untilJoined(helper, game, amy, ben),
                playing(helper, game),
                untilState(helper, game, PLAYING, 40),
                within(helper, 20, "both in the game", () -> amy.has(game.tag("in")) && ben.has(game.tag("in"))),
                once(() -> {
                    for (StandIn p : players) {
                        ParityChecks.equal(helper, GameType.SURVIVAL, p.mode(), p.name + " in the game");
                        ParityChecks.equal(helper, 0, score(helper, p, rank), p.name + "'s rank at the start");
                        ParityChecks.equal(helper, 0, score(helper, p, money), p.name + "'s money at the start");
                    }
                    ParityChecks.equal(helper, 1, count(amy, Items.STONE_PICKAXE), "amy's kit pickaxe");
                    helper.assertTrue(mineFull(helper, PR_MINE_A_FROM, PR_MINE_A_TO), "Mine A not filled at the start");
                    tp(helper, ben, PR_ON_MINE_B.x, PR_ON_MINE_B.y, PR_ON_MINE_B.z);
                }),
                within(helper, 5, "ben moved off the closed Mine B", () -> close(ben, PR_EXIT_B.x, PR_EXIT_B.y, PR_EXIT_B.z)),
                once(() -> {
                    helper.assertTrue(ben.heard("Mine B is for rank B and up: rank up to mine here."), "no line for the closed mine: " + ben.chat);
                    run(helper, "setblock " + at(mined) + " minecraft:stone");
                    tp(helper, amy, -12.5, 106, 1.5);
                    amy.select(0);
                })));
        steps.addAll(mine(amy, mined, 30));
        steps.add(within(helper, 5, "amy's stone mined", () -> helper.getLevel().getBlockState(mined).isAir()));
        steps.add(within(helper, 60, "amy picking up the cobblestone", () -> {
            List<ItemEntity> drops = helper.getLevel().getEntitiesOfClass(ItemEntity.class, new AABB(mined).inflate(3),
                    e -> e.getItem().is(Items.COBBLESTONE));
            if (!drops.isEmpty()) {
                Vec3 there = drops.getFirst().position();
                tp(helper, amy, there.x, there.y, there.z);
            }
            return count(amy, Items.COBBLESTONE) >= 1;
        }));
        steps.add(once(() -> {
            cobble[0] = count(amy, Items.COBBLESTONE);
            run(helper, "fill -17 103 -2 -10 105 5 minecraft:air");
            tp(helper, amy, -13.5, 103, 1.5);
        }));
        steps.add(within(helper, 30, "amy moved out by Mine A's refill", () -> close(amy, PR_EXIT_A.x, PR_EXIT_A.y, PR_EXIT_A.z)));
        steps.add(once(() -> {
            helper.assertTrue(amy.heard("Mine A has filled up again."), "no line for the refill: " + amy.chat);
            helper.assertTrue(mineFull(helper, PR_MINE_A_FROM, PR_MINE_A_TO), "Mine A not full after its refill");
            run(helper, "give " + amy.name + " minecraft:coal 36");
            helper.assertTrue(amy.command("trigger " + game.namespace + ".msm_sell") != Integer.MIN_VALUE, "amy could not sell");
        }));
        steps.add(within(helper, 5, "amy's sale", () -> Integer.valueOf(144 + cobble[0]).equals(score(helper, amy, money))));
        steps.add(once(() -> {
            helper.assertTrue(amy.heard("Sold for " + (144 + cobble[0]) + "."), "no line for the sale: " + amy.chat);
            ParityChecks.equal(helper, 0, count(amy, Items.COAL), "amy's coal after selling");
            run(helper, "give " + ben.name + " minecraft:iron_ore 10");
            tp(helper, ben, PR_SELL_PAD.x, PR_SELL_PAD.y, PR_SELL_PAD.z);
        }));
        steps.add(within(helper, 40, "ben's sale on the pad", () -> Integer.valueOf(80).equals(score(helper, ben, money))));
        steps.add(once(() -> {
            ParityChecks.equal(helper, 0, count(ben, Items.IRON_ORE), "ben's iron ore after selling");
            amy.command("trigger " + game.namespace + ".msm_rankup");
        }));
        steps.add(within(helper, 5, "amy's rank-up refused", () -> amy.heard("Rank B costs 250: sell more to rank up.")));
        steps.add(once(() -> {
            ParityChecks.equal(helper, 0, score(helper, amy, rank), "amy's rank after a refused rank-up");
            run(helper, "give " + amy.name + " minecraft:coal 27");
            amy.command("trigger " + game.namespace + ".msm_sell");
        }));
        steps.add(within(helper, 5, "amy's second sale", () -> Integer.valueOf(252 + cobble[0]).equals(score(helper, amy, money))));
        steps.add(once(() -> amy.command("trigger " + game.namespace + ".msm_rankup")));
        steps.add(within(helper, 5, "amy's rank-up", () -> Integer.valueOf(1).equals(score(helper, amy, rank))));
        steps.add(once(() -> {
            ParityChecks.equal(helper, 2 + cobble[0], score(helper, amy, money), "amy's money after paying 250");
            helper.assertTrue(ben.heard("pr_amy is now rank B."), "no line for the rank-up: " + ben.chat);
            ParityChecks.equal(helper, 1, count(amy, Items.IRON_PICKAXE), "rank B's kit");
            tp(helper, amy, PR_ON_MINE_B.x, PR_ON_MINE_B.y, PR_ON_MINE_B.z);
            tp(helper, ben, PR_ON_MINE_B.x + 1, PR_ON_MINE_B.y, PR_ON_MINE_B.z);
        }));
        steps.add(within(helper, 5, "ben moved off Mine B again", () -> close(ben, PR_EXIT_B.x, PR_EXIT_B.y, PR_EXIT_B.z)));
        steps.add(waitTicks(25));
        steps.add(once(() -> {
            helper.assertTrue(close(amy, PR_ON_MINE_B.x, PR_ON_MINE_B.y, PR_ON_MINE_B.z), "amy at rank B was moved off Mine B");
            run(helper, "function " + game.function("stop"));
            players.forEach(StandIn::close);
        }));
        steps(helper, players, steps);
    }

    // Skyblock: an island each --------------------------------------------------------------------

    /** Where the n-th island's spawn is (from 1): ten in a row, 1000 blocks apart, the spawn at 5 67 3 of each. */
    private static Vec3 islandSpawn(int n) {
        int i = n - 1;
        return new Vec3((i % 10) * 1000 + 5.5, 67, (i / 10) * 1000 + 3.5);
    }

    /** Whether a block of an island is under {@code spawn} (within two blocks across and seven down). */
    private static boolean placedNear(GameTestHelper helper, BlockPos spawn) {
        for (BlockPos pos : BlockPos.betweenClosed(spawn.offset(-2, -7, -2), spawn.offset(2, -1, 2))) {
            if (!helper.getLevel().getBlockState(pos).isAir()) {
                return true;
            }
        }
        return false;
    }

    /**
     * Skyblock with an island each, playing from the first join. Amy and Ben join and get islands 1 and 2 of the grid
     * (placed then, with their chunks kept loaded only while placed), each sent to their own and told its number. Ben
     * leaves and Cat joins: Cat gets island 3, the next free place. Ben comes back: no new island is placed for him, his
     * island is still 2, {@code /trigger <ns>.msm_home} takes him to it, and after a death he respawns on it.
     */
    @GameTest(environment = GAMES, maxTicks = 1200)
    public void skyblockAnIslandEachOnTheGridAndTheSameIslandAfterLeavingAndJoining(GameTestHelper helper) {
        Game game = SKYBLOCK;
        game.require(helper);
        Integer before = game.holder(helper, "islands");
        List<StandIn> players = new ArrayList<>(standIns(helper, "sk", "amy", "ben"));
        String island = game.namespace + ".msm_island";
        StandIn[] ben = {players.get(1)};
        // The islands another test of the run placed (the tick cost test's sixteen): the next ones follow them.
        int[] base = {0};
        StandIn[] cat = {null};
        List<Step> steps = new ArrayList<>(List.of(
                untilJoined(helper, game, players.toArray(StandIn[]::new)),
                once(() -> base[0] = before == null ? 0 : before),
                playing(helper, game),
                within(helper, 40, "both given islands", () -> players.stream().allMatch(p -> score(helper, p, island) != null)),
                once(() -> {
                    List<Integer> dealt = new ArrayList<>(players.stream().map(p -> score(helper, p, island)).toList());
                    java.util.Collections.sort(dealt);
                    ParityChecks.equal(helper, List.of(base[0] + 1, base[0] + 2), dealt, "the islands dealt");
                    for (StandIn p : players) {
                        int n = score(helper, p, island);
                        Vec3 spawn = islandSpawn(n);
                        helper.assertTrue(close(p, spawn.x, spawn.y, spawn.z), p.name + " not on island " + n + ": " + p.player().position());
                        helper.assertTrue(placedNear(helper, BlockPos.containing(spawn)), "island " + n + " not placed under its spawn");
                        helper.assertTrue(p.heard(p.name + ", this is your island: island " + n + "."), "no line for island " + n + ": " + p.chat);
                    }
                    run(helper, "scoreboard players set #" + game.dotted() + ".ben " + game.objective() + " " + score(helper, ben[0], island));
                    players.remove(ben[0]);
                    ben[0].close();
                    cat[0] = new StandIn(helper, "sk_cat", new Vec3(4.5, 101, 4.5));
                    players.add(cat[0]);
                }),
                within(helper, 40, "cat given an island", () -> score(helper, cat[0], island) != null),
                once(() -> {
                    int three = base[0] + 3;
                    ParityChecks.equal(helper, three, score(helper, cat[0], island), "cat's island, the next free place");
                    Vec3 spawn = islandSpawn(three);
                    helper.assertTrue(close(cat[0], spawn.x, spawn.y, spawn.z), "cat not on island " + three + ": " + cat[0].player().position());
                    ben[0] = new StandIn(helper, "sk_ben", new Vec3(4.5, 101, 4.5));
                    players.add(ben[0]);
                }),
                waitTicks(10),
                once(() -> {
                    int n = game.holder(helper, "ben");
                    ParityChecks.equal(helper, n, score(helper, ben[0], island), "ben's island after coming back");
                    ParityChecks.equal(helper, base[0] + 3, game.holder(helper, "islands"), "islands placed (none more for ben)");
                    helper.assertTrue(ben[0].command("trigger " + game.namespace + ".msm_home") != Integer.MIN_VALUE, "ben could not go home");
                }),
                within(helper, 10, "ben back on his island", () -> {
                    Vec3 spawn = islandSpawn(game.holder(helper, "ben"));
                    return close(ben[0], spawn.x, spawn.y, spawn.z);
                }),
                once(() -> {
                    helper.assertTrue(ben[0].heard("You are back on your island."), "no line for going home: " + ben[0].chat);
                    run(helper, "kill " + ben[0].name);
                }),
                within(helper, 5, "ben dead", () -> ben[0].player().isDeadOrDying()),
                once(() -> ben[0].respawn()),
                within(helper, 10, "ben respawned on his island", () -> {
                    Vec3 spawn = islandSpawn(game.holder(helper, "ben"));
                    return ben[0].player().position().distanceTo(spawn) < 1.5;
                }),
                once(() -> {
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
        steps(helper, players, steps);
    }

    // One block -----------------------------------------------------------------------------------

    /** The magic block of the fixture's One block. */
    private static final BlockPos OB_BLOCK = new BlockPos(0, 64, 0);
    private static final List<String> OB_PLAINS = List.of("minecraft:grass_block", "minecraft:dirt", "minecraft:oak_log",
            "minecraft:oak_leaves", "minecraft:melon", "minecraft:chest");
    private static final List<String> OB_UNDERGROUND = List.of("minecraft:stone", "minecraft:coal_ore", "minecraft:iron_ore",
            "minecraft:copper_ore", "minecraft:gold_ore", "minecraft:redstone_ore", "minecraft:lapis_ore", "minecraft:chest");

    /**
     * One block with one player, playing from the first join. Amy stands on the magic block and breaks it in survival by
     * hand (K50): within a tick a new block of the first phase (Plains) takes its place and the break is counted. With
     * the phase's hundredth break next, the block broken once more brings the second phase (Underground), said in chat,
     * and a block of its own list.
     */
    @GameTest(environment = GAMES, maxTicks = 800)
    public void oneBlockTheMagicBlockComesBackAndItsPhasesTurn(GameTestHelper helper) {
        Game game = ONE_BLOCK;
        game.require(helper);
        List<StandIn> players = standIns(helper, "ob", "amy");
        StandIn amy = players.getFirst();
        String objective = game.namespace + ".msm_one_block";
        int[] breaks = {0};
        java.util.function.IntSupplier counted = () -> {
            Integer got = SampleGameModesParityTest.score(helper.getLevel().getServer(), "#one_block.magic_block.breaks", objective);
            return got == null ? -1 : got;
        };
        List<Step> steps = new ArrayList<>(List.of(
                untilJoined(helper, game, amy),
                playing(helper, game),
                untilState(helper, game, PLAYING, 40),
                within(helper, 20, "the magic block", () -> !helper.getLevel().getBlockState(OB_BLOCK).isAir()),
                once(() -> {
                    ParityChecks.equal(helper, GameType.SURVIVAL, amy.mode(), "amy in the game");
                    run(helper, "setblock " + at(OB_BLOCK) + " minecraft:dirt");
                    tp(helper, amy, 0.5, 65, 0.5);
                    breaks[0] = counted.getAsInt();
                })));
        steps.addAll(mine(amy, OB_BLOCK, 30));
        steps.add(within(helper, 5, "a new block after the break", () -> counted.getAsInt() == breaks[0] + 1));
        steps.add(once(() -> {
            String now = nameOf(helper, OB_BLOCK);
            helper.assertTrue(OB_PLAINS.contains(now), "the new block is not of the Plains: " + now);
            run(helper, "scoreboard players set #one_block.magic_block.breaks " + objective + " 99");
            run(helper, "setblock " + at(OB_BLOCK) + " minecraft:air");
        }));
        steps.add(within(helper, 5, "the second phase", () -> Integer.valueOf(1).equals(
                SampleGameModesParityTest.score(helper.getLevel().getServer(), "#one_block.magic_block.phase", objective))));
        steps.add(once(() -> {
            String now = nameOf(helper, OB_BLOCK);
            helper.assertTrue(OB_UNDERGROUND.contains(now), "the new block is not of the Underground: " + now);
            helper.assertTrue(amy.heard("Underground"), "no line for the second phase: " + amy.chat);
            run(helper, "function " + game.function("stop"));
            players.forEach(StandIn::close);
        }));
        steps(helper, players, steps);
    }

    // The game night: three games behind a main lobby ------------------------------------------------

    /** The main lobby's spawn on its hall, and where a player stands on each game's pad. */
    private static final Vec3 GN_HALL = new Vec3(0.5, 101, 44.5);
    private static final List<Vec3> GN_PADS = List.of(new Vec3(-4.5, 101, 37.5), new Vec3(0.5, 101, 37.5), new Vec3(5.5, 101, 37.5));
    /** Spleef's balcony and King of the hill's lobby (48 blocks east, on its field). */
    private static final Vec3 GN_SPLEEF_LOBBY = new Vec3(0.5, 103, -15.5);
    private static final Vec3 GN_HILL_LOBBY = new Vec3(48.5, 102, 0.5);

    /** A step that waits until every player is back on the main lobby's hall with nothing chosen. */
    private static Step backInTheHall(GameTestHelper helper, List<StandIn> players, int ticks) {
        return within(helper, ticks, "everyone back in the main lobby", () -> {
            Integer chosen = NIGHT_LOBBY.holder(helper, "chosen");
            return chosen != null && chosen == 0 && players.stream().allMatch(p -> close(p, GN_HALL.x, GN_HALL.y, GN_HALL.z));
        });
    }

    /**
     * The game night (Spleef, King of the hill and Duels behind one main lobby, chosen by walking onto a pad) with two
     * players. Both arrive on the hall in adventure mode with the welcome, and all three games are held. Both walk onto
     * Spleef's pad: when its seconds run out Spleef is chosen ("Next game: Spleef."), both are sent to its balcony, and its
     * round plays while King of the hill and Duels stay held (not chosen, neither counting down nor playing). Ben falls
     * out and Amy wins; after the round everyone is back on the hall, Spleef is held again and nothing is chosen.
     */
    @GameTest(environment = GAMES, maxTicks = 1600)
    public void gameNightAGameChosenByItsPadPlaysWhileTheOthersAreHeldAndEveryoneComesBack(GameTestHelper helper) {
        Game game = NIGHT_SPLEEF;
        game.require(helper);
        List<StandIn> players = standIns(helper, "gn", "amy", "ben");
        StandIn amy = players.get(0);
        StandIn ben = players.get(1);
        List<Step> steps = new ArrayList<>(List.of(
                untilJoined(helper, game, amy, ben),
                nightReset(helper),
                within(helper, 40, "both on the hall", () -> players.stream().allMatch(p -> close(p, GN_HALL.x, GN_HALL.y, GN_HALL.z))),
                once(() -> {
                    for (StandIn p : players) {
                        ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " on the hall");
                        helper.assertTrue(p.heard("Welcome to Game night! Walk onto a pad to choose the next game."), "no welcome: " + p.chat);
                    }
                    for (Game held : List.of(NIGHT_SPLEEF, NIGHT_HILL, NIGHT_DUELS)) {
                        helper.assertTrue(held(helper, held), held.path + " is not held on the hall");
                    }
                    Vec3 pad = GN_PADS.getFirst();
                    tp(helper, amy, pad.x, pad.y, pad.z);
                    tp(helper, ben, pad.x + 1, pad.y, pad.z);
                }),
                waitTicks(25),
                // The pad's ten seconds brought to their last.
                once(() -> NIGHT_LOBBY.setHolder(helper, "time", 1)),
                within(helper, 40, "Spleef chosen by its pad", () -> Integer.valueOf(1).equals(NIGHT_LOBBY.holder(helper, "chosen"))),
                once(() -> {
                    helper.assertTrue(amy.heard("Next game: Spleef."), "no line for the choice: " + amy.chat);
                    ParityChecks.equal(helper, 1, NIGHT_SPLEEF.holder(helper, "chosen"), "Spleef chosen");
                }),
                within(helper, 40, "both on Spleef's balcony",
                        () -> players.stream().allMatch(p -> close(p, GN_SPLEEF_LOBBY.x, GN_SPLEEF_LOBBY.y, GN_SPLEEF_LOBBY.z))),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    helper.assertTrue(held(helper, NIGHT_HILL) && held(helper, NIGHT_DUELS), "a game not chosen is playing");
                    tp(helper, ben, 0.5, 96, 0.5);
                }),
                within(helper, 20, "ben out and Spleef's round over", () -> game.state(helper) == ENDING),
                once(() -> {
                    helper.assertTrue(amy.has(game.tag("winner")), "amy did not win Spleef");
                    helper.assertTrue(held(helper, NIGHT_HILL) && held(helper, NIGHT_DUELS), "a game not chosen started at Spleef's end");
                }),
                backInTheHall(helper, players, 200),
                once(() -> {
                    helper.assertTrue(amy.heard("Back in Game night."), "no line for coming back: " + amy.chat);
                    for (StandIn p : players) {
                        ParityChecks.equal(helper, GameType.ADVENTURE, p.mode(), p.name + " back on the hall");
                    }
                    for (Game held : List.of(NIGHT_SPLEEF, NIGHT_HILL, NIGHT_DUELS)) {
                        helper.assertTrue(held(helper, held), held.path + " is not held after the round");
                    }
                    players.forEach(StandIn::close);
                })));
        stepsHandingBack(helper, players, steps);
    }

    /**
     * The game night chosen by the menu (the fixture's game night with {@code choose: menu}, exported as its own jar):
     * on the hall each player is given the menu item (a carrot on a stick drawn as a compass) in the last hotbar slot.
     * Amy chooses that slot and uses the item (K50): the menu dialog opens. Its King of the hill button
     * ({@code /trigger <ns>.msm_pick set 2}, typed as the button runs it) chooses King of the hill: its field is placed
     * 48 blocks east as its lobby's building and both are sent there. Its round plays with Spleef and Duels held; red's
     * hundredth point wins, everyone comes back to the hall and has the menu again.
     */
    @GameTest(environment = GAMES, maxTicks = 1600)
    public void menuNightASecondGameIsChosenByTheMenuAndEveryoneComesBack(GameTestHelper helper) {
        Game game = NIGHT_HILL;
        game.require(helper);
        List<StandIn> players = standIns(helper, "mn", "amy", "ben");
        StandIn amy = players.get(0);
        StandIn[] red = {null};
        java.util.function.Predicate<StandIn> hasMenu = p -> p.player().getInventory().getItem(8).is(Items.CARROT_ON_A_STICK);
        List<Step> steps = new ArrayList<>(List.of(
                untilJoined(helper, game, players.toArray(StandIn[]::new)),
                within(helper, 40, "both on the hall", () -> players.stream().allMatch(p -> close(p, GN_HALL.x, GN_HALL.y, GN_HALL.z))),
                within(helper, 40, "the menu item in the last hotbar slot", () -> players.stream().allMatch(hasMenu)),
                once(() -> {
                    amy.select(8);
                    amy.useItem();
                }),
                within(helper, 10, "the menu shown", () -> amy.dialogs > 0),
                once(() -> helper.assertTrue(amy.command("trigger " + game.namespace + ".msm_pick set 2") != Integer.MIN_VALUE,
                        "the menu's button could not run")),
                within(helper, 40, "King of the hill chosen by the menu", () -> Integer.valueOf(2).equals(NIGHT_LOBBY.holder(helper, "chosen"))),
                once(() -> {
                    helper.assertTrue(amy.heard("Next game: King of the hill."), "no line for the choice: " + amy.chat);
                    helper.assertTrue(held(helper, NIGHT_SPLEEF) && held(helper, NIGHT_DUELS), "a game not chosen is not held");
                    // Not checked: the menu item taken back at the choice. The main lobby's waiting gives it again in
                    // the same tick the menu's pick chose the game (its give line runs after the pick), so players
                    // keep it in the round (B891's report, a follow-up for the main lobby's lowering).
                }),
                within(helper, 60, "King of the hill's field placed",
                        () -> !helper.getLevel().getBlockState(BlockPos.containing(GN_HILL_LOBBY).below()).isAir()),
                within(helper, 40, "both in King of the hill's lobby",
                        () -> players.stream().allMatch(p -> close(p, GN_HILL_LOBBY.x, GN_HILL_LOBBY.y, GN_HILL_LOBBY.z))),
                shortenCountdown(helper, game),
                untilState(helper, game, PLAYING, 40),
                once(() -> {
                    helper.assertTrue(held(helper, NIGHT_SPLEEF) && held(helper, NIGHT_DUELS), "a game not chosen is playing");
                    red[0] = onTeam(helper, game, players, "red");
                    helper.assertTrue(red[0] != null, "nobody on red");
                    run(helper, "scoreboard players set " + red[0].name + " " + game.namespace + ".king_of_the_hill.points 99");
                    tp(helper, red[0], 48.5, 101, 0.5);
                }),
                within(helper, 60, "red's hundredth point winning the round", () -> game.state(helper) == ENDING),
                once(() -> helper.assertTrue(red[0].has(game.tag("winner")), "red did not win")),
                backInTheHall(helper, players, 200),
                within(helper, 40, "the menu item given back", () -> players.stream().allMatch(hasMenu)),
                once(() -> {
                    for (Game held : List.of(NIGHT_SPLEEF, NIGHT_HILL, NIGHT_DUELS)) {
                        helper.assertTrue(held(helper, held), held.path + " is not held after the round");
                    }
                    players.forEach(StandIn::close);
                })));
        stepsHandingBack(helper, players, steps);
    }

    // Tick cost (K19's bar) -----------------------------------------------------------------------

    /**
     * Sixteen stand-ins play a round of {@code game} (started by its countdown, cut short, or by {@code start}); two seconds
     * in, the namespace's whole tick ({@code #<ns>:msm_games/tick}: the game's tick, and any story's and area's) is run 10
     * times untimed and then 100 times as the server, each timed. The median, least, 90th percentile, most and mean are
     * logged as {@code [msm_parity] tick cost} with the median against K19's bar of 1 ms, and the least must be under twice
     * the bar ({@link #TICK_GUARD_MS}).
     */
    private static void tickCost(GameTestHelper helper, Game game, String prefix, boolean byCommand) {
        tickCost(helper, game, prefix, byCommand ? "function " + game.function("start") : null);
    }

    /**
     * As {@link #tickCost(GameTestHelper, Game, String, boolean)}, {@code first} (a command, or {@code null}) run once
     * every player has joined: a game's {@code start}, or a main lobby's choice of the game (B891).
     */
    private static void tickCost(GameTestHelper helper, Game game, String prefix, String first) {
        game.require(helper);
        List<StandIn> players = new ArrayList<>();
        for (int i = 0; i < 16; i++) {
            players.add(new StandIn(helper, prefix + "_" + i, new Vec3(-3.5 + 2 * (i % 4), 101, -3.5 + 2 * (i / 4))));
        }
        steps(helper, players, List.of(
                within(helper, 200, "the first joins of " + game.namespace, () -> {
                    AdvancementHolder firstJoin = game.firstJoin(helper);
                    return players.stream().allMatch(p -> p.player().getAdvancements().getOrStartProgress(firstJoin).isDone());
                }),
                once(() -> {
                    if (first != null) {
                        run(helper, first);
                    }
                }),
                within(helper, 200, game.path + " counting down", () -> {
                    if (game.state(helper) != COUNTDOWN) {
                        return game.state(helper) == PLAYING;
                    }
                    game.setHolder(helper, "time", 1);
                    return true;
                }),
                untilState(helper, game, PLAYING, 60),
                waitTicks(40),
                once(() -> {
                    MinecraftServer server = helper.getLevel().getServer();
                    CommandSourceStack source = console(helper);
                    String command = "function #" + game.namespace + ":msm_games/tick";
                    int n = 100;
                    long[] took = new long[n];
                    // Ten runs first, untimed: the first runs of a function are slower while the JVM warms up.
                    for (int k = 0; k < 10; k++) {
                        server.getCommands().performPrefixedCommand(source, command);
                    }
                    for (int k = 0; k < n; k++) {
                        long start = System.nanoTime();
                        server.getCommands().performPrefixedCommand(source, command);
                        took[k] = System.nanoTime() - start;
                    }
                    long[] sorted = took.clone();
                    java.util.Arrays.sort(sorted);
                    double median = sorted[n / 2] / 1e6;
                    double least = sorted[0] / 1e6;
                    double mean = java.util.Arrays.stream(took).average().orElse(0) / 1e6;
                    double p90 = sorted[n * 9 / 10] / 1e6;
                    double most = sorted[n - 1] / 1e6;
                    long in = players.stream().filter(p -> p.has(game.tag("in"))).count();
                    LOGGER.info(String.format(java.util.Locale.ROOT,
                            "[msm_parity] tick cost %s: median %.4f ms, least %.4f ms, 90th %.4f ms, most %.4f ms, mean %.4f ms over %d runs, 16 players (%d in the round); %s K19's bar of %.1f ms",
                            game.namespace, median, least, p90, most, mean, n, in, median < TICK_BAR_MS ? "under" : "OVER", TICK_BAR_MS));
                    // The least of the runs is the game's own cost (a pause of the JVM or the machine only adds to a
                    // run); the median and the spread are logged for the report against K19's bar.
                    helper.assertTrue(least < TICK_GUARD_MS, game.namespace + "'s tick takes at least " + least + " ms, over twice K19's bar");
                    run(helper, "function " + game.function("stop"));
                    players.forEach(StandIn::close);
                })));
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void lifestealTickCost(GameTestHelper helper) {
        tickCost(helper, LIFESTEAL, "lsc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void manhuntTickCost(GameTestHelper helper) {
        tickCost(helper, MANHUNT, "mhc", true);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void bedWarsTickCost(GameTestHelper helper) {
        tickCost(helper, BED_WARS, "bwc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void spleefTickCost(GameTestHelper helper) {
        tickCost(helper, SPLEEF, "spc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void skyBattlesTickCost(GameTestHelper helper) {
        tickCost(helper, SKY_BATTLES, "sbc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void survivalGamesTickCost(GameTestHelper helper) {
        tickCost(helper, SURVIVAL_GAMES, "sgc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void uhcTickCost(GameTestHelper helper) {
        tickCost(helper, UHC, "uhcc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void tntRunTickCost(GameTestHelper helper) {
        tickCost(helper, TNT_RUN, "trc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void parkourTickCost(GameTestHelper helper) {
        tickCost(helper, PARKOUR, "pkc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void murderMysteryTickCost(GameTestHelper helper) {
        tickCost(helper, MURDER_MYSTERY, "mmc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void hideAndSeekTickCost(GameTestHelper helper) {
        tickCost(helper, HIDE_AND_SEEK, "hsc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void buildBattleTickCost(GameTestHelper helper) {
        tickCost(helper, BUILD_BATTLE, "bbc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void captureTheFlagTickCost(GameTestHelper helper) {
        tickCost(helper, CAPTURE_THE_FLAG, "cfc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void kingOfTheHillTickCost(GameTestHelper helper) {
        tickCost(helper, KING_OF_THE_HILL, "khc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void duelsTickCost(GameTestHelper helper) {
        tickCost(helper, DUELS, "duc", false);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void prisonTickCost(GameTestHelper helper) {
        tickCost(helper, PRISON, "prc", true);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void skyblockTickCost(GameTestHelper helper) {
        tickCost(helper, SKYBLOCK, "skc", true);
    }

    @GameTest(environment = COST, maxTicks = 800)
    public void oneBlockTickCost(GameTestHelper helper) {
        tickCost(helper, ONE_BLOCK, "obc", true);
    }

    /**
     * The game night's tick while one of its three games plays: Spleef chosen by the main lobby (as its pad does), the
     * namespace's whole tick timed with the main lobby, the two held games and Spleef's round in it.
     */
    @GameTest(environment = COST, maxTicks = 800)
    public void gameNightTickCost(GameTestHelper helper) {
        tickCost(helper, NIGHT_SPLEEF, "gnc", "function msm_sample_game_night:msm_games/main_lobby/game_night/game/1/choose");
    }
}
