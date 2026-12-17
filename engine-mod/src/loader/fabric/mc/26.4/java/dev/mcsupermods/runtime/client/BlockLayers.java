package dev.mcsupermods.runtime.client;

/**
 * Version seam (ADR 0038 D2, ADR 0163 D4): the chunk layer of project blocks, by Fabric API. 26.4 needs nothing: the game
 * picks each face's layer from its picture ({@code ChunkSectionLayer.byTransparency}), for vanilla's blocks and the
 * project's alike. 1.21.11 puts the project's see-through blocks in their layer through Fabric's block render layer map.
 */
public final class BlockLayers {
    private BlockLayers() {}

    /** Called once by the client entrypoint; nothing to do on this version. */
    public static void register() {}
}
