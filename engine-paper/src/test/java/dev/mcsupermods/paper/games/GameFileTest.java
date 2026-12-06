package dev.mcsupermods.paper.games;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.mcsupermods.paper.games.GameFile.Pos;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import org.junit.jupiter.api.Test;

/** The settings reader over the lowering's own golden file (B784): the two sides read and write one format. */
class GameFileTest {
    /** The golden the games lowering's tests write (packages/plugins/games/test/fixtures/paper/arena.json). */
    static String arenaText() throws IOException {
        Path path = Path.of("..", "packages", "plugins", "games", "test", "fixtures", "paper", "arena.json");
        return Files.readString(path, StandardCharsets.UTF_8);
    }

    static GameFile arena() throws IOException {
        return GameFile.read("msm/demo/paper/arena/main.json", arenaText()).file().orElseThrow();
    }

    @Test
    void readsTheLoweringsGolden() throws IOException {
        GameFile.Result result = GameFile.read("msm/demo/paper/arena/main.json", arenaText());
        assertEquals(List.of(), result.errors());
        assertEquals(List.of(), result.warnings());
        GameFile file = result.file().orElseThrow();
        assertEquals("demo:arena/main", file.game());
        assertEquals("Arena", file.name());
        assertEquals("minecraft:overworld", file.dimension());
        assertEquals("demo", file.namespace());
        assertEquals("demo:msm_games/game/arena/main/", file.functionFolder());
        assertEquals("demo.msm_game", file.round().objective());
        assertEquals("#arena.main.state", file.round().state());
        assertEquals(2, file.round().playing());
        assertEquals("demo.game.arena.main.in", file.round().tag("in"));
        assertEquals(Optional.of(new Pos(0, 100, 0)), file.lobbySpawn());
        assertTrue(file.noDeathScreen());
        assertTrue(file.freshWorld());
        assertTrue(file.anySetting());

        GameFile.Protect protect = file.protect().orElseThrow();
        assertEquals(5, protect.breaks().size());
        assertEquals(3, protect.places().size());
        assertEquals(Optional.of("demo.msm_plot"), protect.plotObjective());
        assertEquals(Optional.of("demo.red"), protect.breaks().get(2).team());
        assertEquals(OptionalInt.of(2), protect.breaks().get(4).plot());
        assertEquals(Optional.of("Coal pit"), protect.breaks().get(1).name());

        GameFile.Ban ban = file.ban().orElseThrow();
        assertEquals(3600, ban.seconds());
        assertEquals("demo.game.arena.main.kept_out", ban.tag());
        assertEquals("demo:msm_games/game/arena/main/hearts/return", ban.back());

        GameFile.ShopMenu shop = file.shops().getFirst();
        assertEquals("Red stall", shop.name());
        assertEquals(new Pos(2, 64, 2), shop.at());
        assertEquals(Optional.of("demo.red"), shop.team());
        assertEquals(101, shop.offers().getFirst().value());
        assertEquals("minecraft:iron_ingot", shop.offers().getFirst().costB().orElseThrow().item());
        assertEquals("minecraft:golden_apple[minecraft:rarity=\"epic\"]", Snbt.itemArgument(shop.offers().getFirst().gives()));

        GameFile.KitMenu kits = file.kits().orElseThrow();
        assertEquals("demo.msm_kit", kits.trigger());
        assertEquals(2, kits.kits().size());
        assertEquals("Archer", kits.kits().get(1).name());
        assertEquals(Optional.of("demo:sword_kit"), kits.defaultKit());
    }

    @Test
    void boxesHoldTheirCorners() throws IOException {
        GameFile.Box floor = arena().protect().orElseThrow().breaks().getFirst();
        assertTrue(floor.contains(-5, 60, -5));
        assertTrue(floor.contains(5, 60, 5));
        assertFalse(floor.contains(6, 60, 0));
        assertFalse(floor.contains(0, 61, 0));
    }

    @Test
    void refusesAnotherFormatAndKeepsGoingPastABadSection() throws IOException {
        JsonObject root = JsonParser.parseString(arenaText()).getAsJsonObject();
        root.addProperty("format", 2);
        GameFile.Result refused = GameFile.read("x.json", root.toString());
        assertTrue(refused.file().isEmpty());
        assertTrue(refused.errors().getFirst().contains("format 2"), refused.errors().toString());

        root = JsonParser.parseString(arenaText()).getAsJsonObject();
        root.addProperty("real_time_ban", "soon");
        root.addProperty("later_setting", true);
        GameFile.Result partly = GameFile.read("x.json", root.toString());
        GameFile file = partly.file().orElseThrow();
        assertTrue(file.ban().isEmpty());
        assertTrue(file.protect().isPresent());
        assertEquals(1, partly.errors().size());
        assertTrue(partly.errors().getFirst().endsWith("real_time_ban is off"), partly.errors().toString());
        assertEquals(List.of("x.json: 'later_setting' is not known to this runtime and is left alone"), partly.warnings());

        assertTrue(GameFile.read("x.json", "{").file().isEmpty());
    }

    @Test
    void aFileWithNoSettingStartsNothing() throws IOException {
        JsonObject root = JsonParser.parseString(arenaText()).getAsJsonObject();
        for (String key : List.of("protect_blocks", "real_time_ban", "chest_menus", "no_death_screen", "fresh_world")) {
            root.remove(key);
        }
        assertFalse(GameFile.read("x.json", root.toString()).file().orElseThrow().anySetting());
    }
}
