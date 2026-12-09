package dev.mcsupermods.spike.b1096;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.serializer.gson.GsonComponentSerializer;
import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.bukkit.persistence.PersistentDataType;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.ContextFactory;
import org.mozilla.javascript.Function;
import org.mozilla.javascript.LambdaFunction;
import org.mozilla.javascript.NativeObject;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;
import org.mozilla.javascript.SerializableCallable;
import org.mozilla.javascript.Undefined;

/**
 * B1096 throwaway: a minimal Script API host on Rhino inside a Paper plugin (PR3), with the Fabric runtime's settings
 * (ADR 0031 D3: ES6, interpreted, an instruction observer every 10,000 instructions, stack depth 1000, a class shutter
 * that denies every Java class, a wall-clock budget per call, safe standard objects in a sealed scope). Only the members
 * the spike's scripts need: {@code msm.log}, {@code msm.events.on}, {@code msm.schedule}, {@code msm.players},
 * {@code msm.storage}, {@code world.runCommand}, and a player's {@code name}, {@code isOnline}, {@code sendMessage},
 * {@code showTitle}, {@code give}, {@code runCommand}, {@code data}.
 */
final class ScriptHost {
    static final long BUDGET_MS = 2000;
    private final SpikePlugin plugin;
    private final Factory factory = new Factory();
    private final Map<String, List<Function>> handlers = new LinkedHashMap<>();
    private ScriptableObject scope;
    boolean timing;

    ScriptHost(SpikePlugin plugin) {
        this.plugin = plugin;
    }

    static final class Factory extends ContextFactory {
        long callStart;

        @Override
        protected Context makeContext() {
            Context cx = super.makeContext();
            cx.setLanguageVersion(Context.VERSION_ES6);
            cx.setInterpretedMode(true);
            cx.setInstructionObserverThreshold(10_000);
            cx.setMaximumInterpreterStackDepth(1000);
            cx.setClassShutter(name -> false);
            if (Boolean.getBoolean("b1096.regexp")) {
                // B1096: Rhino's service lookup for its regular expressions finds nothing under Paper's plugin class
                // loader; set the proxy before the standard objects are made, so RegExp is defined.
                org.mozilla.javascript.ScriptRuntime.setRegExpProxy(cx, new org.mozilla.javascript.regexp.RegExpImpl());
            }
            return cx;
        }

        @Override
        protected void observeInstructionCount(Context cx, int instructionCount) {
            if (callStart != 0 && System.nanoTime() - callStart > BUDGET_MS * 1_000_000L) {
                throw new Error("ran for more than " + BUDGET_MS + " ms and was stopped");
            }
        }
    }

    int handlerCount() {
        return handlers.values().stream().mapToInt(List::size).sum();
    }

    private static Object fn(Scriptable scope, String name, int arity, SerializableCallable body) {
        return new LambdaFunction(scope, name, arity, body);
    }

    void load() {
        long t0 = System.nanoTime();
        try (Context cx = factory.enterContext()) {
            scope = cx.initSafeStandardObjects(null, true);
            NativeObject msm = new NativeObject();
            NativeObject log = new NativeObject();
            log.put("info", log, fn(scope, "info", 1, (c, s, t, a) -> {
                plugin.log("script: " + Context.toString(a[0]));
                return Undefined.instance;
            }));
            msm.put("log", msm, log);
            NativeObject events = new NativeObject();
            events.put("on", events, fn(scope, "on", 2, (c, s, t, a) -> {
                handlers.computeIfAbsent(Context.toString(a[0]), k -> new ArrayList<>()).add((Function) a[1]);
                return Undefined.instance;
            }));
            msm.put("events", msm, events);
            msm.put("schedule", msm, fn(scope, "schedule", 2, (c, s, t, a) -> {
                Function f = (Function) a[1];
                long ticks = (long) Context.toNumber(a[0]);
                Bukkit.getScheduler().runTaskLater(plugin, () -> call(f, new Object[0]), ticks);
                return Undefined.instance;
            }));
            msm.put("players", msm, fn(scope, "players", 0, (c, s, t, a) -> c.newArray(scope,
                    Bukkit.getOnlinePlayers().stream().map(this::player).toArray())));
            NativeObject world = new NativeObject();
            world.put("runCommand", world, fn(scope, "runCommand", 1, (c, s, t, a) ->
                    Bukkit.dispatchCommand(Bukkit.getConsoleSender(), Context.toString(a[0]))));
            world.put("blockAt", world, fn(scope, "blockAt", 3, (c, s, t, a) -> Bukkit.getWorlds().get(0).getBlockAt(
                    (int) Context.toNumber(a[0]), (int) Context.toNumber(a[1]), (int) Context.toNumber(a[2])).getType().getKey().toString()));
            msm.put("world", msm, world);
            NativeObject storage = new NativeObject();
            NamespacedKey key = new NamespacedKey(plugin, "storage_b1096");
            storage.put("get", storage, fn(scope, "get", 1, (c, s, t, a) -> {
                String v = Bukkit.getWorlds().get(0).getPersistentDataContainer().get(key, PersistentDataType.STRING);
                return v == null ? Undefined.instance : v;
            }));
            storage.put("set", storage, fn(scope, "set", 2, (c, s, t, a) -> {
                Bukkit.getWorlds().get(0).getPersistentDataContainer().set(key, PersistentDataType.STRING, Context.toString(a[1]));
                return Undefined.instance;
            }));
            msm.put("storage", msm, storage);
            scope.put("msm", scope, msm);
            scope.sealObject();
            for (String name : List.of("main.js")) {
                try (InputStream in = ScriptHost.class.getResourceAsStream("/spike/scripts/" + name)) {
                    String src = new String(in.readAllBytes(), StandardCharsets.UTF_8);
                    factory.callStart = System.nanoTime();
                    // Each script in its own scope over the sealed shared one, as the Fabric host does.
                    Scriptable own = cx.newObject(scope);
                    own.setPrototype(scope);
                    own.setParentScope(null);
                    cx.evaluateString(own, src, name, 1, null);
                } finally {
                    factory.callStart = 0;
                }
            }
        } catch (Throwable e) {
            plugin.log("script load failed: " + e);
        }
        plugin.log("scripts loaded in " + (System.nanoTime() - t0) / 1000 + " us, handlers=" + handlerCount() + " events="
                + handlers.keySet());
    }

    Scriptable player(Player p) {
        NativeObject o = new NativeObject();
        o.put("name", o, p.getName());
        o.put("isOnline", o, fn(scope, "isOnline", 0, (c, s, t, a) -> p.isOnline() && p.isValid()));
        o.put("sendMessage", o, fn(scope, "sendMessage", 1, (c, s, t, a) -> {
            p.sendMessage(text(a[0]));
            return Undefined.instance;
        }));
        o.put("showTitle", o, fn(scope, "showTitle", 1, (c, s, t, a) -> {
            p.showTitle(net.kyori.adventure.title.Title.title(text(a[0]), Component.empty()));
            return Undefined.instance;
        }));
        o.put("give", o, fn(scope, "give", 2, (c, s, t, a) -> {
            Material m = Material.matchMaterial(Context.toString(a[0]));
            p.getInventory().addItem(new ItemStack(m, (int) Context.toNumber(a[1])));
            return Undefined.instance;
        }));
        o.put("runCommand", o, fn(scope, "runCommand", 1, (c, s, t, a) -> Bukkit.dispatchCommand(Bukkit.getConsoleSender(),
                "execute as " + p.getUniqueId() + " at @s run " + Context.toString(a[0]))));
        o.put("x", o, p.getLocation().getX());
        return o;
    }

    /** A text value as the Fabric host takes it: a plain string, or a JSON text component written as JSON. */
    static Component text(Object value) {
        String s = Context.toString(value);
        String trimmed = s.trim();
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
            try {
                return GsonComponentSerializer.gson().deserialize(trimmed);
            } catch (RuntimeException e) {
                return Component.text(s);
            }
        }
        return Component.text(s);
    }

    private Object call(Function f, Object[] args) {
        try (Context cx = factory.enterContext()) {
            factory.callStart = System.nanoTime();
            return f.call(cx, scope, scope, args);
        } catch (Throwable e) {
            plugin.log("script error: " + e);
            return null;
        } finally {
            factory.callStart = 0;
        }
    }

    void fire(String event, String fields) {
        List<Function> list = handlers.get(event.replaceAll("\\(.*", ""));
        if (list == null) {
            return;
        }
        NativeObject e;
        try (Context cx = factory.enterContext()) {
            e = new NativeObject();
            e.put("fields", e, fields);
            String name = fields.replaceAll(".*player=([^ ]+).*", "$1");
            Player p = fields.contains("player=") ? Bukkit.getPlayerExact(name) : null;
            if (p != null) {
                e.put("player", e, player(p));
            }
        }
        for (Function f : list) {
            call(f, new Object[] {e});
        }
    }

    void fireCommand(String word, Entity source) {
        List<Function> list = handlers.get("command");
        if (list == null) {
            return;
        }
        NativeObject e = new NativeObject();
        e.put("word", e, word);
        if (source instanceof Player p) {
            try (Context cx = factory.enterContext()) {
                e.put("source", e, player(p));
            }
        }
        for (Function f : list) {
            call(f, new Object[] {e});
        }
    }

    void tick() {
        List<Function> server = handlers.get("server.tick");
        List<Function> each = handlers.get("player.tick");
        if (each != null && timing) {
            for (Player p : Bukkit.getOnlinePlayers()) {
                Scriptable o;
                try (Context cx = factory.enterContext()) {
                    NativeObject e = new NativeObject();
                    e.put("player", e, player(p));
                    o = e;
                }
                for (Function f : each) {
                    call(f, new Object[] {o});
                    plugin.tickHandlers++;
                }
            }
        }
        if (server != null && timing) {
            for (Function f : server) {
                call(f, new Object[0]);
                plugin.tickHandlers++;
            }
        }
    }

    String eval(String src) {
        boolean tccl = src.startsWith("TCCL ");
        if (tccl) {
            src = src.substring(5);
        }
        ClassLoader before = Thread.currentThread().getContextClassLoader();
        if (tccl) {
            // B1096: Rhino finds its regular expressions through a service file; try the plugin's loader as the
            // thread's context loader (Paper's server thread has the server's loader there).
            Thread.currentThread().setContextClassLoader(ScriptHost.class.getClassLoader());
        }
        boolean proxy = src.startsWith("PROXY ");
        if (proxy) {
            src = src.substring(6);
        }
        try (Context cx = factory.enterContext()) {
            if (proxy) {
                // B1096: give the context Rhino's own regular expressions directly, with no service lookup.
                org.mozilla.javascript.ScriptRuntime.setRegExpProxy(cx, new org.mozilla.javascript.regexp.RegExpImpl());
            }
            factory.callStart = System.nanoTime();
            Scriptable own = cx.newObject(scope);
            own.setPrototype(scope);
            own.setParentScope(null);
            Object r = cx.evaluateString(own, src, "eval", 1, null);
            return "result=" + Context.toString(r) + " ms=" + (System.nanoTime() - factory.callStart) / 1_000_000;
        } catch (Throwable e) {
            return "threw " + e.getClass().getSimpleName() + ": " + e.getMessage() + " ms="
                    + (System.nanoTime() - factory.callStart) / 1_000_000;
        } finally {
            factory.callStart = 0;
            Thread.currentThread().setContextClassLoader(before);
        }
    }
}
