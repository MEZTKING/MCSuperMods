package dev.mcsupermods.paper.scripts;

import java.math.BigDecimal;
import org.bukkit.NamespacedKey;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.Function;
import org.mozilla.javascript.ScriptRuntime;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;
import org.mozilla.javascript.Undefined;

/** Argument conversion for host methods, as on the Fabric runtime; every failure is a script {@code TypeError}. */
final class ScriptValues {
    private ScriptValues() {}

    /**
     * What a host getter or method returns for a script {@code null}; Java {@code null} means {@code undefined}
     * ({@link HostObject}).
     */
    static final Object NULL = new Object() {
        @Override
        public String toString() {
            return "null";
        }
    };

    static boolean present(Object[] args, int i) {
        return i < args.length && args[i] != null && !Undefined.isUndefined(args[i]);
    }

    static String string(Object[] args, int i, String what) {
        if (!present(args, i)) {
            throw ScriptRuntime.typeError(what + " is missing");
        }
        return Context.toString(args[i]);
    }

    static double number(Object[] args, int i, String what) {
        if (!present(args, i)) {
            throw ScriptRuntime.typeError(what + " is missing");
        }
        double d = Context.toNumber(args[i]);
        if (Double.isNaN(d) || Double.isInfinite(d)) {
            throw ScriptRuntime.typeError(what + " is not a finite number");
        }
        return d;
    }

    static double number(Object[] args, int i, String what, double fallback) {
        return present(args, i) ? number(args, i, what) : fallback;
    }

    /** A number rounded down and kept within an {@code int}. */
    static int whole(Object[] args, int i, String what) {
        return (int) Math.max(Integer.MIN_VALUE, Math.min(Integer.MAX_VALUE, Math.floor(number(args, i, what))));
    }

    static Function function(Object[] args, int i, String what) {
        if (i >= args.length || !(args[i] instanceof Function fn)) {
            throw ScriptRuntime.typeError(what + " is not a function");
        }
        return fn;
    }

    /** A number member of an options object, or the fallback when the object or member is absent. */
    static double option(Object[] args, int i, String member, double fallback) {
        return numberMember(options(args, i, "options"), member, fallback);
    }

    /** The options object argument {@code i}, or null when it is absent; anything else is a {@code TypeError}. */
    static Scriptable options(Object[] args, int i, String what) {
        if (!present(args, i)) {
            return null;
        }
        if (!(args[i] instanceof Scriptable options) || args[i] instanceof Function) {
            throw ScriptRuntime.typeError(what + " must be an object");
        }
        return options;
    }

    /** A member of an options object, or null when the object is null or the member is absent, undefined or null. */
    static Object member(Scriptable options, String name) {
        if (options == null) {
            return null;
        }
        Object v = ScriptableObject.getProperty(options, name);
        return v == Scriptable.NOT_FOUND || v == null || Undefined.isUndefined(v) ? null : v;
    }

    /** A string member of an options object, or the fallback. */
    static String stringMember(Scriptable options, String name, String fallback) {
        Object v = member(options, name);
        return v == null ? fallback : Context.toString(v);
    }

    /** A finite number member of an options object, or the fallback. */
    static double numberMember(Scriptable options, String name, double fallback) {
        Object v = member(options, name);
        if (v == null) {
            return fallback;
        }
        double d = Context.toNumber(v);
        if (Double.isNaN(d) || Double.isInfinite(d)) {
            throw ScriptRuntime.typeError("options." + name + " is not a finite number");
        }
        return d;
    }

    /** A boolean member of an options object (JavaScript truthiness), or the fallback. */
    static boolean booleanMember(Scriptable options, String name, boolean fallback) {
        Object v = member(options, name);
        return v == null ? fallback : Context.toBoolean(v);
    }

    /** The game entity behind a script {@code Entity} or {@code Player} value; anything else is a {@code TypeError}. */
    static Entity entity(Object value, String what) {
        if (value instanceof HostObject h && h.target() instanceof Entity e) {
            return e;
        }
        throw ScriptRuntime.typeError(what + " is not an entity");
    }

    /** The player behind a script {@code Player} value; anything else is a {@code TypeError}. */
    static Player player(Object value, String what) {
        if (value instanceof HostObject h && h.target() instanceof Player p) {
            return p;
        }
        throw ScriptRuntime.typeError(what + " is not a player");
    }

    /** A {@code RangeError} with {@code message}. */
    static RuntimeException rangeError(String message) {
        return ScriptRuntime.constructError("RangeError", message);
    }

    /** An id as the game writes it ({@code minecraft:} when it names no namespace); an invalid one is a {@code TypeError}. */
    static NamespacedKey id(String text, String what) {
        NamespacedKey key = NamespacedKey.fromString(text);
        if (key == null) {
            throw ScriptRuntime.typeError(what + " '" + text + "' is not a valid id");
        }
        return key;
    }

    /** A number as a command takes it: no exponent, no fraction for a whole number. */
    static String plain(double d) {
        if (d == Math.rint(d) && Math.abs(d) < 1e15) {
            return Long.toString((long) d);
        }
        return BigDecimal.valueOf(d).toPlainString();
    }
}
