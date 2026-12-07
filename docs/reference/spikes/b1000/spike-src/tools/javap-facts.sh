#!/usr/bin/env bash
# B1000 spike: public and protected signatures (javap, no -p, no code) of the classes the fact table names, per
# version, from Loom's merged deobfuscated jar and the Fabric API module jars in the Gradle cache; then a diff per
# class. Usage: javap-facts.sh <classpath-script> <out-dir>   (classpath-script prints the classpath for 26.3|26.4)
set -euo pipefail
cp_script="$1"; out="$2"
classes=(
  net.fabricmc.fabric.api.menu.v1.ExtendedMenuType net.fabricmc.fabric.api.menu.v1.ExtendedMenuProvider
  net.minecraft.world.inventory.MenuType net.minecraft.world.inventory.Slot 'net.minecraft.world.inventory.Slot$Section'
  net.minecraft.world.inventory.ContainerData net.minecraft.world.inventory.DataSlot net.minecraft.world.inventory.AbstractFurnaceMenu
  net.minecraft.world.inventory.RecipeBookMenu net.minecraft.network.protocol.game.ClientboundContainerSetDataPacket
  net.minecraft.client.gui.screens.inventory.AbstractContainerScreen net.minecraft.client.gui.screens.Screen
  net.minecraft.client.gui.GuiGraphicsExtractor net.minecraft.client.gui.GuiPipeline
  net.minecraft.client.gui.screens.MenuScreens 'net.minecraft.client.gui.screens.MenuScreens$ScreenConstructor'
  net.minecraft.client.gui.components.inventory.SlotWidget net.minecraft.client.core.registries.BuiltInClientRegistries
  net.minecraft.client.renderer.blockentity.BlockEntityRenderer net.minecraft.client.renderer.blockentity.BlockEntityRenderers
  net.minecraft.client.renderer.blockentity.BlockEntityRendererProvider 'net.minecraft.client.renderer.blockentity.BlockEntityRendererProvider$Context'
  net.minecraft.client.renderer.blockentity.state.BlockEntityRenderState net.fabricmc.fabric.api.client.rendering.v1.BlockEntityRendererRegistry
  net.minecraft.client.renderer.item.ItemModelResolver net.minecraft.client.renderer.item.ItemStackRenderState
  net.minecraft.network.protocol.game.ClientboundBlockEntityDataPacket net.minecraft.world.level.block.entity.BlockEntity
  net.minecraft.client.renderer.fog.FogRenderer net.minecraft.client.renderer.fog.FogData
  net.minecraft.client.renderer.fog.environment.FogEnvironment net.minecraft.world.level.material.FogType
  net.minecraft.client.Camera net.minecraft.world.level.material.Fluid 'net.minecraft.world.level.material.Fluid$Properties'
  net.minecraft.client.renderer.entity.layers.ItemInHandLayer net.minecraft.client.model.ArmedModel
  net.minecraft.client.renderer.entity.state.ArmedEntityRenderState net.minecraft.client.renderer.entity.state.HumanoidRenderState
  net.minecraft.client.model.HumanoidModel 'net.minecraft.client.model.HumanoidModel$ArmPose'
  net.minecraft.client.renderer.item.properties.conditional.IsUsingItem net.minecraft.client.renderer.item.properties.numeric.UseDuration
  net.minecraft.client.renderer.item.properties.numeric.CrossbowPull net.minecraft.world.item.BowItem net.minecraft.world.item.CrossbowItem
  net.minecraft.world.entity.LivingEntity net.minecraft.world.entity.ai.attributes.AttributeInstance
  net.minecraft.client.gui.Hud net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry
  net.fabricmc.fabric.api.client.rendering.v1.hud.HudElement net.fabricmc.fabric.api.client.rendering.v1.hud.VanillaHudElements
  net.minecraft.client.player.LocalPlayer net.minecraft.world.level.block.Portal 'net.minecraft.world.level.block.Portal$Transition'
  net.minecraft.client.multiplayer.ClientLevel net.minecraft.client.particle.ParticleEngine net.minecraft.world.entity.player.Player
)
for v in 26.3 26.4; do
  mkdir -p "$out/$v/javap"
  cp="$("$cp_script" "$v")"
  for c in "${classes[@]}"; do
    javap -cp "$cp" "$c" 2>/dev/null | grep -v '^Picked up' > "$out/$v/javap/$c.txt" || echo "(absent on $v)" > "$out/$v/javap/$c.txt"
    [ -s "$out/$v/javap/$c.txt" ] || echo "(absent on $v)" > "$out/$v/javap/$c.txt"
  done
done
mkdir -p "$out/diff"
: > "$out/diff/summary.txt"
for c in "${classes[@]}"; do
  if diff "$out/26.3/javap/$c.txt" "$out/26.4/javap/$c.txt" > "$out/diff/$c.diff"; then
    echo "same     $c" >> "$out/diff/summary.txt"; rm "$out/diff/$c.diff"
  else
    echo "differs  $c" >> "$out/diff/summary.txt"
  fi
done
