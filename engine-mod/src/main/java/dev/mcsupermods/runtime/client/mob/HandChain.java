package dev.mcsupermods.runtime.client.mob;

import com.mojang.blaze3d.vertex.PoseStack;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import net.minecraft.client.model.geom.ModelPart;

/**
 * The walk from a model's root to one hand bone (ADR 0142 D6 as amended after B1000 CS13): the parts from the root down
 * to the bone, each posed by {@code translateAndRotate} in order, as vanilla's {@code ArmedModel.translateToHand} does
 * for a humanoid's arm. Vanilla's {@code ItemInHandLayer} then draws the item from there with its own offsets, so a hand
 * bone behaves as a vanilla arm: its pivot is the shoulder and the item is held at the arm's end, where a skeleton holds
 * its bow; the fixed aim pose ({@link AimPose}) turns that bone.
 *
 * @param bone  the hand bone's own part
 * @param parts the root first, then each ancestor bone, then the bone
 */
public record HandChain(ModelPart bone, List<ModelPart> parts) {
    public HandChain {
        parts = List.copyOf(parts);
    }

    /** Poses {@code poseStack} at the hand bone: every part from the root down, as posed this frame. */
    public void translateToBone(PoseStack poseStack) {
        for (ModelPart part : parts) {
            part.translateAndRotate(poseStack);
        }
    }

    /**
     * The chain of {@code name}, or empty when the model has no such bone.
     *
     * @param root   the model's root part (the baker's root, which holds the root bones)
     * @param bones  every bone's part by name ({@code GeoModelBaker.Baked.bones()})
     * @param parent each bone's parent bone name, empty for a root bone
     * @param name   the hand bone's name
     */
    public static Optional<HandChain> of(ModelPart root, Map<String, ModelPart> bones, Function<String, Optional<String>> parent,
            String name) {
        ModelPart bone = bones.get(name);
        if (bone == null) {
            return Optional.empty();
        }
        List<ModelPart> parts = new ArrayList<>();
        String at = name;
        // A parent cycle cannot happen (the baker makes a cyclic bone a root), but stop after every bone in any case.
        for (int guard = 0; at != null && guard <= bones.size(); guard++) {
            ModelPart part = bones.get(at);
            if (part == null) {
                break;
            }
            parts.add(part);
            at = parent.apply(at).filter(bones::containsKey).orElse(null);
        }
        parts.add(root);
        Collections.reverse(parts);
        return Optional.of(new HandChain(bone, parts));
    }
}
