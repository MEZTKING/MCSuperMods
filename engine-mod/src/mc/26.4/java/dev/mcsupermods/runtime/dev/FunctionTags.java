package dev.mcsupermods.runtime.dev;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.functions.CommandFunction;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;

/**
 * Version seam (ADR 0038 D2; B1293): a function tag's members as the server runs them, for {@link DevMeasure}. 26.4
 * (the release): {@code ServerFunctionManager.getTag} gives an {@code Optional} list, empty for a missing tag (the spike
 * B1288, S12).
 */
public final class FunctionTags {
    private FunctionTags() {}

    /** The ids of the functions {@code tag} holds, nested tags resolved, in the order the server runs them. */
    public static List<Identifier> members(MinecraftServer server, Identifier tag) {
        List<Identifier> ids = new ArrayList<>();
        for (CommandFunction<CommandSourceStack> function : server.getFunctions().getTag(tag).orElse(List.of())) {
            ids.add(function.id());
        }
        return ids;
    }
}
