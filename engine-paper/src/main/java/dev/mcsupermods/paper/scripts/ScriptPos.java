package dev.mcsupermods.paper.scripts;

import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.util.Vector;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.ScriptRuntime;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;

/**
 * {@code Pos}: an immutable position, the host's own value type. Block positions have integer coordinates, entity
 * positions exact ones. Host methods accept any object with numeric {@code x}, {@code y} and {@code z}.
 */
public record ScriptPos(double x, double y, double z) {
    static final ScriptType TYPE = ScriptType.of("Pos")
            .constant("x", ScriptPos.class, (api, p) -> p.x)
            .constant("y", ScriptPos.class, (api, p) -> p.y)
            .constant("z", ScriptPos.class, (api, p) -> p.z)
            .method("offset", 3, 3, ScriptPos.class, (api, p, args) -> api.pos(new ScriptPos(
                    p.x + ScriptValues.number(args, 0, "dx"),
                    p.y + ScriptValues.number(args, 1, "dy"),
                    p.z + ScriptValues.number(args, 2, "dz"))));

    static ScriptPos of(Location l) {
        return new ScriptPos(l.getX(), l.getY(), l.getZ());
    }

    static ScriptPos of(Block b) {
        return new ScriptPos(b.getX(), b.getY(), b.getZ());
    }

    static ScriptPos of(Vector v) {
        return new ScriptPos(v.getX(), v.getY(), v.getZ());
    }

    /** This position in {@code world}, exactly. */
    Location in(World world) {
        return new Location(world, x, y, z);
    }

    /** The block that contains this position. */
    Block block(World world) {
        return world.getBlockAt((int) Math.floor(x), (int) Math.floor(y), (int) Math.floor(z));
    }

    /** {@code x y z} as a command takes a position. */
    String command() {
        return ScriptValues.plain(x) + " " + ScriptValues.plain(y) + " " + ScriptValues.plain(z);
    }

    /** The position argument {@code i}: a {@code Pos} or any object with numeric {@code x}, {@code y}, {@code z}. */
    static ScriptPos arg(Object[] args, int i, String what) {
        Object value = i < args.length ? args[i] : null;
        if (value instanceof HostObject h && h.target() instanceof ScriptPos p) {
            return p;
        }
        if (!(value instanceof Scriptable s) || value instanceof HostObject) {
            throw ScriptRuntime.typeError(what + " is not a position { x, y, z }");
        }
        return new ScriptPos(coord(s, "x", what), coord(s, "y", what), coord(s, "z", what));
    }

    private static double coord(Scriptable s, String name, String what) {
        Object v = ScriptableObject.getProperty(s, name);
        double d = v == Scriptable.NOT_FOUND ? Double.NaN : Context.toNumber(v);
        if (Double.isNaN(d) || Double.isInfinite(d)) {
            throw ScriptRuntime.typeError(what + "." + name + " is not a number");
        }
        return d;
    }
}
