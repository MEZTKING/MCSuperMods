package dev.mcsupermods.paper.scripts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import dev.mcsupermods.paper.content.IndexReader;
import dev.mcsupermods.paper.content.IndexReaderTest;
import dev.mcsupermods.paper.content.PaperIndex;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.bukkit.Location;
import org.bukkit.event.HandlerList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockbukkit.mockbukkit.entity.PlayerMock;

/**
 * The host itself: loading the index's scripts, one scope each over the sealed shared scope, the sandbox, the time
 * budget and {@code require} as on the Fabric runtime, a name outside the Rules profile, waits and the tick handlers,
 * the cost line, and the two ways in for the runtime's own commands.
 */
class ScriptHostTest {
    private ScriptBench bench;

    @BeforeEach
    void setUp() {
        bench = new ScriptBench();
    }

    @AfterEach
    void tearDown() {
        bench.close();
    }

    @Test
    void eachScriptHasItsOwnScopeOverTheSealedSharedOne() {
        ScriptHost host = bench.load(
                ScriptBench.book("a", "var count = 1; var onlyA = 'a'; say('a', count, typeof onlyB);"),
                ScriptBench.book("b", "var count = 2; var onlyB = 'b'; say('b', count, typeof onlyA);"
                        + " try { Object.prototype.shared = 1; say('wrote'); } catch (e) { say('sealed'); }"
                        + " say(typeof ({}).shared, [1, 2, 3].map(function (n) { return n * 2; }).join(), JSON.stringify({ k: 1 }),"
                        + " Math.max(1, 2), `t${1 + 1}`);"));
        assertEquals(List.of(), host.loadErrors());
        assertEquals(List.of("demo:rules/a", "demo:rules/b"), host.loaded());
        assertEquals(2, host.scriptCount());
        assertEquals(List.of("a 1 undefined", "b 2 undefined", "sealed", "undefined 2,4,6 {\"k\":1} 2 t2"), bench.said());
        assertEquals("demo:rules/a: a 1 undefined", host.scriptLogs().getFirst());
    }

    @Test
    void theSandboxShowsNoJavaAndTheApiIsReadOnly() {
        ScriptHost host = bench.load("say(typeof java, typeof Packages, typeof importPackage, typeof getClass, typeof JavaAdapter,"
                + " typeof load, typeof print, typeof setTimeout);"
                + " try { msm.log = null; say('wrote'); } catch (e) { say(e.name, e.message); }"
                + " try { msm.log.error.constructor('return this')().java; say('reached'); } catch (e) { say('no way out'); }"
                + " say(Object.keys(msm).sort().join());");
        assertEquals(List.of(), host.loadErrors());
        assertEquals("undefined undefined undefined undefined undefined undefined undefined undefined", bench.said().get(0));
        assertEquals("TypeError cannot assign to msm.log: script API objects are read-only", bench.said().get(1));
        assertEquals("actions,bossBars,events,log,players,schedule,storage", bench.said().getLast());
        assertFalse(bench.said().contains("wrote"));
    }

    @Test
    void aScriptThatRunsTooLongIsStoppedAtLoadAndInAHandler() {
        ScriptHost host = ScriptHost.load(bench.plugin, "msm_demo", List.of(
                ScriptBench.book("forever", "try { while (true) {} } catch (e) { say('caught'); }"),
                ScriptBench.book("later", "msm.events.on('server.tick', function () { for (;;) {} }); say('loaded');")), bench.log, 50);
        bench.host = host;
        assertEquals(50, host.budgetMs());
        assertEquals(List.of("demo:rules/later"), host.loaded());
        assertEquals(1, host.loadErrors().size(), host.loadErrors().toString());
        assertEquals("script demo:rules/forever: ran for more than 50 ms and was stopped (msm/demo/script/rules/forever.js); its rules are not run",
                host.loadErrors().getFirst());
        // A timeout is no script exception: a script's try and catch does not swallow it.
        assertEquals(List.of("loaded"), bench.said());
        host.tick(1);
        assertEquals(List.of("script demo:rules/later: server.tick handler: ran for more than 50 ms and was stopped"
                + " (msm/demo/script/rules/later.js)"), host.handlerErrors());
        // The same handler fails again every tick and is logged once in a hundred ticks.
        host.tick(2);
        assertEquals(1, host.handlerErrors().size());
    }

    @Test
    void theDefaultBudgetIsTheFabricRuntimes() {
        assertEquals(2000, bench.load("say('x');").budgetMs());
        assertEquals(2000, MsmContextFactory.DEFAULT_BUDGET_MS);
        assertEquals(10_000, MsmContextFactory.INSTRUCTION_THRESHOLD);
        assertEquals(1000, MsmContextFactory.MAX_STACK_DEPTH);
    }

    @Test
    void requireGivesTheRuntimeAndScriptsOfTheSameNamespace() {
        ScriptHost host = bench.load(
                ScriptBench.book("main", "var rt = require('msm:runtime'); var util = require('./lib/util'); var again = require('./lib/util.js');"
                        + " say(rt.msm === msm, util.twice(4), util === again, module.id);"),
                ScriptBench.book("lib/util", "exports.twice = function (n) { return n * 2; }; say('util loads once');"));
        assertEquals(List.of(), host.loadErrors());
        assertEquals(List.of("util loads once", "true 8 true demo:rules/main"), bench.said());
        assertEquals(List.of("demo:rules/main", "demo:rules/lib/util"), host.loaded());
    }

    @Test
    void requireRefusesAMissingModuleAndAnyOtherId() {
        ScriptHost host = bench.load(
                ScriptBench.book("a", "require('./nope');"),
                ScriptBench.book("b", "require('fs');"),
                ScriptBench.book("c", "require('../../../outside');"),
                ScriptBench.book("d", "try { require('./nope'); } catch (e) { say(e.name, e.message); } say('still runs');"));
        assertEquals(List.of("demo:rules/d"), host.loaded());
        assertEquals(List.of(
                "script demo:rules/a: TypeError: cannot find module './nope' from demo:rules/a (msm/demo/script/rules/a.js#2); its rules are not run",
                "script demo:rules/b: TypeError: cannot find module 'fs': only 'msm:runtime' and relative ids are allowed"
                        + " (msm/demo/script/rules/b.js#2); its rules are not run",
                "script demo:rules/c: TypeError: cannot find module '../../../outside' from demo:rules/c (msm/demo/script/rules/c.js#2);"
                        + " its rules are not run"),
                host.loadErrors());
        assertEquals(List.of("TypeError cannot find module './nope' from demo:rules/d", "still runs"), bench.said());
        assertEquals("rules/lib/util", ScriptHost.resolve("rules/main", "./lib/util.js"));
        assertEquals("util", ScriptHost.resolve("rules/main", "../util"));
        assertEquals(null, ScriptHost.resolve("rules/main", "../../util"));
    }

    @Test
    void aScriptWithASyntaxErrorOrAThrowIsLeftOutAndTheOthersLoad() {
        ScriptHost host = bench.load(
                ScriptBench.book("broken", "var x = ;"),
                ScriptBench.book("throws", "msm.events.on('player.join', function () {}); throw new Error('no');"),
                ScriptBench.book("fine", "msm.events.on('player.join', function () {}); say('fine');"));
        assertEquals(List.of("demo:rules/fine"), host.loaded());
        assertEquals(2, host.loadErrors().size(), host.loadErrors().toString());
        assertTrue(host.loadErrors().get(0).startsWith("script demo:rules/broken: "), host.loadErrors().get(0));
        assertTrue(host.loadErrors().get(0).endsWith("(msm/demo/script/rules/broken.js#2); its rules are not run"), host.loadErrors().get(0));
        assertEquals("script demo:rules/throws: Error: no (msm/demo/script/rules/throws.js#2); its rules are not run", host.loadErrors().get(1));
        // The handler of the script that failed was never kept.
        assertEquals(1, host.handlerCount("player.join"));
    }

    @Test
    void aMemberOutsideTheProfileAtLoadLeavesTheBookOutWithOneLine() {
        ScriptHost host = bench.load(
                ScriptBench.book("arena", "msm.events.on('player.join', function () {});"
                        + " try { msm.commands.register('x'); } catch (e) { say('swallowed'); } say('went on');"),
                ScriptBench.book("other", "msm.events.on('player.join', function () {}); say('other runs');"));
        assertEquals(List.of("rule book demo:rules/arena uses msm.commands, which a Paper server's script host does not have"
                + " (msm/demo/script/rules/arena.js); the book is not run"), host.loadErrors());
        assertEquals(List.of("demo:rules/other"), host.loaded());
        assertEquals(1, host.loadedCount());
        assertEquals(2, host.scriptCount());
        assertEquals(List.of("other runs"), bench.said());
        assertEquals(1, host.handlerCount("player.join"));
    }

    @Test
    void anEventOutsideTheProfileLeavesTheBookOut() {
        ScriptHost host = bench.load("msm.events.on('block.step', function () {});");
        assertEquals(List.of("rule book demo:rules/book uses event 'block.step', which a Paper server's script host does not have"
                + " (msm/demo/script/rules/book.js); the book is not run"), host.loadErrors());
        assertEquals(0, host.loadedCount());
    }

    @Test
    void aMemberOutsideTheProfileInAHandlerStopsThatBookFromThenOn() {
        ScriptHost host = bench.load(
                ScriptBench.book("arena", "var n = 0; msm.actions.define('demo:go', function () {});"
                        + " msm.events.on('server.tick', function (e) { n++; say('tick', n); if (n === 2) { msm.schedule(1, function () { say('late'); });"
                        + " try { e.world.time; } catch (x) { say('swallowed'); } say('went on'); } });"
                        + " msm.events.on('player.join', function () { say('join'); });"),
                ScriptBench.book("other", "msm.events.on('server.tick', function (e) { say('other', e.tick); });"));
        assertEquals(List.of(), host.loadErrors());
        bench.tick(1, 4);
        assertEquals(List.of("tick 1", "other 1", "tick 2", "other 2", "other 3", "other 4"), bench.said());
        assertEquals(List.of("rule book demo:rules/arena uses World.time, which a Paper server's script host does not have"
                + " (msm/demo/script/rules/arena.js); the book is not run"), host.handlerErrors());
        assertEquals(List.of("demo:rules/other"), host.loaded());
        assertEquals(0, host.handlerCount("player.join"));
        assertEquals(1, host.handlerCount("server.tick"));
        assertEquals(Set.of(), host.actionHandlers());
        assertEquals(0, host.pendingSchedules());
    }

    @Test
    void namesTheLanguageItselfAsksForStayQuiet() {
        ScriptHost host = bench.load("msm.events.on('server.tick', function (e) {"
                + " say(JSON.stringify({ a: 1 }), String(e), typeof e.toString, e.hasOwnProperty('tick'), 'tick' in e, 'nope' in e,"
                + " Object.keys(e).sort().join(), typeof e.then, Promise.resolve(e) instanceof Promise); });");
        host.tick(7);
        assertEquals(List.of(), host.handlerErrors());
        assertEquals(List.of("{\"a\":1} [object ServerTickEvent] function true true false tick,world undefined true"), bench.said());
    }

    @Test
    void waitsRunAfterTheirTicksInTheOrderTheyWereAsked() {
        ScriptHost host = bench.load("msm.schedule(2, function () { say('two'); msm.schedule(1, function () { say('three'); }); });"
                + " msm.schedule(1, function () { say('one a'); }); msm.schedule(0, function () { say('one b'); });"
                + " msm.schedule(1.9, function () { say('one c'); });");
        assertEquals(4, host.pendingSchedules());
        host.tick(1);
        assertEquals(List.of(), bench.said(), "a wait of one tick is not over in the tick it was asked in");
        host.tick(2);
        assertEquals(List.of("one a", "one b", "one c"), bench.said());
        host.tick(3);
        assertEquals(List.of("one a", "one b", "one c", "two"), bench.said());
        host.tick(4);
        assertEquals("three", bench.said().getLast());
        assertEquals(0, host.pendingSchedules());
    }

    @Test
    void theTickHandlersRunEachTickAndAPlayersEveryInterval() {
        PlayerMock ann = bench.server.addPlayer("Ann");
        PlayerMock bo = bench.server.addPlayer("Bo");
        ScriptHost host = bench.load("msm.events.on('server.tick', function (e) { say('t', e.tick, e.world.dimension); });"
                + " msm.events.on('player.tick', function (e) { say('p', e.player.name); }, { interval: 5 });"
                + " msm.events.on('player.tick', function (e) { say('slow', e.player.name); });"
                + " msm.events.on('player.tick', function (e) { say('fast', e.player.name); }, { interval: 1 });");
        bench.tick(100, 40);
        List<String> said = bench.said();
        assertEquals("t 100 " + bench.world.getKey(), said.getFirst());
        assertEquals(40, said.stream().filter(s -> s.startsWith("t ")).count());
        // Every 5 ticks a player, every 20 by default, and never more often than every 5.
        assertEquals(8, said.stream().filter(s -> s.equals("p Ann")).count());
        assertEquals(8, said.stream().filter(s -> s.equals("p Bo")).count());
        assertEquals(2, said.stream().filter(s -> s.equals("slow Ann")).count());
        assertEquals(8, said.stream().filter(s -> s.equals("fast Bo")).count());
        // Players are spread over the interval by their entity ids, so two players next to each other do not share a tick.
        assertEquals(1, Math.abs(ann.getEntityId() - bo.getEntityId()));
        assertTrue(said.indexOf("p Ann") != said.indexOf("p Bo") - 1 || said.get(said.indexOf("p Ann") - 1).startsWith("t "), said.toString());
        assertEquals(ScriptHost.PLAYER_TICK_DEFAULT_INTERVAL, 20);
        assertEquals(ScriptHost.PLAYER_TICK_MIN_INTERVAL, 5);
    }

    @Test
    void theCostOfTheTickWorkIsCountedAndWrittenOnceAtTheStop() {
        ScriptHost host = bench.load("msm.events.on('server.tick', function () { var n = 0; for (var i = 0; i < 2000; i++) { n += i; } });");
        assertEquals("rule scripts took 0.000 ms a tick on average and 0.000 ms at most, over 0 ticks with work", host.costLine());
        bench.tick(1, 12);
        assertTrue(host.costLine().matches("rule scripts took \\d+\\.\\d{3} ms a tick on average and \\d+\\.\\d{3} ms at most, over 12 ticks with work"),
                host.costLine());
        assertFalse(host.costLine().startsWith("rule scripts took 0.000 ms a tick on average and 0.000"), host.costLine());
        assertFalse(host.stopping());
        host.listen();
        assertFalse(HandlerList.getRegisteredListeners(bench.plugin).isEmpty());
        host.stop();
        assertTrue(host.stopping());
        assertTrue(HandlerList.getRegisteredListeners(bench.plugin).isEmpty(), "the listeners are taken off");
        host.stop();
    }

    @Test
    void aTickWithNothingToDoCostsNothing() {
        ScriptHost host = bench.load("msm.events.on('player.join', function () {});");
        bench.tick(1, 5);
        assertTrue(host.costLine().endsWith("over 0 ticks with work"), host.costLine());
    }

    @Test
    void theRuntimesCommandsFireTheCommandEvent() {
        PlayerMock ann = bench.server.addPlayer("Ann");
        ScriptHost empty = bench.load("say('no handler');");
        assertFalse(empty.handles("command"));
        assertFalse(empty.fireCommand("demo:msm_signal", null, null, new JsonObject()));

        ScriptHost host = bench.load("msm.events.on('command', function (e) {"
                + " if (e.id !== 'demo:msm_signal' || e.args['signal'] !== 'arena_start') { say('other', e.id, JSON.stringify(e.args)); return; }"
                + " say('signal', e.source === undefined ? 'console' : e.source.name, e.world.dimension, e.source ? e.source.isPlayer : '-'); });");
        JsonObject signal = new JsonObject();
        signal.addProperty("signal", "arena_start");
        assertTrue(host.fireCommand("demo:msm_signal", null, null, signal));
        assertTrue(host.fireCommand("demo:msm_signal", bench.world, ann, signal));
        JsonObject greet = new JsonObject();
        greet.addProperty("count", 3);
        greet.addProperty("who", "Ann");
        assertTrue(host.fireCommand("demo:greet", null, ann, greet));
        assertTrue(host.fireCommand("demo:plain", null, null, null));
        assertEquals(List.of("signal console " + bench.world.getKey() + " -", "signal Ann " + bench.world.getKey() + " true",
                "other demo:greet {\"count\":3,\"who\":\"Ann\"}", "other demo:plain {}"), bench.said());
        // The script got its own copy of the arguments.
        assertEquals("arena_start", signal.get("signal").getAsString());
    }

    @Test
    void aRunScriptActionCallsTheHandlerTheScriptDefined() {
        PlayerMock ann = bench.server.addPlayer("Ann");
        ScriptHost host = bench.load("msm.actions.define('demo:rules/rules/hello/command_used', function (e) {"
                + " say(e.pos.x, e.pos.y, e.pos.z, e.player ? e.player.name : 'nobody', e.block ? e.block.id : 'no block',"
                + " e.args ? JSON.stringify(e.args) : 'no args', e.world.dimension === '" + bench.world.getKey() + "'); });");
        assertEquals(Set.of("demo:rules/rules/hello/command_used"), host.actionHandlers());
        JsonObject args = new JsonObject();
        args.addProperty("who", "Bo");
        Location at = new Location(bench.world, 1.5, 5, -2.5);
        assertTrue(host.runAction("demo:hello", "demo:rules/rules/hello/command_used", new ScriptHost.ActionContext(bench.world, at, null, ann, args)));
        assertTrue(host.runAction("demo:hello", "demo:rules/rules/hello/command_used",
                new ScriptHost.ActionContext(bench.world, at, bench.world.getBlockAt(3, 4, 5), null, null)));
        assertEquals(List.of("1.5 5 -2.5 Ann no block {\"who\":\"Bo\"} true", "3 4 5 nobody minecraft:grass_block no args true"), bench.said());

        assertFalse(host.runAction("demo:hello", "demo:rules/rules/hello/other", new ScriptHost.ActionContext(bench.world, at, null, null, null)));
        assertFalse(host.runAction("demo:hello", "demo:rules/rules/hello/other", new ScriptHost.ActionContext(bench.world, at, null, null, null)));
        assertFalse(host.runAction("demo:hello", "Not An Id", new ScriptHost.ActionContext(bench.world, at, null, null, null)));
        assertEquals(List.of("demo:hello: run_script handler demo:rules/rules/hello/other is not defined",
                "demo:hello: run_script handler Not An Id is not defined"), host.handlerErrors());
    }

    @Test
    void aFailingHandlerIsLoggedOnceInAHundredTicksAndTheOthersStillRun() {
        ScriptHost host = bench.load("msm.events.on('server.tick', function (e) { throw new RangeError('bad ' + e.tick); });"
                + " msm.events.on('server.tick', function (e) { if (e.tick === 1) { say('second runs'); } });");
        bench.tick(1, 100);
        assertEquals(List.of("script demo:rules/book: server.tick handler: RangeError: bad 1 (msm/demo/script/rules/book.js#2)"), host.handlerErrors());
        host.tick(101);
        assertEquals(2, host.handlerErrors().size());
        assertEquals(List.of("second runs"), bench.said());
        assertEquals(ScriptHost.ERROR_LOG_INTERVAL_TICKS, 100);
    }

    // ---- start: the index's scripts from the jar --------------------------------------------------------

    private static final String HELLO = "msm.actions.define('msm_sample_paper:rules/rules/hello/command_used', function (e) {"
            + " msm.log.error('hello ' + (e.player ? e.player.name : 'console')); });"
            + " msm.events.on('command', function (e) { if (e.id !== 'msm_sample_paper:msm_signal') { return; }"
            + " msm.log.error('signal ' + e.args['signal']); });";

    private static InputStream text(String text) {
        return new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void startLoadsTheScriptsTheSharedIndexListsAndListens() throws IOException {
        PaperIndex index = IndexReader.read(IndexReaderTest.fixture()).index().orElseThrow();
        assertEquals(List.of("msm/msm_sample_paper/script/rules/hello.js"), index.scripts());
        Map<String, String> jar = Map.of("msm/msm_sample_paper/script/rules/hello.js", HELLO);
        ScriptHost host = ScriptHost.start(bench.plugin, index, bench.log, path -> jar.containsKey(path) ? text(jar.get(path)) : null);
        assertEquals("msm_sample_paper", host.mod());
        assertEquals(List.of(), host.loadErrors());
        assertEquals(List.of("msm_sample_paper:rules/hello"), host.loaded());
        assertEquals(1, host.loadedCount());
        assertFalse(HandlerList.getRegisteredListeners(bench.plugin).isEmpty(), "a host with a script listens");

        // The event command of the fixture names this handler; the signal command sends its word.
        String handler = index.eventCommands().getFirst().actions().getFirst().get("handler").getAsString();
        PlayerMock ann = bench.server.addPlayer("Ann");
        assertTrue(host.runAction("msm_sample_paper:hello", handler,
                new ScriptHost.ActionContext(bench.world, ann.getLocation(), null, ann, new JsonObject())));
        JsonObject word = new JsonObject();
        word.addProperty("signal", "arena_start");
        assertTrue(host.fireCommand(index.signalCommands().getFirst().runs() instanceof PaperIndex.Runs.Signal s ? s.id() : "", null, null, word));
        assertEquals(List.of("msm_sample_paper:rules/hello: hello Ann", "msm_sample_paper:rules/hello: signal arena_start"), host.scriptLogs());
        host.stop();
        assertTrue(HandlerList.getRegisteredListeners(bench.plugin).isEmpty());
    }

    @Test
    void startSaysWhichListedScriptTheJarLacksAndLoadsTheRest() throws IOException {
        PaperIndex fixture = IndexReader.read(IndexReaderTest.fixture()).index().orElseThrow();
        PaperIndex index = new PaperIndex(2, fixture.mod(), fixture.pack(), fixture.minBuild(), fixture.namespaces(), fixture.commands(),
                fixture.games(), fixture.eventCommands(),
                List.of("msm/msm_sample_paper/script/rules/gone.js", "msm/msm_sample_paper/script/rules/hello.js"));
        ScriptHost host = ScriptHost.start(bench.plugin, index, bench.log, path -> path.endsWith("hello.js") ? text(HELLO) : null);
        assertEquals(List.of("msm/msm_sample_paper/script/rules/gone.js is named by the index but is not a script in this jar; its rules are not run"),
                host.loadErrors());
        assertEquals(List.of("msm_sample_paper:rules/hello"), host.loaded());
        host.stop();
    }

    @Test
    void aJarWithoutScriptsStartsAHostThatDoesNotListen() {
        PaperIndex index = new PaperIndex(1, "msm_arena", "msm_pack", 273, List.of("msm_arena"), List.of(), List.of());
        ScriptHost host = ScriptHost.start(bench.plugin, index, bench.log);
        assertEquals(0, host.scriptCount());
        assertTrue(HandlerList.getRegisteredListeners(bench.plugin).isEmpty());
        assertFalse(host.fireCommand("msm_arena:msm_signal", null, null, new JsonObject()));
        host.tick(1);
        host.stop();
    }

    @Test
    void aSourceIsAScriptPathOfTheJar() {
        ScriptHost.Source source = ScriptHost.Source.of("msm/demo/script/rules/arena/gates.js", "x").orElseThrow();
        assertEquals("demo", source.namespace());
        assertEquals("rules/arena/gates", source.path());
        assertEquals("demo:rules/arena/gates", source.id());
        assertTrue(ScriptHost.Source.of("msm/demo/paper/rules/arena.js", "x").isEmpty());
        assertTrue(ScriptHost.Source.of("msm/demo/script/rules/arena.ts", "x").isEmpty());
    }
}
