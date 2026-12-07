/**
 * Machines (ADR 0075, ADR 0142 D3): {@code msm:machine} blocks process items over time in a vanilla furnace, blast
 * furnace or smoker screen, or in a screen of their own ({@code registry.screen}). {@code MsmMachineBlockEntity} (the
 * slots of its {@code MachineLayout}, the ticker, fuel, hoppers, comparators, experience), {@code MachineRecipes} (one
 * {@code RecipeType} and {@code RecipeSerializer} per machine, with the machine's id), {@code MsmMachineRecipe} and
 * {@code MachineInput} (the recipe class and its input), {@code MachineMatching} (shapeless matching and the chance
 * rolls, pure), {@code MachineRecipeFormat} (the recipe file's fields, shared with the JUnit corpus test),
 * {@code MsmFurnaceMenu} (server-side subclasses of the vanilla furnace menus), {@code MsmMachineResultSlot} (pays the
 * stored experience) and {@code MachineData} (the four menu data values). The block class is
 * {@code registry.container.MsmContainerBlock}; registration goes through {@code registry.container.BlockEntityHooks}.
 */
package dev.mcsupermods.runtime.registry.machine;
