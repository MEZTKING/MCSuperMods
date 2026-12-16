package dev.mcsupermods.runtime.dev;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.functions.CommandFunction;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;

/**
 * Version seam (ADR 0038 D2; B1293): a function tag's members as the server runs them, for {@link DevMeasure}. 26.3:
 * {@code ServerFunctionManager.getTag} gives a list, empty for a missing tag (the spike B1288, S12).
 *
 * <p>1.21.11 (ADR 0158 D8): 26.3's file unchanged, which compiles against 1.21.11 as Loom maps it; the in-game check is
 * B1395's. Where this note names 26.3, 1.21.11 is meant to behave the same.
 */
public final class FunctionTags {
    private FunctionTags() {}

    /** The ids of the functions {@code tag} holds, nested tags resolved, in the order the server runs them. */
    public static List<Identifier> members(MinecraftServer server, Identifier tag) {
        List<Identifier> ids = new ArrayList<>();
        for (CommandFunction<CommandSourceStack> function : server.getFunctions().getTag(tag)) {
            ids.add(function.id());
        }
        return ids;
    }
}
