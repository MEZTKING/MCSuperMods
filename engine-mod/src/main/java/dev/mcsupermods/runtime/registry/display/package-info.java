/**
 * Block displays (ADR 0142 D4 as amended after B1000 CS7 to CS9), the server half: {@code BlockDisplays} (which blocks
 * show what, the load-time checks, the block entity type of display-only blocks and {@code playAnimation} with its
 * clientbound payload {@code BlockAnimPayload}, {@code msm_runtime:block_anim_v1}), {@code DisplaySync} (the update tag
 * with the shown slots only, sent on change), {@code MsmDisplayBlockEntity} (the plain block entity of a block that shows
 * a model and holds nothing) and the pure {@code DisplayPose} (where the items and the model are drawn). The client draws
 * them ({@code client.blockentity.MsmDisplayRenderer}).
 */
package dev.mcsupermods.runtime.registry.display;
