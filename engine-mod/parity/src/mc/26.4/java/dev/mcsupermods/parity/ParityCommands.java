package dev.mcsupermods.parity;

import com.mojang.brigadier.CommandDispatcher;
import com.mojang.brigadier.tree.CommandNode;
import java.lang.reflect.Field;
import net.minecraft.commands.CommandBox;
import net.minecraft.server.MinecraftServer;

/**
 * Version seam for the parity GameTests (ADR 0038 D2; B1211): the root of the server's command tree, for the tests
 * that look up a project's literal. 26.4 (the release): {@code Commands} keeps no dispatcher, only its parse box, whose
 * tree holds every registered literal and argument; its {@code dispatcher} field is protected, so it is read by
 * reflection (the jar's own names: the game is not obfuscated).
 */
final class ParityCommands {
    private ParityCommands() {}

    static CommandNode<?> root(MinecraftServer server) {
        try {
            Field field = CommandBox.class.getDeclaredField("dispatcher");
            field.setAccessible(true);
            return ((CommandDispatcher<?>) field.get(server.getCommands().parseBox())).getRoot();
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("the parse box of 26.4 has no readable dispatcher", e);
        }
    }
}
