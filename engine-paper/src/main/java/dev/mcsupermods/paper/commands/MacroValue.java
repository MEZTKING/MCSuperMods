package dev.mcsupermods.paper.commands;

import java.util.Map;

/**
 * One macro value ({@code $(name)} in the function), with the tag type the Fabric runtime writes to command storage for
 * the same argument ({@code CommandArguments.put}): integer and time an int, number a double, angle a float, boolean a
 * byte, everything else a string. On Paper the values reach the function as an inline compound ({@code function <id>
 * {...}}), which gives the function the same tags.
 */
public sealed interface MacroValue {
    /** The value as SNBT. */
    String snbt();

    record IntValue(int value) implements MacroValue {
        @Override
        public String snbt() {
            return Integer.toString(value);
        }
    }

    record DoubleValue(double value) implements MacroValue {
        @Override
        public String snbt() {
            return Double.toString(value) + "d";
        }
    }

    record FloatValue(float value) implements MacroValue {
        @Override
        public String snbt() {
            return Float.toString(value) + "f";
        }
    }

    record BooleanValue(boolean value) implements MacroValue {
        @Override
        public String snbt() {
            return value ? "1b" : "0b";
        }
    }

    record TextValue(String value) implements MacroValue {
        @Override
        public String snbt() {
            return quote(value);
        }
    }

    static MacroValue of(int value) {
        return new IntValue(value);
    }

    static MacroValue of(double value) {
        return new DoubleValue(value);
    }

    static MacroValue of(float value) {
        return new FloatValue(value);
    }

    static MacroValue of(boolean value) {
        return new BooleanValue(value);
    }

    static MacroValue of(String value) {
        return new TextValue(value);
    }

    /** A double-quoted SNBT string: backslashes and double quotes escaped, nothing else changed. */
    static String quote(String value) {
        StringBuilder out = new StringBuilder(value.length() + 2).append('"');
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c == '\\' || c == '"') {
                out.append('\\');
            }
            out.append(c);
        }
        return out.append('"').toString();
    }

    /** The compound of {@code values} in their order ({@code {a:1,b:"x"}}); argument names need no quotes. */
    static String compound(Map<String, MacroValue> values) {
        StringBuilder out = new StringBuilder("{");
        boolean first = true;
        for (Map.Entry<String, MacroValue> e : values.entrySet()) {
            if (!first) {
                out.append(',');
            }
            first = false;
            out.append(e.getKey()).append(':').append(e.getValue().snbt());
        }
        return out.append('}').toString();
    }
}
