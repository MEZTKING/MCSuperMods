package dev.mcsupermods.runtime.scripting;

import net.minecraft.core.Registry;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.neoforged.neoforge.attachment.AttachmentType;
import net.neoforged.neoforge.attachment.IAttachmentHolder;
import net.neoforged.neoforge.registries.NeoForgeRegistries;

/**
 * The persistent NeoForge data attachment {@code <mod id>:script_data} ({@code msm_runtime:script_data} in the runtime;
 * ADR 0062 D3) holding {@link ScriptData}: on entities ({@code Entity.data}; {@code copyOnDeath}, so a player keeps it on
 * respawn and a converted mob keeps it) and on the overworld ({@code msm.storage}, {@link VersionedCalls#storage}), saved
 * by NeoForge with its holder under the field {@code value}. Not synced to clients. Registered once, in the registration
 * pass (NeoForge's first {@code RegisterEvent}, while every registry takes entries), after the {@link ScriptServices}
 * are installed (the id takes their mod id). A loader seam of {@code scripting/} (ADR 0159 D2, D3; B1408), NeoForge: a
 * holder is NeoForge's {@code IAttachmentHolder}, passed as an {@code Object} by the shared code.
 */
public final class ScriptDataAttachment {
    public static final Identifier ID = Identifier.fromNamespaceAndPath(ScriptServices.get().modId(), "script_data");

    public static final AttachmentType<ScriptData> TYPE = AttachmentType.<ScriptData>builder(() -> ScriptData.EMPTY)
            .serialize(ScriptData.CODEC.fieldOf("value")).copyOnDeath().build();

    private ScriptDataAttachment() {}

    /** Registers the attachment type; called from the registration pass. */
    public static void register() {
        Registry.register(NeoForgeRegistries.ATTACHMENT_TYPES, ID, TYPE);
        ScriptServices.get().log().debug("[{}] registered attachment {}", ScriptServices.get().modId(), ID);
    }

    /** The data on {@code holder} (an entity or the storage holder), or {@link ScriptData#EMPTY}. */
    public static ScriptData get(Object holder) {
        ScriptData data = target(holder).getExistingDataOrNull(TYPE);
        return data == null ? ScriptData.EMPTY : data;
    }

    /** Sets the data on {@code holder}; empty data removes the attachment, so nothing is saved for it. */
    public static void set(Object holder, ScriptData data) {
        IAttachmentHolder target = target(holder);
        if (data.isEmpty()) {
            target.removeData(TYPE);
        } else {
            target.setData(TYPE, data);
        }
    }

    /** The holder of {@code msm.storage} for {@code server}. */
    public static Object world(MinecraftServer server) {
        return VersionedCalls.storage(server);
    }

    private static IAttachmentHolder target(Object holder) {
        return (IAttachmentHolder) holder;
    }
}
