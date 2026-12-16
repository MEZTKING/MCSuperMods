package dev.mcsupermods.runtime.structures;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.nbt.NbtIo;
import net.minecraft.nbt.NbtUtils;

/**
 * The NeoForge build's GameTest structures (ADR 0159 D4; B1400 S5; B1410): NeoForge does not read Fabric API's SNBT test
 * structures ({@code data/<ns>/gametest/structure/*.snbt}), so each becomes {@code data/<ns>/structure/<name>.nbt} with
 * the game's own reader and writer, at build time, under {@code build/} only. Beside them it writes the empty structure a
 * test that names none runs in, {@code data/<ns>/structure/empty.nbt}: eight blocks of air each way, the size of Fabric
 * API's own empty test structure, so a test places its blocks where it does on Fabric. Arguments: the GameTest resources
 * folder, the output folder and the empty structure's namespace.
 */
public final class SnbtToNbt {
    private SnbtToNbt() {}

    public static void main(String[] args) throws Exception {
        if (args.length != 3) {
            throw new IllegalArgumentException("usage: SnbtToNbt <gametest resources> <output folder> <empty structure namespace>");
        }
        Path resources = Path.of(args[0]);
        Path out = Path.of(args[1]);
        Path data = resources.resolve("data");
        List<Path> files;
        try (Stream<Path> walk = Files.walk(data)) {
            files = walk.filter(file -> file.toString().endsWith(".snbt")).sorted().toList();
        }
        int converted = 0;
        for (Path file : files) {
            Path relative = data.relativize(file);
            // <ns>/gametest/structure/<name>.snbt -> data/<ns>/structure/<name>.nbt
            if (relative.getNameCount() < 4 || !relative.getName(1).toString().equals("gametest") || !relative.getName(2).toString().equals("structure")) {
                throw new IllegalStateException(file + " is not a test structure (data/<ns>/gametest/structure/<name>.snbt)");
            }
            String name = relative.subpath(3, relative.getNameCount()).toString();
            Path target = out.resolve("data").resolve(relative.getName(0).toString()).resolve("structure")
                    .resolve(name.substring(0, name.length() - ".snbt".length()) + ".nbt");
            write(Files.readString(file, StandardCharsets.UTF_8), target);
            converted++;
        }
        write(empty(), out.resolve("data").resolve(args[2]).resolve("structure").resolve("empty.nbt"));
        System.out.println("GameTest structures converted to .nbt: " + converted + ", and the empty structure");
    }

    /** An empty structure as SNBT: {@link #EMPTY_SIZE} blocks of air each way, in the data version of the runtime's SNBT. */
    static String empty() {
        StringBuilder snbt = new StringBuilder("{DataVersion: 2730, size: [" + EMPTY_SIZE + ", " + EMPTY_SIZE + ", " + EMPTY_SIZE + "], data: [");
        for (int x = 0; x < EMPTY_SIZE; x++) {
            for (int y = 0; y < EMPTY_SIZE; y++) {
                for (int z = 0; z < EMPTY_SIZE; z++) {
                    snbt.append(x + y + z == 0 ? "" : ", ").append("{pos: [").append(x).append(", ").append(y).append(", ").append(z)
                            .append("], state: \"minecraft:air\"}");
                }
            }
        }
        return snbt.append("], entities: [], palette: [\"minecraft:air\"]}").toString();
    }

    /** The size of the empty structure, Fabric API's. */
    static final int EMPTY_SIZE = 8;

    private static void write(String snbt, Path target) throws Exception {
        CompoundTag tag = NbtUtils.snbtToStructure(snbt);
        Files.createDirectories(target.getParent());
        NbtIo.writeCompressed(tag, target);
    }
}
