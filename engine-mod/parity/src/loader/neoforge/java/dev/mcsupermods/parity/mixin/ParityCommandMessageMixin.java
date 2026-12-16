package dev.mcsupermods.parity.mixin;

import dev.mcsupermods.parity.ParityEvents;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.network.chat.ChatType;
import net.minecraft.network.chat.PlayerChatMessage;
import net.minecraft.server.players.PlayerList;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * The command chat message a test reads (B1413): NeoForge has no event for a {@code /say} broadcast, so the parity mod
 * hands the message to {@link ParityEvents#commandMessage} where Fabric API fires its {@code COMMAND_MESSAGE} event, at
 * the start of the command source's broadcast. Never shipped: only the parity GameTest runs load the parity mod.
 */
@Mixin(PlayerList.class)
abstract class ParityCommandMessageMixin {
    @Inject(method = "broadcastChatMessage(Lnet/minecraft/network/chat/PlayerChatMessage;Lnet/minecraft/commands/CommandSourceStack;Lnet/minecraft/network/chat/ChatType$Bound;)V", at = @At("HEAD"))
    private void msmParity$commandMessage(PlayerChatMessage message, CommandSourceStack source, ChatType.Bound bound, CallbackInfo info) {
        ParityEvents.commandMessage(message.decoratedContent().getString());
    }
}
