package dev.mcsupermods.paper.actions;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.scripts.ScriptHost;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import net.kyori.adventure.text.logger.slf4j.ComponentLogger;
import org.bukkit.World;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.damage.DamageSource;
import org.bukkit.entity.Entity;
import org.bukkit.plugin.Plugin;
import org.mockbukkit.mockbukkit.MockBukkit;
import org.mockbukkit.mockbukkit.ServerMock;
import org.mockbukkit.mockbukkit.world.WorldMock;

/**
 * What the tests of a command's event and of the command runner share: a MockBukkit server with one world
 * ({@code arena}, a flat world of grass at y 4), a plugin, a log, a stand-in for the game's {@code execute} command that
 * keeps each line the runtime hands the server and who handed it, and {@link #seen}, the world with its particles,
 * explosions and sounds written down instead of made, and {@link #seen(Entity, Class)}, an entity with its healing and
 * its damage written down (MockBukkit carries no explosion, no healing and no damage with a source).
 */
public final class ActionBench {
    /** {@code say(a, b)} writes {@code a b} through {@code msm.log.error}; {@link #said()} is what a script said. */
    public static final String PRELUDE = "var say = function () { msm.log.error(Array.prototype.slice.call(arguments).map(String).join(' ')); };\n";

    /** One call the runtime made on {@link #seen}: the method's name and its arguments. */
    public record Call(String method, List<Object> args) {}

    private static final Set<String> WRITTEN_DOWN = Set.of("spawnParticle", "createExplosion", "playSound");

    public final ServerMock server;
    public final WorldMock world;
    /** {@link #world} through a recorder: {@code spawnParticle}, {@code createExplosion} and {@code playSound} go to {@link #calls}. */
    public final World seen;
    public final Plugin plugin;
    public final MsmLog log;
    /** Every {@code execute ...} line dispatched to the server, in order. */
    public final List<String> dispatched = new ArrayList<>();
    /** Who dispatched each line of {@link #dispatched}. */
    public final List<CommandSender> senders = new ArrayList<>();
    public final List<Call> calls = new ArrayList<>();
    public ScriptHost host;

    public ActionBench() {
        server = MockBukkit.mock();
        world = server.addSimpleWorld("arena");
        plugin = MockBukkit.createMockPlugin();
        log = new MsmLog(ComponentLogger.logger("msm_paper_test"), "msm_demo");
        server.getCommandMap().register("minecraft", new Command("execute") {
            @Override
            public boolean execute(CommandSender sender, String label, String[] args) {
                dispatched.add("execute " + String.join(" ", args));
                senders.add(sender);
                return true;
            }
        });
        seen = (World) Proxy.newProxyInstance(World.class.getClassLoader(), new Class<?>[] {World.class}, (proxy, method, args) -> {
            if (WRITTEN_DOWN.contains(method.getName())) {
                calls.add(new Call(method.getName(), args == null ? List.of() : Arrays.asList(args)));
                return method.getReturnType() == boolean.class ? Boolean.TRUE : null;
            }
            if (method.getName().equals("equals")) {
                return args[0] == proxy || world.equals(args[0]);
            }
            try {
                return method.invoke(world, args);
            } catch (InvocationTargetException e) {
                throw e.getCause();
            }
        });
    }

    /**
     * {@code entity} through a recorder, as the interface {@code as}: {@code heal} and {@code damage} with a damage
     * source go to {@link #calls}, the entity first (MockBukkit carries neither); anything else reaches the entity.
     */
    public <T extends Entity> T seen(T entity, Class<T> as) {
        return as.cast(Proxy.newProxyInstance(as.getClassLoader(), new Class<?>[] {as}, (proxy, method, args) -> {
            boolean damage = method.getName().equals("damage") && args != null && args.length == 2 && args[1] instanceof DamageSource;
            if (method.getName().equals("heal") || damage) {
                List<Object> written = new ArrayList<>(List.of(entity));
                written.addAll(Arrays.asList(args));
                calls.add(new Call(method.getName(), written));
                return null;
            }
            if (method.getName().equals("equals")) {
                return args[0] == proxy || entity.equals(args[0]);
            }
            try {
                return method.invoke(entity, args);
            } catch (InvocationTargetException e) {
                throw e.getCause();
            }
        }));
    }

    /** The actions of {@code json}, an array as a command's event holds them; an unreadable one fails the test. */
    public static List<EventAction> actions(String json) {
        List<JsonObject> list = new ArrayList<>();
        JsonParser.parseString(json).getAsJsonArray().forEach(e -> list.add(e.getAsJsonObject()));
        ActionReader.Result read = ActionReader.read(list);
        if (read.error().isPresent()) {
            throw new AssertionError(read.error().get());
        }
        return read.actions();
    }

    /** A host over one rule book, {@code demo:rules/book}, with {@link #PRELUDE} before {@code body}; no listeners registered. */
    public ScriptHost load(String body) {
        host = ScriptHost.load(plugin, "msm_demo", List.of(new ScriptHost.Source("demo", "rules/book", "msm/demo/script/rules/book.js",
                PRELUDE + body)), log);
        return host;
    }

    /** What the scripts said, without the book's id in front. */
    public List<String> said() {
        return host.scriptLogs().stream().map(line -> line.substring(line.indexOf(": ") + 2)).toList();
    }

    /** The calls of {@code method} on {@link #seen}. */
    public List<Call> calls(String method) {
        return calls.stream().filter(c -> c.method().equals(method)).toList();
    }

    public void close() {
        MockBukkit.unmock();
    }
}
