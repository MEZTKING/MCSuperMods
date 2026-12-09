package dev.mcsupermods.paper.scripts;

import com.google.gson.JsonObject;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.content.PaperIndex;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.NamespacedKey;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.event.HandlerList;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.plugin.Plugin;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.Function;
import org.mozilla.javascript.LambdaFunction;
import org.mozilla.javascript.RhinoException;
import org.mozilla.javascript.ScriptRuntime;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;

/**
 * The Paper runtime's script host (ADR 0144 D3 and A6): it loads the rule scripts the index lists, each as a CommonJS
 * module in its own scope over one sealed scope of safe standard objects, and runs their handlers when
 * {@link ScriptListeners} or the runtime's own commands fire an event. The sandbox, the 2000 ms budget of a top-level
 * call and {@code require} ({@code msm:runtime} and relative ids only) are the Fabric runtime's.
 *
 * <p>Paper's own rules: a script that names a member or an event outside the Rules profile is not run, with one error
 * line naming the member and the book ({@link OutsideProfile}): while it loads the whole script is left out, and when a
 * handler reaches such a name later that book's handlers, actions and waits are dropped from then on. Scripts are in
 * the jar and never change while the server runs, so {@code /minecraft:reload} loads nothing again. The time the tick
 * work takes is counted and written once when the host stops (ADR 0144 D13).
 *
 * <p>Server thread only. The plugin class owns the host: {@link #start} when the plugin is enabled, {@link #stop} when it
 * is disabled, {@link #fireCommand} and {@link #runAction} from the runtime's own commands.
 */
public final class ScriptHost {
    /** {@code player.tick} handlers run every 20 ticks by default and at most every 5, as on the Fabric runtime. */
    public static final int PLAYER_TICK_DEFAULT_INTERVAL = 20;
    public static final int PLAYER_TICK_MIN_INTERVAL = 5;
    /** A failing handler is logged at most once in this many ticks. */
    static final long ERROR_LOG_INTERVAL_TICKS = 100;

    /** {@code msm/<namespace>/script/<path>.js}: where a script is in the jar. */
    private static final Pattern SCRIPT_PATH = Pattern.compile("msm/([a-z0-9_.-]+)/script/([a-z0-9_./-]+)\\.js");

    /** One script file: its namespace, its path under {@code script/} without {@code .js}, its file in the jar, its text. */
    public record Source(String namespace, String path, String file, String text) {
        /** {@code <namespace>:<path>}, for example {@code demo:rules/arena}: the book as the log names it. */
        public String id() {
            return namespace + ":" + path;
        }

        /** The source of a jar path such as {@code msm/demo/script/rules/arena.js}, or empty when it is no script path. */
        public static Optional<Source> of(String file, String text) {
            Matcher m = SCRIPT_PATH.matcher(file);
            return m.matches() ? Optional.of(new Source(m.group(1), m.group(2), file, text)) : Optional.empty();
        }
    }

    /** One script file as a CommonJS module. */
    public static final class Module {
        final Source source;
        State state = State.NEW;
        Scriptable scope;
        Scriptable moduleObject;
        /** Set once the book named something outside the profile: nothing of it runs any more. */
        boolean stopped;
        final List<Handler> pendingHandlers = new ArrayList<>();
        final Map<String, Handler> pendingActions = new LinkedHashMap<>();

        Module(Source source) {
            this.source = source;
        }

        String id() {
            return source.id();
        }

        String namespace() {
            return source.namespace();
        }
    }

    enum State { NEW, LOADING, LOADED, FAILED }

    /** A script function the host calls: an event handler or a {@code run_script} action handler. */
    static final class Handler {
        final Module module;
        final String label;
        final Function fn;
        /** {@code player.tick} only: run every this many ticks per player; 0 for other handlers. */
        final int interval;
        long lastLoggedTick = Long.MIN_VALUE;

        Handler(Module module, String label, Function fn, int interval) {
            this.module = module;
            this.label = label;
            this.fn = fn;
            this.interval = interval;
        }
    }

    private record Scheduled(Module module, long due, long seq, Function fn) {}

    /**
     * Where and for whom a {@code run_script} action of a project command's event runs: the world and place of the
     * command's source, the block there when the source is a block, the player when a player ran it, and the command's
     * arguments (the handler's {@code ActionEvent.args}).
     */
    public record ActionContext(World world, Location at, Block block, Player player, JsonObject args) {}

    private final Plugin plugin;
    private final String mod;
    private final MsmLog log;
    private final MsmContextFactory factory;
    private ScriptApi api;
    private final Map<String, Module> modules = new LinkedHashMap<>();
    private final Map<String, List<Handler>> handlers = new HashMap<>();
    /** The events that have a handler now; a fresh set at each change, since the chat thread reads it too. */
    private volatile Set<String> handled = Set.of();
    private final Map<String, Handler> actions = new HashMap<>();
    private final List<Scheduled> scheduled = new ArrayList<>();
    private final List<String> loadErrors = new ArrayList<>();
    private final List<String> handlerErrors = new ArrayList<>();
    private final List<String> scriptLogs = new ArrayList<>();
    private final Set<String> undefinedLogged = new HashSet<>();
    private final Map<UUID, Long> cancelledMainHand = new HashMap<>();
    private ScriptListeners listeners;
    private long scheduleSeq;
    /** Tick ends handled so far; the tick that runs now is this plus one. */
    private long ticks;
    private int depth;
    /** The module whose code runs now (a handler, a scheduled function or a module's top level), or null. */
    private Module running;
    /** Read by the chat thread too. */
    private volatile boolean stopping;
    // The cost timer (ADR 0144 D13): the tick work only, in nanoseconds.
    private long costNanos;
    private long costMaxNanos;
    private long costTicks;

    private ScriptHost(Plugin plugin, String mod, MsmLog log, long budgetMs) {
        this.plugin = plugin;
        this.mod = mod;
        this.log = log;
        this.factory = new MsmContextFactory(budgetMs);
    }

    // ---- lifecycle -------------------------------------------------------------------------------------

    /**
     * Reads the scripts the index lists from {@code plugin}'s jar, loads them and, when at least one loaded, registers
     * the host's listeners. A path the jar lacks is an error line; the other scripts still load.
     */
    public static ScriptHost start(Plugin plugin, PaperIndex index, MsmLog log) {
        return start(plugin, index, log, plugin::getResource);
    }

    /** {@link #start(Plugin, PaperIndex, MsmLog)} over any way to open a file of the jar (null: no such file). */
    static ScriptHost start(Plugin plugin, PaperIndex index, MsmLog log, java.util.function.Function<String, InputStream> jar) {
        List<Source> sources = new ArrayList<>();
        List<String> missing = new ArrayList<>();
        for (String path : index.scripts()) {
            String text = null;
            try (InputStream in = jar.apply(path)) {
                if (in != null) {
                    text = new String(in.readAllBytes(), StandardCharsets.UTF_8);
                }
            } catch (IOException e) {
                missing.add(path + " could not be read (" + MsmLog.words(e) + "); its rules are not run");
                continue;
            }
            Optional<Source> source = text == null ? Optional.empty() : Source.of(path, text);
            if (source.isEmpty()) {
                missing.add(path + " is named by the index but is not a script in this jar; its rules are not run");
                continue;
            }
            sources.add(source.get());
        }
        ScriptHost host = new ScriptHost(plugin, index.mod(), log, MsmContextFactory.DEFAULT_BUDGET_MS);
        missing.forEach(line -> host.error(host.loadErrors, line));
        host.load(sources);
        if (host.loadedCount() > 0) {
            host.listen();
        }
        return host;
    }

    /** A host over {@code sources} with no listeners registered ({@link #listen} registers them); the unit tests' way in. */
    public static ScriptHost load(Plugin plugin, String mod, List<Source> sources, MsmLog log) {
        return load(plugin, mod, sources, log, MsmContextFactory.DEFAULT_BUDGET_MS);
    }

    static ScriptHost load(Plugin plugin, String mod, List<Source> sources, MsmLog log, long budgetMs) {
        ScriptHost host = new ScriptHost(plugin, mod, log, budgetMs);
        host.load(sources);
        return host;
    }

    /** Registers the host's listeners with the server; once. */
    public void listen() {
        if (listeners == null) {
            listeners = new ScriptListeners(this, plugin);
            Bukkit.getPluginManager().registerEvents(listeners, plugin);
        }
    }

    /** The registered listeners, or null before {@link #listen} and after {@link #stop}. */
    ScriptListeners listeners() {
        return listeners;
    }

    /**
     * The plugin is disabled: the listeners are taken off, waits are dropped, a chat message waiting for its rule passes,
     * and the tick cost is written once. Boss bars stay: the server keeps them with the world.
     */
    public void stop() {
        if (stopping) {
            return;
        }
        stopping = true;
        if (listeners != null) {
            HandlerList.unregisterAll(listeners);
            listeners = null;
        }
        scheduled.clear();
        if (scriptCount() > 0) {
            log.infoRaw(log.line(costLine()));
        }
    }

    /** Whether {@link #stop} ran. */
    public boolean stopping() {
        return stopping;
    }

    private void load(List<Source> sources) {
        for (Source s : sources) {
            if (modules.putIfAbsent(s.id(), new Module(s)) != null) {
                error(loadErrors, "script " + s.id() + ": " + s.file() + " has the id of another script; ignored");
            }
        }
        try (Context cx = factory.enterContext()) {
            ScriptableObject global = cx.initSafeStandardObjects(null, true);
            global.sealObject();
            api = new ScriptApi(this, global);
            for (Module m : List.copyOf(modules.values())) {
                if (m.state == State.NEW) {
                    loadModule(cx, m);
                }
            }
        }
    }

    /** Evaluates a module once; true when it loaded. Its handlers are committed only when it loads without an error. */
    private boolean loadModule(Context cx, Module m) {
        m.state = State.LOADING;
        m.scope = moduleScope(cx, m);
        boolean top = enter();
        Module previous = running;
        running = m;
        try {
            cx.evaluateString(m.scope, m.source.text(), m.source.file(), 1, null);
            cx.processMicrotasks();
            m.state = State.LOADED;
            // An event handler's label is its event name.
            m.pendingHandlers.forEach(h -> handlers.computeIfAbsent(h.label, k -> new ArrayList<>()).add(h));
            handlersChanged();
            actions.putAll(m.pendingActions);
            return true;
        } catch (OutsideProfile e) {
            m.state = State.FAILED;
            m.stopped = true;
            scheduled.removeIf(s -> s.module() == m);
            error(loadErrors, outsideLine(m, e));
            return false;
        } catch (ScriptTimeout | RuntimeException e) {
            m.state = State.FAILED;
            m.stopped = true;
            scheduled.removeIf(s -> s.module() == m);
            error(loadErrors, "script " + m.id() + ": " + describe(e, m.source) + "; its rules are not run", e);
            return false;
        } finally {
            m.pendingHandlers.clear();
            m.pendingActions.clear();
            running = previous;
            exit(top);
        }
    }

    /** The top-level scope of a module: {@code msm}, {@code require}, {@code module}, {@code exports}. */
    private Scriptable moduleScope(Context cx, Module m) {
        ScriptableObject global = api.scope();
        ScriptableObject scope = (ScriptableObject) cx.newObject(global);
        scope.setPrototype(global);
        scope.setParentScope(null);
        Scriptable msm = api.msm(m);
        Scriptable runtime = cx.newObject(scope);
        ScriptableObject.putProperty(runtime, "msm", msm);
        Scriptable module = cx.newObject(scope);
        Scriptable exports = cx.newObject(scope);
        ScriptableObject.putProperty(module, "exports", exports);
        ScriptableObject.putProperty(module, "id", m.id());
        m.moduleObject = module;
        ScriptableObject.putProperty(scope, "msm", msm);
        ScriptableObject.putProperty(scope, "module", module);
        ScriptableObject.putProperty(scope, "exports", exports);
        ScriptableObject.putProperty(scope, "require", new LambdaFunction(scope, "require", 1,
                (c, s, t, args) -> require(c, m, args.length > 0 ? Context.toString(args[0]) : "", runtime)));
        return scope;
    }

    private Object require(Context cx, Module from, String id, Scriptable runtime) {
        if ("msm:runtime".equals(id)) {
            return runtime;
        }
        if (!id.startsWith("./") && !id.startsWith("../")) {
            throw ScriptRuntime.typeError("cannot find module '" + id + "': only 'msm:runtime' and relative ids are allowed");
        }
        String path = resolve(from.source.path(), id);
        Module m = path == null ? null : modules.get(from.namespace() + ":" + path);
        if (m == null) {
            throw ScriptRuntime.typeError("cannot find module '" + id + "' from " + from.id());
        }
        switch (m.state) {
            case NEW -> {
                if (!loadModule(cx, m)) {
                    throw ScriptRuntime.constructError("Error", "module '" + id + "' (" + m.id() + ") failed to load");
                }
            }
            case FAILED -> throw ScriptRuntime.constructError("Error", "module '" + id + "' (" + m.id() + ") failed to load");
            case LOADING, LOADED -> {
                // LOADING: a require cycle; the partly filled exports are returned, as in Node.js.
            }
        }
        return ScriptableObject.getProperty(m.moduleObject, "exports");
    }

    /** {@code ./util} or {@code ../lib/x} (with or without {@code .js}) relative to the path {@code from}; null outside the script folder. */
    static String resolve(String from, String relative) {
        List<String> parts = new ArrayList<>(List.of(from.split("/")));
        parts.removeLast();
        String rel = relative.endsWith(".js") ? relative.substring(0, relative.length() - 3) : relative;
        for (String part : rel.split("/")) {
            switch (part) {
                case "", "." -> {}
                case ".." -> {
                    if (parts.isEmpty()) {
                        return null;
                    }
                    parts.removeLast();
                }
                default -> parts.add(part);
            }
        }
        return parts.isEmpty() ? null : String.join("/", parts);
    }

    // ---- API callbacks (ScriptApi) -------------------------------------------------------------------------

    /** The plugin's mod id, as the index names it. */
    public String mod() {
        return mod;
    }

    MsmLog log() {
        return log;
    }

    /** The key a namespace's saved data is under in a persistent data container: {@code <plugin>:script_data.<namespace>}. */
    NamespacedKey storeKey(String namespace) {
        return new NamespacedKey(plugin, "script_data." + namespace.toLowerCase(Locale.ROOT));
    }

    /** The namespace of the script whose code runs now: {@code Entity.data} belongs to it. */
    String runningNamespace() {
        if (running == null) {
            throw ScriptRuntime.constructError("Error", "entity data can be used only while a script runs");
        }
        return running.namespace();
    }

    Object logError(Module m, Object[] args) {
        StringBuilder text = new StringBuilder();
        for (int i = 0; i < args.length; i++) {
            if (i > 0) {
                text.append(' ');
            }
            text.append(Context.toString(args[i]));
        }
        String line = m.id() + ": " + text;
        scriptLogs.add(line);
        log.errorRaw(log.line(line));
        return null;
    }

    Object on(Module m, String name, Function fn, Scriptable options) {
        if (!ScriptEvents.EVENTS.containsKey(name)) {
            throw new OutsideProfile("event '" + name + "'");
        }
        int interval = 0;
        if (ScriptEvents.PLAYER_TICK.equals(name)) {
            double asked = ScriptValues.numberMember(options, "interval", PLAYER_TICK_DEFAULT_INTERVAL);
            interval = (int) Math.max(PLAYER_TICK_MIN_INTERVAL, Math.min(Integer.MAX_VALUE, Math.floor(asked)));
        }
        Handler h = new Handler(m, name, fn, interval);
        if (m.state == State.LOADING) {
            m.pendingHandlers.add(h);
        } else {
            handlers.computeIfAbsent(name, k -> new ArrayList<>()).add(h);
            handlersChanged();
        }
        return null;
    }

    Object define(Module m, String idText, Function fn) {
        String id = ScriptValues.id(idText, "handler id").toString();
        Handler h = new Handler(m, "action " + id, fn, 0);
        if (m.state == State.LOADING) {
            m.pendingActions.put(id, h);
        } else {
            actions.put(id, h);
        }
        return null;
    }

    Object schedule(Module m, double delayTicks, Function fn) {
        long delay = Math.max(1, (long) Math.floor(delayTicks));
        scheduled.add(new Scheduled(m, ticks + 1 + delay, scheduleSeq++, fn));
        return null;
    }

    // ---- events ----------------------------------------------------------------------------------------

    /** Runs the handlers of a game event; true when one of them called {@code cancel()}. */
    public boolean fire(String event, ScriptEvents.Data data) {
        List<Handler> list = handlers.get(event);
        if (list == null || list.isEmpty()) {
            return false;
        }
        ScriptType type = ScriptEvents.EVENTS.get(event).type();
        try (Context cx = factory.enterContext()) {
            Scriptable ev = api.event(type, data);
            for (Handler h : List.copyOf(list)) {
                call(cx, h, ev);
            }
        }
        return data.cancelled;
    }

    /** Whether {@code event} has handlers (the listeners skip building event data otherwise); any thread may ask. */
    public boolean handles(String event) {
        return handled.contains(event);
    }

    private void handlersChanged() {
        Set<String> now = new HashSet<>();
        handlers.forEach((event, list) -> {
            if (!list.isEmpty()) {
                now.add(event);
            }
        });
        handled = Set.copyOf(now);
    }

    /**
     * The Script API event {@code command}: one of the runtime's own commands ran. {@code id} is the command's id (the
     * signal command's is {@code <namespace>:msm_signal}, its argument {@code signal} the word), {@code source} the
     * entity that ran it (null for the console and command blocks), {@code world} where it ran (null: the source's
     * world, or the first world) and {@code args} the arguments by name. Returns whether a script handles the event.
     * A command a handler runs is carried out by the server once the running command returns (B1096 PR4).
     */
    public boolean fireCommand(String id, World world, Entity source, JsonObject args) {
        if (!handles(ScriptEvents.COMMAND)) {
            return false;
        }
        ScriptEvents.Data data = new ScriptEvents.Data(world != null ? world : source != null ? source.getWorld() : Bukkit.getWorlds().get(0));
        data.id = id;
        data.source = source;
        data.args = args == null ? new JsonObject() : args.deepCopy();
        fire(ScriptEvents.COMMAND, data);
        return true;
    }

    /**
     * A {@code run_script} action of a project command's event (ADR 0144 D5): calls the handler
     * {@code msm.actions.define} defined for {@code handler}. An undefined handler is logged once per handler id and
     * answers false.
     */
    public boolean runAction(String owner, String handler, ActionContext context) {
        NamespacedKey key = NamespacedKey.fromString(handler);
        Handler h = key == null ? null : actions.get(key.toString());
        if (h == null) {
            if (undefinedLogged.add(handler)) {
                error(handlerErrors, owner + ": run_script handler " + handler + " is not defined");
            }
            return false;
        }
        ScriptEvents.Data data = new ScriptEvents.Data(context.world());
        data.pos = context.block() != null ? ScriptPos.of(context.block()) : ScriptPos.of(context.at());
        data.block = context.block() == null ? null : BlockRef.of(context.block());
        data.player = context.player();
        data.args = context.args() == null ? null : context.args().deepCopy();
        try (Context cx = factory.enterContext()) {
            call(cx, h, api.event(ScriptEvents.ACTION_TYPE, data));
        }
        return true;
    }

    /**
     * The end of a server tick: due {@code msm.schedule} callbacks, then the {@code server.tick} handlers, then the
     * {@code player.tick} handlers, each for an online player when {@code (tick + player entity id) % interval} is 0, so
     * players are spread over the interval, as on the Fabric runtime. {@code tickNumber} is the server's own count, the
     * {@code tick} of {@code server.tick}.
     */
    public void tick(int tickNumber) {
        long now = ticks + 1;
        cancelledMainHand.values().removeIf(t -> t < now);
        if (listeners != null) {
            listeners.endOfTick();
        }
        boolean ticking = handles(ScriptEvents.SERVER_TICK);
        boolean playerTicking = handles(ScriptEvents.PLAYER_TICK);
        if (scheduled.isEmpty() && !ticking && !playerTicking) {
            ticks = now;
            return;
        }
        long started = System.nanoTime();
        try (Context cx = factory.enterContext()) {
            List<Scheduled> due = new ArrayList<>();
            scheduled.removeIf(s -> {
                if (s.due() <= now) {
                    due.add(s);
                    return true;
                }
                return false;
            });
            for (Scheduled s : due) {
                callScheduled(cx, s);
            }
            if (ticking) {
                ScriptEvents.Data data = new ScriptEvents.Data(Bukkit.getWorlds().get(0));
                data.tick = tickNumber;
                Scriptable ev = api.event(ScriptEvents.SERVER_TICK_TYPE, data);
                for (Handler h : List.copyOf(handlers.get(ScriptEvents.SERVER_TICK))) {
                    call(cx, h, ev);
                }
            }
            if (playerTicking) {
                List<Handler> tickers = List.copyOf(handlers.get(ScriptEvents.PLAYER_TICK));
                for (Player player : List.copyOf(Bukkit.getOnlinePlayers())) {
                    Scriptable ev = null;
                    for (Handler h : tickers) {
                        if (Math.floorMod(now + player.getEntityId(), (long) h.interval) != 0) {
                            continue;
                        }
                        if (ev == null) {
                            ScriptEvents.Data data = new ScriptEvents.Data(player.getWorld());
                            data.player = player;
                            ev = api.event(ScriptEvents.PLAYER_TICK_TYPE, data);
                        }
                        call(cx, h, ev);
                    }
                }
            }
            cx.processMicrotasks();
        } finally {
            ticks = now;
            long took = System.nanoTime() - started;
            costNanos += took;
            costMaxNanos = Math.max(costMaxNanos, took);
            costTicks++;
        }
    }

    // ---- interactions (one click, one event) -------------------------------------------------------------

    /** Remembers that a script cancelled a player's main-hand interaction in this tick. */
    void mainHandCancelled(Player player) {
        cancelledMainHand.put(player.getUniqueId(), ticks + 1);
    }

    /**
     * Whether an interaction must be refused without running scripts: after a cancelled main-hand interaction the client
     * still sends its off-hand attempt and the main-hand item use of the same click; they are refused in that tick, so
     * one click fires one event, as on the Fabric runtime.
     */
    boolean suppressed(Player player, EquipmentSlot hand, boolean itemUse) {
        Long tick = cancelledMainHand.get(player.getUniqueId());
        return tick != null && tick == ticks + 1 && (hand == EquipmentSlot.OFF_HAND || itemUse);
    }

    // ---- calls and errors ------------------------------------------------------------------------------

    private void call(Context cx, Handler h, Scriptable ev) {
        if (h.module.stopped) {
            return;
        }
        boolean top = enter();
        Module previous = running;
        running = h.module;
        try {
            h.fn.call(cx, h.module.scope, h.module.scope, new Object[] {ev});
            cx.processMicrotasks();
        } catch (OutsideProfile e) {
            stopBook(h.module, e);
        } catch (ScriptTimeout | RuntimeException e) {
            long now = ticks + 1;
            if (h.lastLoggedTick == Long.MIN_VALUE || now - h.lastLoggedTick >= ERROR_LOG_INTERVAL_TICKS) {
                h.lastLoggedTick = now;
                error(handlerErrors, "script " + h.module.id() + ": " + h.label + " handler: " + describe(e, h.module.source), e);
            }
        } finally {
            running = previous;
            exit(top);
        }
    }

    private void callScheduled(Context cx, Scheduled s) {
        if (s.module().stopped) {
            return;
        }
        boolean top = enter();
        Module previous = running;
        running = s.module();
        try {
            s.fn().call(cx, s.module().scope, s.module().scope, new Object[0]);
            cx.processMicrotasks();
        } catch (OutsideProfile e) {
            stopBook(s.module(), e);
        } catch (ScriptTimeout | RuntimeException e) {
            error(handlerErrors, "script " + s.module().id() + ": scheduled function: " + describe(e, s.module().source), e);
        } finally {
            running = previous;
            exit(top);
        }
    }

    /** A running book named something outside the profile: one error line, and nothing of the book runs from here on. */
    private void stopBook(Module m, OutsideProfile e) {
        if (m.stopped) {
            return;
        }
        m.stopped = true;
        handlers.values().forEach(list -> list.removeIf(h -> h.module == m));
        handlersChanged();
        actions.values().removeIf(h -> h.module == m);
        scheduled.removeIf(s -> s.module() == m);
        error(handlerErrors, outsideLine(m, e));
    }

    private static String outsideLine(Module m, OutsideProfile e) {
        return "rule book " + m.id() + " uses " + e.member() + ", which a Paper server's script host does not have ("
                + m.source.file() + "); the book is not run";
    }

    /** Starts the wall-clock budget for a top-level call; nested calls (script to host to script) share it. */
    private boolean enter() {
        boolean top = depth++ == 0;
        if (top) {
            factory.startCall();
        }
        return top;
    }

    private void exit(boolean top) {
        depth--;
        if (top) {
            factory.endCall();
        }
    }

    private void error(List<String> list, String line) {
        list.add(line);
        log.errorRaw(log.line(line));
    }

    /** Script errors are logged as words; an unexpected Java exception also names its class. */
    private void error(List<String> list, String line, Throwable e) {
        error(list, e instanceof RhinoException || e instanceof ScriptTimeout ? line : line + " [" + e.getClass().getName() + "]");
    }

    static String describe(Throwable e, Source script) {
        if (e instanceof RhinoException re) {
            String file = re.sourceName() != null ? re.sourceName() : script.file();
            return re.details() + " (" + file + "#" + re.lineNumber() + ")";
        }
        if (e instanceof ScriptTimeout) {
            return e.getMessage() + " (" + script.file() + ")";
        }
        return e.getClass().getSimpleName() + ": " + e.getMessage() + " (" + script.file() + ")";
    }

    // ---- report and diagnostics ------------------------------------------------------------------------

    /** Every script the index named and the jar holds. */
    public int scriptCount() {
        return modules.size();
    }

    /** The scripts that loaded and still run. */
    public int loadedCount() {
        return (int) modules.values().stream().filter(m -> m.state == State.LOADED && !m.stopped).count();
    }

    /** The ids of the scripts that loaded and still run, in load order. */
    public List<String> loaded() {
        return modules.values().stream().filter(m -> m.state == State.LOADED && !m.stopped).map(Module::id).toList();
    }

    /** The error lines of loading (without the log's prefix): missing files, scripts that failed, names outside the profile. */
    public List<String> loadErrors() {
        return List.copyOf(loadErrors);
    }

    /** Logged handler, scheduled-function and {@code run_script} errors (rate-limited lines only). */
    public List<String> handlerErrors() {
        return List.copyOf(handlerErrors);
    }

    /** Every {@code msm.log.error} line as {@code <script id>: <text>}. */
    public List<String> scriptLogs() {
        return List.copyOf(scriptLogs);
    }

    /** Registered handlers per event name. */
    public int handlerCount(String event) {
        List<Handler> list = handlers.get(event);
        return list == null ? 0 : list.size();
    }

    /** The {@code run_script} handler ids scripts defined. */
    public Set<String> actionHandlers() {
        return Set.copyOf(actions.keySet());
    }

    public int pendingSchedules() {
        return scheduled.size();
    }

    public long budgetMs() {
        return factory.budgetMs();
    }

    /**
     * The cost line (ADR 0144 D13): {@code rule scripts took <mean> ms a tick on average and <max> ms at most, over
     * <n> ticks with work}; the tick work only (waits, {@code server.tick}, {@code player.tick}).
     */
    public String costLine() {
        double mean = costTicks == 0 ? 0 : costNanos / (double) costTicks / 1_000_000.0;
        return String.format(Locale.ROOT, "rule scripts took %.3f ms a tick on average and %.3f ms at most, over %d ticks with work",
                mean, costMaxNanos / 1_000_000.0, costTicks);
    }
}
