package dev.mcsupermods.paper.commands;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

/**
 * The command line that runs a project command's function as and at its source (ADR 0096 D1, as the Fabric runtime's
 * {@code MsmCommands.run}). Paper's API has no way to run a command with a given source, so the line rebuilds the
 * source with {@code execute}: its dimension, position and rotation, and the entity it runs as, if any.
 *
 * <pre>{@code execute in <dimension> positioned <x> <y> <z> rotated <yaw> <pitch> [as <uuid>] run function <id> [{...}]}</pre>
 */
public final class FunctionLine {
    private FunctionLine() {}

    /** Where and as whom a command ran. */
    public record Source(String dimension, double x, double y, double z, float yaw, float pitch, UUID executor) {}

    /** The line, without a leading slash; {@code macros} empty gives a plain {@code function <id>}. */
    public static String of(Source source, String function, Map<String, MacroValue> macros) {
        StringBuilder out = new StringBuilder("execute in ").append(source.dimension())
                .append(" positioned ").append(plain(source.x())).append(' ').append(plain(source.y())).append(' ').append(plain(source.z()))
                .append(" rotated ").append(plain(source.yaw())).append(' ').append(plain(source.pitch()));
        if (source.executor() != null) {
            out.append(" as ").append(source.executor());
        }
        out.append(" run function ").append(function);
        if (!macros.isEmpty()) {
            out.append(' ').append(MacroValue.compound(macros));
        }
        return out.toString();
    }

    /** A number as a command reads it: no exponent, no trailing {@code .0}. */
    static String plain(double value) {
        if (!Double.isFinite(value)) {
            return "0";
        }
        BigDecimal d = new BigDecimal(Double.toString(value)).stripTrailingZeros();
        String s = d.toPlainString();
        return s.equals("-0") ? "0" : s;
    }

    static String plain(float value) {
        return plain(Double.parseDouble(Float.toString(value)));
    }
}
