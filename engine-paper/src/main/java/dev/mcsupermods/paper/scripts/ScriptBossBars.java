package dev.mcsupermods.paper.scripts;

import java.util.Iterator;
import java.util.Map;
import org.bukkit.Bukkit;
import org.bukkit.NamespacedKey;
import org.bukkit.boss.BarColor;
import org.bukkit.boss.BarStyle;
import org.bukkit.boss.KeyedBossBar;
import org.bukkit.entity.Player;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.ScriptRuntime;
import org.mozilla.javascript.Scriptable;

/**
 * {@code msm.bossBars} and {@code BossBar}: the server's own boss bars by key (B1096 PR15), {@code <script
 * namespace>:<id>}, so {@code /bossbar} and a data pack function name the same bar. Unlike the Fabric runtime's, they are
 * kept with the world: a bar made before a restart is found again by {@code get} and is shown to a joining player by the
 * server. At most {@value #MAX_PER_NAMESPACE} bars a namespace, counted over every bar of that namespace on the server
 * (a further one is a {@code RangeError}).
 */
final class ScriptBossBars {
    /** Bars per script namespace, the Fabric runtime's limit. */
    static final int MAX_PER_NAMESPACE = 32;

    private static final Map<String, BarColor> COLORS = Map.of("pink", BarColor.PINK, "blue", BarColor.BLUE, "red", BarColor.RED,
            "green", BarColor.GREEN, "yellow", BarColor.YELLOW, "purple", BarColor.PURPLE, "white", BarColor.WHITE);
    private static final Map<String, BarStyle> STYLES = Map.of("progress", BarStyle.SOLID, "notched_6", BarStyle.SEGMENTED_6,
            "notched_10", BarStyle.SEGMENTED_10, "notched_12", BarStyle.SEGMENTED_12, "notched_20", BarStyle.SEGMENTED_20);

    private ScriptBossBars() {}

    /** One bar by its key; once removed (by {@code remove()}, {@code /bossbar remove} or a new bar of its name) it does nothing. */
    record Bar(NamespacedKey key) {
        KeyedBossBar bar() {
            return Bukkit.getBossBar(key);
        }
    }

    static final ScriptType TYPE = ScriptType.of("BossBar")
            .method("setTitle", 1, 1, Bar.class, (api, b, args) -> {
                String title = ScriptValues.string(args, 0, "title");
                KeyedBossBar bar = b.bar();
                if (bar != null) {
                    bar.setTitle(title);
                }
                return null;
            })
            .method("setProgress", 1, 1, Bar.class, (api, b, args) -> {
                double progress = Math.clamp(ScriptValues.number(args, 0, "progress"), 0.0, 1.0);
                KeyedBossBar bar = b.bar();
                if (bar != null) {
                    bar.setProgress(progress);
                }
                return null;
            })
            .method("setColor", 1, 1, Bar.class, (api, b, args) -> {
                BarColor color = color(ScriptValues.string(args, 0, "color"));
                KeyedBossBar bar = b.bar();
                if (bar != null) {
                    bar.setColor(color);
                }
                return null;
            })
            .method("addPlayer", 1, 1, Bar.class, (api, b, args) -> {
                Player player = ScriptValues.player(args.length > 0 ? args[0] : null, "player");
                KeyedBossBar bar = b.bar();
                if (bar != null && player.isOnline() && !bar.getPlayers().contains(player)) {
                    bar.addPlayer(player);
                }
                return null;
            })
            .method("remove", 0, 0, Bar.class, (api, b, args) -> {
                remove(b.key());
                return null;
            });

    /** {@code msm.bossBars}: over the script's module, so a bar belongs to the script's namespace. */
    static final ScriptType NAMESPACE = ScriptType.of("msm.bossBars")
            .method("create", 2, 2, ScriptHost.Module.class, (api, m, args) -> {
                NamespacedKey key = key(m, args);
                Scriptable options = ScriptValues.options(args, 1, "options");
                if (options == null) {
                    throw ScriptRuntime.typeError("options are missing");
                }
                Object titleValue = ScriptValues.member(options, "title");
                if (titleValue == null) {
                    throw ScriptRuntime.typeError("options.title is missing");
                }
                String title = Context.toString(titleValue);
                BarColor color = color(ScriptValues.stringMember(options, "color", "white"));
                BarStyle style = style(ScriptValues.stringMember(options, "style", "progress"));
                double progress = Math.clamp(ScriptValues.numberMember(options, "progress", 1), 0.0, 1.0);
                if (Bukkit.getBossBar(key) != null) {
                    // As on Fabric: a new bar of an old name takes its place.
                    remove(key);
                } else if (count(key.getNamespace()) >= MAX_PER_NAMESPACE) {
                    throw ScriptValues.rangeError("namespace " + key.getNamespace() + " already has " + MAX_PER_NAMESPACE
                            + " boss bars, the most it may have");
                }
                KeyedBossBar bar = Bukkit.createBossBar(key, title, color, style);
                bar.setProgress(progress);
                return api.bossBar(new Bar(key));
            })
            .method("get", 1, 1, ScriptHost.Module.class, (api, m, args) -> {
                NamespacedKey key = key(m, args);
                return Bukkit.getBossBar(key) == null ? null : api.bossBar(new Bar(key));
            });

    private static NamespacedKey key(ScriptHost.Module m, Object[] args) {
        String id = ScriptValues.string(args, 0, "id");
        if (id.isEmpty() || !id.matches("[a-z0-9_.\\-/]+")) {
            throw ScriptRuntime.typeError("boss bar id '" + id + "' is not a valid name (a-z, 0-9, _ - . /)");
        }
        return new NamespacedKey(m.namespace(), id);
    }

    private static void remove(NamespacedKey key) {
        KeyedBossBar bar = Bukkit.getBossBar(key);
        if (bar != null) {
            bar.removeAll();
            Bukkit.removeBossBar(key);
        }
    }

    /** How many boss bars the server has under {@code namespace}. */
    static int count(String namespace) {
        int n = 0;
        for (Iterator<KeyedBossBar> bars = Bukkit.getBossBars(); bars.hasNext();) {
            if (bars.next().getKey().getNamespace().equals(namespace)) {
                n++;
            }
        }
        return n;
    }

    static BarColor color(String name) {
        BarColor color = COLORS.get(name);
        if (color == null) {
            throw ScriptRuntime.typeError("unknown boss bar colour '" + name + "'");
        }
        return color;
    }

    static BarStyle style(String name) {
        BarStyle style = STYLES.get(name);
        if (style == null) {
            throw ScriptRuntime.typeError("unknown boss bar style '" + name + "'");
        }
        return style;
    }
}
