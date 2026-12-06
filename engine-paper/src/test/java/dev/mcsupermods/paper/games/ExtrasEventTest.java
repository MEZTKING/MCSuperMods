package dev.mcsupermods.paper.games;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import java.io.IOException;
import net.kyori.adventure.text.logger.slf4j.ComponentLogger;
import org.bukkit.GameMode;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.WorldCreator;
import org.bukkit.block.Block;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.plugin.Plugin;
import org.bukkit.scoreboard.Criteria;
import org.bukkit.scoreboard.Objective;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockbukkit.mockbukkit.MockBukkit;
import org.mockbukkit.mockbukkit.ServerMock;
import org.mockbukkit.mockbukkit.entity.PlayerMock;
import org.mockbukkit.mockbukkit.world.WorldMock;

/** The extras' event logic under MockBukkit (B780 P7: events only; the real checks run on a Paper server). */
class ExtrasEventTest {
    private ServerMock server;
    private WorldMock world;
    private Plugin plugin;
    private GameContext context;
    private Objective state;

    @BeforeEach
    void setUp() throws IOException {
        server = MockBukkit.mock();
        world = server.addSimpleWorld("arena");
        plugin = MockBukkit.createMockPlugin();
        JsonObject root = JsonParser.parseString(GameFileTest.arenaText()).getAsJsonObject();
        root.addProperty("dimension", world.getKey().toString());
        GameFile file = GameFile.read("x.json", root.toString()).file().orElseThrow();
        MsmLog log = new MsmLog(ComponentLogger.logger("msm_paper_test"), "msm_paper_test");
        context = new GameContext(plugin, log, file, new GameCommands(log));
        state = server.getScoreboardManager().getMainScoreboard().registerNewObjective("demo.msm_game", Criteria.DUMMY, "game");
    }

    @AfterEach
    void tearDown() {
        MockBukkit.unmock();
    }

    private void setState(int value) {
        state.getScore("#arena.main.state").setScore(value);
        context.watch().update();
    }

    private boolean breaks(BlockProtection protection, PlayerMock player, int x, int y, int z) {
        Block block = world.getBlockAt(x, y, z);
        block.setType(Material.STONE);
        BlockBreakEvent event = new BlockBreakEvent(block, player);
        protection.onBreak(event);
        return !event.isCancelled();
    }

    private boolean places(BlockProtection protection, PlayerMock player, int x, int y, int z) {
        Block block = world.getBlockAt(x, y, z);
        block.setType(Material.AIR);
        BlockPlaceEvent event = new BlockPlaceEvent(block, block.getState(), world.getBlockAt(x, y - 1, z),
                new ItemStack(Material.STONE), player, true, EquipmentSlot.HAND);
        protection.onPlace(event);
        return !event.isCancelled();
    }

    @Test
    void protectionFollowsTheRoundAndTheTags() {
        BlockProtection protection = new BlockProtection(context, context.file().protect().orElseThrow());
        PlayerMock ann = server.addPlayer("Ann");
        ann.setGameMode(GameMode.SURVIVAL);
        setState(0);
        setState(2);
        assertFalse(breaks(protection, ann, 0, 60, 0), "playing, but not in the round");
        ann.addScoreboardTag("demo.game.arena.main.in");
        assertTrue(breaks(protection, ann, 0, 60, 0), "the floor, in the round");
        assertFalse(breaks(protection, ann, 0, 70, 0), "the map");
        assertTrue(places(protection, ann, 0, 70, 0));
        assertTrue(breaks(protection, ann, 0, 70, 0), "her own block, placed this round");
        assertFalse(places(protection, ann, 0, 95, 0), "above the play area");

        assertTrue(places(protection, ann, 1, 70, 1));
        setState(3);
        setState(0);
        protection.stateChanged(3, 0);
        assertFalse(breaks(protection, ann, 1, 70, 1), "the lobby: nothing breaks");
        setState(2);
        protection.stateChanged(0, 2);
        assertFalse(breaks(protection, ann, 1, 70, 1), "last round's block is part of the map now");

        ann.setGameMode(GameMode.CREATIVE);
        assertTrue(breaks(protection, ann, 0, 70, 0), "creative builders are not stopped");
        assertTrue(protection.measured()[0] > 0);
    }

    @Test
    void anotherWorldIsNotTheGames() {
        BlockProtection protection = new BlockProtection(context, context.file().protect().orElseThrow());
        WorldMock other = new WorldMock(new WorldCreator(new NamespacedKey("demo", "other")));
        server.addWorld(other);
        assertFalse(context.isGameWorld(other));
        PlayerMock ann = server.addPlayer("Ann");
        ann.setGameMode(GameMode.SURVIVAL);
        Block block = other.getBlockAt(0, 70, 0);
        block.setType(Material.STONE);
        BlockBreakEvent event = new BlockBreakEvent(block, ann);
        protection.onBreak(event);
        assertFalse(event.isCancelled());
        assertEquals(0, protection.measured()[0]);
    }

    @Test
    void theRoundStateIsReadFromTheScoreboard() {
        setState(1);
        assertEquals(1, context.watch().state());
        assertTrue(context.isGameWorld(world));
        assertEquals(world, context.world());
        PlayerMock ann = server.addPlayer("Ann");
        ann.addScoreboardTag("demo.game.arena.main.in");
        assertFalse(context.inPlay(ann), "a countdown is not play");
        setState(2);
        assertTrue(context.inPlay(ann));
    }

    @Test
    void aKeptOutPlayerIsBannedOnceForRealTime() {
        RealTimeBan ban = new RealTimeBan(context, context.file().ban().orElseThrow());
        PlayerMock ann = server.addPlayer("Ann");
        PlayerMock bob = server.addPlayer("Bob");
        ann.addScoreboardTag("demo.game.arena.main.kept_out");
        ban.tick(1);
        assertTrue(ann.isBanned(), "the tag bans her");
        assertFalse(bob.isBanned());
        assertTrue(ann.getPersistentDataContainer().has(new NamespacedKey(plugin, "kept_out/arena/main")), "the end is on record");
    }
}
