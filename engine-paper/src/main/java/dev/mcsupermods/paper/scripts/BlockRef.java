package dev.mcsupermods.paper.scripts;

import org.bukkit.block.Block;

/** {@code BlockRef}: a block at the time of the event; a snapshot, not a live view. */
record BlockRef(String id, ScriptPos pos) {
    static final ScriptType TYPE = ScriptType.of("BlockRef")
            .constant("id", BlockRef.class, (api, b) -> b.id)
            .constant("pos", BlockRef.class, (api, b) -> api.pos(b.pos));

    static BlockRef of(Block block) {
        return new BlockRef(block.getType().getKey().toString(), ScriptPos.of(block));
    }
}
