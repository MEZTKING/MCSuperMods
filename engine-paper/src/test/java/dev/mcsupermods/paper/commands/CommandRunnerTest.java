package dev.mcsupermods.paper.commands;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import dev.mcsupermods.paper.actions.ActionBench;
import dev.mcsupermods.paper.content.ArgumentKind;
import dev.mcsupermods.paper.content.PaperIndex;
import dev.mcsupermods.paper.content.PaperIndex.Argument;
import dev.mcsupermods.paper.content.PaperIndex.Command;
import dev.mcsupermods.paper.content.PaperIndex.EventCommand;
import dev.mcsupermods.paper.content.PaperIndex.Runs;
import dev.mcsupermods.paper.scripts.ScriptHost;
import io.papermc.paper.command.brigadier.CommandSourceStack;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.entity.Entity;
import org.bukkit.entity.EntityType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockbukkit.mockbukkit.entity.PlayerMock;

/**
 * The registrar and the runner under MockBukkit, over a stand-in for Paper's registrar ({@link FakeCommands}): a command
 * that runs its own event (ADR 0144 D5), the signal command's word into the script event {@code command}, the commands
 * registered again at a reload (B1096 PR13) and a rule that waits on someone who then leaves (B1096 PR14). The index's
 * arguments are numbers, words and text: Paper's own argument types need a running server (B780 P7).
 */
class CommandRunnerTest {
    /** A rule book as the Rules compiler writes them for Paper: a signal's rule, a command's event handler, a wait. */
    private static final String BOOK = "msm.actions.define('demo:rules/rules/hello/command_used', function (e) {"
            + " say('action', e.player ? e.player.name : 'nobody', JSON.stringify(e.args)); });"
            + " msm.events.on('command', function (e) {"
            + "   if (e.id !== 'demo:msm_signal') { say('command', e.id, e.source === undefined ? 'no one' : e.source.name, JSON.stringify(e.args)); return; }"
            + "   var word = e.args['signal']; var source = e.source;"
            + "   if (word === 'arena_start') { say('signal', word, source === undefined ? 'no one' : source.name, e.world.dimension); }"
            + "   if (word === 'gate') { e.world.setBlock({ x: 0, y: 9, z: 0 }, 'minecraft:gold_block'); e.world.runCommand('say open');"
            + "     say('gate', e.world.getBlock({ x: 0, y: 9, z: 0 })); }"
            + "   if (word === 'wait') { msm.schedule(20, function () {"
            // What the compiler writes after a wait: the rule stops when the one it is about has gone (playerGone, mobDead).
            + "     if (source !== undefined && !source.isAlive) { say('gone'); return; } say('still here', source === undefined ? 'no one' : source.name); }); }"
            + " });";

    private ActionBench bench;
    private CommandRunner runner;
    private PaperIndex index;
    private FakeCommands registrar;
    private PlayerMock ann;

    private static Argument arg(String name, ArgumentKind type, boolean optional) {
        return new Argument(name, type, Optional.empty(), Optional.empty(), optional);
    }

    private static List<JsonObject> actions(String json) {
        List<JsonObject> out = new ArrayList<>();
        JsonParser.parseString(json).getAsJsonArray().forEach(e -> out.add(e.getAsJsonObject()));
        return out;
    }

    @BeforeEach
    void setUp() {
        bench = new ActionBench();
        // MockBukkit cannot make the quiet sender a function command runs through; the console stands in.
        runner = new CommandRunner(bench.log, () -> bench.server.getConsoleSender());
        index = new PaperIndex(2, "msm_demo", "msm_pack", 273, List.of("demo"), List.of(
                new Command("greet", List.of("msm_greet"), "demo", 0, List.of(arg("count", ArgumentKind.INTEGER, false), arg("note", ArgumentKind.TEXT, true)),
                        new Runs.Function("demo:greet")),
                new Command("msm_signal_demo", List.of(), "demo", 2, List.of(arg("signal", ArgumentKind.WORD, false)), new Runs.Signal("demo:msm_signal"))),
                List.of(), List.of(
                        new EventCommand("hello", List.of("hi"), "demo", 0, List.of(arg("who", ArgumentKind.WORD, true), arg("loud", ArgumentKind.BOOLEAN, true)),
                                "demo:hello_rules_command_used", actions("[{\"type\":\"give_item\",\"item\":\"minecraft:stick\",\"count\":2},"
                                        + "{\"type\":\"run_script\",\"handler\":\"demo:rules/rules/hello/command_used\"}]")),
                        new EventCommand("tally", List.of(), "demo", 0, List.of(arg("holders", ArgumentKind.SCORE_HOLDERS, false)), "demo:tally",
                                actions("[{\"type\":\"run_script\",\"handler\":\"demo:rules/rules/hello/command_used\"}]")),
                        new EventCommand("fly", List.of(), "demo", 0, List.of(), "demo:fly",
                                actions("[{\"type\":\"heal\",\"amount\":1},{\"type\":\"set_variant\",\"variant\":\"red\"}]"))),
                List.of("msm/demo/script/rules/book.js"));
        registrar = new FakeCommands();
        ann = bench.server.addPlayer("Ann");
        ann.setOp(true);
        ann.teleport(new Location(bench.world, 8.5, 5, 8.5, 0, 0));
    }

    @AfterEach
    void tearDown() {
        bench.close();
    }

    private CommandSourceStack by(PlayerMock player) {
        return new FakeCommands.Source(player.getLocation(), player, player);
    }

    private CommandSourceStack byTheConsole() {
        return new FakeCommands.Source(new Location(bench.world, 0.5, 5, 0.5), bench.server.getConsoleSender(), null);
    }

    private int run(String line, CommandSourceStack source) throws CommandSyntaxException {
        return registrar.getDispatcher().execute(line, source);
    }

    @Test
    void registersTheFunctionAndSignalCommandsThenTheOnesThatRunAnEvent() {
        CommandRegistrar.Counts counts = CommandRegistrar.register(registrar, index, runner, bench.log);
        assertEquals(new CommandRegistrar.Counts(3, 1), counts, "greet, hello and tally are commands; the signal command is a signal");
        assertEquals(List.of("greet: A command of msm_demo (MCSuperMods)", "msm_greet: A command of msm_demo (MCSuperMods)",
                "msm_signal_demo: Rules signals of msm_demo (MCSuperMods)", "hello: A command of msm_demo (MCSuperMods)",
                "hi: A command of msm_demo (MCSuperMods)", "tally: A command of msm_demo (MCSuperMods)"), registrar.descriptions);
        // /fly's event holds an action only the Fabric mod runs, so the whole command is left out, as Fabric drops it.
        assertNull(registrar.getDispatcher().getRoot().getChild("fly"));
    }

    @Test
    void theSignalCommandsWordReachesTheRuleThatListensForIt() throws CommandSyntaxException {
        CommandRegistrar.register(registrar, index, runner, bench.log);
        runner.scripts(bench.load(BOOK));
        assertEquals(1, run("msm_signal_demo arena_start", byTheConsole()));
        assertEquals(1, run("msm_signal_demo arena_start", by(ann)));
        assertEquals(1, run("msm_signal_demo other_word", by(ann)));
        assertEquals(List.of("signal arena_start no one " + bench.world.getKey(), "signal arena_start Ann " + bench.world.getKey()), bench.said());
        assertEquals(3, runner.signalCount());
    }

    @Test
    void aSignalsRuleRunsAtOnceInsideTheCommand() throws CommandSyntaxException {
        // B1096 PR4: no extra deferral. The rule's API step has acted and its command step has been handed to the server
        // (which carries it out once the running command returns) by the time the signal command answers.
        CommandRegistrar.register(registrar, index, runner, bench.log);
        runner.scripts(bench.load(BOOK));
        run("msm_signal_demo gate", byTheConsole());
        assertEquals(Material.GOLD_BLOCK, bench.world.getBlockAt(0, 9, 0).getType());
        assertEquals(List.of("gate minecraft:gold_block"), bench.said());
        assertEquals(1, bench.dispatched.size());
        assertTrue(bench.dispatched.getFirst().endsWith(" run say open"), bench.dispatched.getFirst());
        assertSame(bench.server.getConsoleSender(), bench.senders.getFirst(), "the world's commands run as the console (B1096 PR11)");
    }

    @Test
    void aSignalWithoutAScriptHostIsStillCounted() throws CommandSyntaxException {
        CommandRegistrar.register(registrar, index, runner, bench.log);
        assertNull(runner.scripts());
        assertEquals(1, run("msm_signal_demo arena_start", byTheConsole()));
        assertEquals(1, runner.signalCount());
        // A host that has stopped is left alone.
        ScriptHost host = bench.load(BOOK);
        runner.scripts(host);
        host.stop();
        assertEquals(1, run("msm_signal_demo arena_start", by(ann)));
        assertEquals(List.of(), bench.said());
    }

    @Test
    void aCommandsEventRunsItsActionsThenTheCommandEventFires() throws CommandSyntaxException {
        CommandRegistrar.register(registrar, index, runner, bench.log);
        runner.scripts(bench.load(BOOK));
        assertEquals(1, run("hello Bo true", by(ann)));
        assertEquals(1, run("hi", by(ann)));
        assertEquals(1, run("hello Cy", byTheConsole()));
        assertEquals(List.of("action Ann {\"who\":\"Bo\",\"loud\":true}", "command demo:hello Ann {\"who\":\"Bo\",\"loud\":true}",
                "action Ann {}", "command demo:hello Ann {}",
                "action nobody {\"who\":\"Cy\"}", "command demo:hello no one {\"who\":\"Cy\"}"), bench.said());
        assertEquals(4, ann.getInventory().getItem(0).getAmount(), "two sticks each time Ann ran it; none for the console");
        assertEquals(0, runner.signalCount());
    }

    @Test
    void aFunctionCommandRunsItsFunctionAndFiresTheCommandEvent() throws CommandSyntaxException {
        CommandRegistrar.register(registrar, index, runner, bench.log);
        runner.scripts(bench.load(BOOK));
        assertEquals(1, run("greet 3 hello there", by(ann)));
        assertEquals(1, run("msm_greet 4", byTheConsole()));
        String arena = bench.world.getKey().asString();
        assertEquals(List.of("execute in " + arena + " positioned 8.5 5 8.5 rotated 0 0 as " + ann.getUniqueId()
                + " run function demo:greet {count:3,note:\"hello there\"}",
                "execute in " + arena + " positioned 0.5 5 0.5 rotated 0 0 run function demo:greet {count:4}"), bench.dispatched);
        // The command's id is its namespace and label (the alias typed does not change it); the arguments as a script reads them.
        assertEquals(List.of("command demo:greet Ann {\"count\":3,\"note\":\"hello there\"}", "command demo:greet no one {\"count\":4}"),
                bench.said());
    }

    @Test
    void aScriptReadsScoreHoldersAsAnArrayOfNames() throws CommandSyntaxException {
        CommandRegistrar.register(registrar, index, runner, bench.log);
        runner.scripts(bench.load(BOOK));
        run("tally Ann", by(ann));
        assertEquals(List.of("action Ann {\"holders\":[\"Ann\"]}", "command demo:tally Ann {\"holders\":[\"Ann\"]}"), bench.said());
        assertEquals(new com.google.gson.JsonPrimitive(1.5f), ArgumentValues.script(MacroValue.of(1.5f)));
        assertEquals(new com.google.gson.JsonPrimitive(2.5), ArgumentValues.script(MacroValue.of(2.5)));
    }

    @Test
    void aCommandsEventRunsWithoutAScriptHost() throws CommandSyntaxException {
        CommandRegistrar.register(registrar, index, runner, bench.log);
        assertEquals(1, run("hello", by(ann)));
        assertEquals(2, ann.getInventory().getItem(0).getAmount());
    }

    @Test
    void anArgumentIsCheckedBeforeAnythingRuns() {
        CommandRegistrar.register(registrar, index, runner, bench.log);
        runner.scripts(bench.load(BOOK));
        assertThrows(CommandSyntaxException.class, () -> run("hello Bo maybe", by(ann)));
        assertThrows(CommandSyntaxException.class, () -> run("msm_signal_demo", by(ann)));
        assertEquals(List.of(), bench.said());
        assertNull(ann.getInventory().getItem(0));
    }

    @Test
    void theCommandsAreRegisteredAgainAtAReloadAndEachStillRunsOnce() throws CommandSyntaxException {
        // B1096 PR13: Paper calls the COMMANDS handler again at /minecraft:reload with a fresh registrar. The same
        // runner and the same script host serve the new trees: one rule run for one command, never two.
        CommandRegistrar.Counts first = CommandRegistrar.register(registrar, index, runner, bench.log);
        runner.scripts(bench.load(BOOK));
        run("msm_signal_demo arena_start", by(ann));
        registrar = new FakeCommands();
        CommandRegistrar.Counts second = CommandRegistrar.register(registrar, index, runner, bench.log);
        assertEquals(first, second);
        assertEquals(6, registrar.descriptions.size());
        run("msm_signal_demo arena_start", by(ann));
        run("hello", by(ann));
        assertEquals(List.of("signal arena_start Ann " + bench.world.getKey(), "signal arena_start Ann " + bench.world.getKey(),
                "action Ann {}", "command demo:hello Ann {}"), bench.said());
        assertEquals(2, runner.signalCount(), "the count goes on over the reload");
    }

    @Test
    void aRuleThatWaitedStopsWhenItsPlayerHasQuitOrItsMobIsGone() throws CommandSyntaxException {
        // B1096 PR14: after a wait the rule checks that the one it is about is still alive, which on Paper is
        // isValid() && !isDead(): a player who quit and a mob that was removed both read as gone.
        CommandRegistrar.register(registrar, index, runner, bench.log);
        ScriptHost host = bench.load(BOOK);
        runner.scripts(host);
        // A server takes a player who quits out of the world, so isValid() is false (measured, B1096 PR14); MockBukkit
        // only marks the player offline, so this Bo says what a server's player says.
        PlayerMock bo = new PlayerMock(bench.server, "Bo") {
            @Override
            public boolean isValid() {
                return isOnline();
            }
        };
        bench.server.addPlayer(bo);
        bo.setOp(true);
        Entity cow = bench.world.spawnEntity(new Location(bench.world, 2.5, 5, 2.5), EntityType.COW);
        Entity pig = bench.world.spawnEntity(new Location(bench.world, 3.5, 5, 2.5), EntityType.PIG);
        run("msm_signal_demo wait", by(ann));
        run("msm_signal_demo wait", by(bo));
        run("msm_signal_demo wait", new FakeCommands.Source(cow.getLocation(), bench.server.getConsoleSender(), cow));
        run("msm_signal_demo wait", new FakeCommands.Source(pig.getLocation(), bench.server.getConsoleSender(), pig));
        run("msm_signal_demo wait", byTheConsole());
        assertEquals(5, host.pendingSchedules());
        bo.disconnect();
        cow.remove();
        // The commands ran in the first tick; 20 ticks after that tick's end the wait is over.
        for (int tick = 1; tick <= 21; tick++) {
            assertEquals(List.of(), bench.said(), "nothing before the wait is over");
            host.tick(tick);
        }
        assertEquals(List.of("still here Ann", "gone", "gone", "still here " + pig.getName(), "still here no one"), bench.said());
        assertEquals(List.of(), host.handlerErrors());
    }
}
