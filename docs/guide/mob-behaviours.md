# Mob behaviours

A mob made with MCSuperMods can be more than something that wanders and hits: it can fly, hover or swim, shoot arrows or snowballs, be tamed into a pet, breed and have babies, be ridden with a saddle, dash, be caught in a bucket, fetch, dig, barter, roost or play dead, wear one of several skins and show a boss bar. This page covers those parts of the **Entity Studio**. The basics (importing a model, goals, spawning, spawn eggs, events and the preview) are in [Entities and models](entities-and-models.md).

Everything here works in the **Fabric mod jar** only, like every mob, and on both Minecraft versions: on both the mobs are drawn by GeckoLib or by the built-in renderer (see [Choose how the mob is drawn](#choose-how-the-mob-is-drawn)).

## The quick way: the Creator flows

The **Creator** (the **Create** button, see [The Creator](creator.md)) has seven flows under **Mobs** that set these parts up from a few questions. Each one makes the mob, its model, animations, skin, variants, spawn egg and loot, and you can open the result in the Entity Studio afterwards.

| Flow | Makes | Questions worth knowing |
|---|---|---|
| **Pet** | An animal you tame with a food; it sits when told, follows and defends you, and has babies | **Pet name**, **Model**, **Taming food**, **Sits when told**, **Defends you**, **Rides on your shoulder** (with **Which shoulder it sits on**), **Brings you items**, **Digs things up**, **Can have babies**, **Breeding food** |
| **Farm animal** | An animal you breed with a food, with babies and drops | **Animal name**, **Breeding food**, **Baby size**, **Drops**, **Can be ridden** |
| **Mount** | A mob you ride and steer | **Mount name**, **Needs a saddle**, **Speed**, **Jump strength**, **Dashes forward**, **Only its owner can ride it**, **Carries a chest** (with **Rows of storage**), **Flying** |
| **Flying mob** | A mob that flies and hovers: peaceful, neutral, hostile or a shooter | **Mob name**, **Behaviour**, **How it flies** (**Flies about and hovers in place**, **Floats above the ground, as a ghast** or **Flies through walls when it charges, as a vex**), **Swoops down from above**, **Hangs under blocks by day**, **Flying speed** |
| **Water mob** | A fish, a dolphin-like swimmer or an amphibian | **Mob name**, **Kind**, **Behaviour**, **Can be caught in a bucket**, **Plays dead when badly hurt** |
| **Wandering merchant** | A mob that sells things through the villager trading screen, like the wandering trader | **What does it sell?**, **How many at a time?**, **For how many emeralds?**, **Sales before it runs out**, **Also sells the wandering trader's wares**, **Restocks**, **Prices rise when you buy a lot**, **Remembers how you treat it**, **Barters for gold** |
| **Boss** | A large monster with a boss bar | **Boss name**, **Size**, **Attacks**, **Boss bar colour**, **Boss bar style**, **Darkens the sky**, **Drops** |

Every mob flow asks for a **Model** (a four-legged mob, a bird, a fish, a round flyer or a two-legged mob, all with ready-made animations that you can replace with your own Blockbench model later), a **Colour** or **Skin picture**, and, except for the **Boss** (which has no variants and appears only from its spawn egg), up to three **Extra variants** (each with a colour, a picture and where it appears) and **Spawns in**. The older **Custom mob** flow gained a **Hostile archer** behaviour and the same variants.

## Kind of mob and Base

The **Kind of mob** section is the first stop when you make a mob by hand. **Kind of mob** offers **Creature**, **Farm animal**, **Pet**, **Monster**, **Flying creature**, **Water creature**, **Fish** and **Ambient**. Picking one sets the base, the category, the movement and the spawn placement and rule together; every value stays editable afterwards.

**Base** is the kind of vanilla mob the new mob is built on:

- **Mob (plain)** is what every mob was before: a simple mob with goals.
- **Animal (babies, taming, breeding)** has ages, babies, leads and the animal spawn check. Taming and breeding need it: if a mob has **Taming** or **Breeding** on another base, the game leaves the component out and **Problems** says so.
- **Monster (enemy)** counts as an enemy: iron golems attack it, it disappears in peaceful difficulty and it has hostile sounds.

The base is fixed when the game starts. Changing it on a mob that already exists needs a restart of the game, and mobs already in a world load into the new class; if you move a pet off **Animal**, its owner and age are forgotten.

## Movement

The **Movement** section's **Moves by** chooses:

- **Walks**: the default.
- **Flies**: it flies and, with **Hovers in place when idle**, stays in the air like a bee. **Flying speed** is its speed in the air (a bee has 0.6, a parrot 0.4). It takes no fall damage.
- **Swims (lives in water)**: it swims about like a fish or a dolphin. It flops on land and takes damage after **Dries out after (ticks)** out of water. Tick **Breathes air (surfaces like a dolphin)** for a swimmer that must come up for air. A swimmer needs a **Speed** near 1 (a dolphin has 1.2), unlike a walker.
- **Walks and swims**: an amphibian, like an axolotl, that walks on land and swims in water.
- **Hovers (floats above the ground)**: it floats **Hover height (blocks)** above the ground below it (4 unless you set it), as a ghast or a blaze, without falling or fall damage, climbing and sinking gently as the ground changes. The top of water or lava counts as ground.
- **Flies through walls while charging**: it flies as a flyer does and passes through blocks while it charges at what it attacks, as a vex does, until it is out of the block it charged into.

**Step height** is how tall a block it climbs without jumping. A water mob should use a water category (**Water creature** or **Fish** in **Kind of mob**); **Problems** points out a swimmer in a land category.

## Fish buckets

**Bucket** ("Can be caught in a bucket") lets a player catch a swimming mob with a water bucket, as cod and axolotls are caught. The bucket, `<id>_bucket`, keeps the mob's name, health and variant, stacks to 1 and is in the **Tools and Utilities** tab; using it lets the mob out with the water. **Bucket holds water** is on by default; switched off, an empty bucket takes the mob and lets it out without water. **Bucket name** (empty: "Bucket of" and the mob's name) and **Bucket picture (optional)** set how the bucket looks. Only a mob that **Swims (lives in water)** can be caught: the section says so otherwise.

## Habits

**Habits** gives a mob one of six things vanilla mobs do, each with a few numbers:

- **Swoops**: circles high above what it attacks, then dives at it, as a phantom does (**Circles this high above (blocks)**, **Dive speed**, **Swoops at**, **Fights back when hurt**). It must fly, hover or fly through walls, and it needs an attack to hit with.
- **Roosts**: hangs upside down under a block by day, as a bat does, and lets go when a player comes within 4 blocks or it is hurt (**Roosts by day**, **Also roosts when it has nothing to do**, **Looks this far up for a roost (blocks)**). A mob that hangs when the world is saved still hangs when it loads; its saved data holds `Roosting` only while it hangs, so a `/data get` check finds nothing once it has let go.
- **Collects items**: give it an item and it fetches more of the same for its owner, or for a note block it heard, as an allay does; an empty hand takes the item back (**Looks this far for items (blocks)**, **Brings items to a note block it heard**). Items its owner threw are left alone.
- **Digs up items**: now and then digs on certain blocks and drops what it finds, as a sniffer does (**Digs on**, **What it digs up (a loot table)**, **Time between digs (ticks)**).
- **Plays dead**: when badly hurt it lies still on its side, is left alone and gets better, as an axolotl does (**Plays dead for (ticks)**, **Gets better while playing dead**).
- **Barters**: takes an item from a player or the ground and drops something back, as a piglin does with gold (**Barters for (an item)**, **What it gives back (a loot table)**, **Thinks for (ticks)**, **Also picks the item up from the ground**).

On a mob that can be ridden, **Dash** makes its rider charge the jump bar and the mob leap forward, as a camel does: about 7 blocks at a full bar with **Dash power** 1, then **Wait before the next dash (ticks)**. It replaces the jump, and only walking and amphibious mounts dash. Habits are goals, so the **Behaviour** list shows them in order and points to this section.

## Ranged attacks

Tick **Shoots projectiles** in **Ranged attack**. **Projectile** lists arrows, snowballs, fire charges, wind charges and eggs, and the throwables of your project (see [Status effects and throwables](effects-and-throwables.md)). **Arrow damage** applies to arrows; other projectiles deal their own damage. **Projectile speed**, **Inaccuracy**, **Ticks between shots**, **Aiming ticks**, **Range**, **Shoot sound** and **On shoot** (an event run on each shot) finish the setup.

Shooting needs the **Ranged attack** goal: choose **Add a ranged attack goal** below the section, or add it in **Behaviour**. Without the goal the mob never shoots, and without the component the goal does nothing; **Problems** warns about both. **Circles its target** makes it strafe like a skeleton. Its targets and **Fights back when hurt** work as for the melee goal.

A mob with hand bones can hold its bow or crossbow (see [Held items and aiming](#held-items-and-aiming)): while it aims for **Aiming ticks** it draws the bow back, as a skeleton does, and lets the arrow go at the end. Without held items the shot just appears, and the model's `shoot` animation (see [Animations for states](#animations-for-states)) is what shows it.

## Held items and aiming

The **Held items** section gives a mob items in its hands. Pick the bones of its model that are its hands, **Right hand bone** and **Left hand bone** (a vanilla-shaped arm, pivoting at the shoulder), then what it holds when it appears: **Main hand** and **Off hand**, and **Drop chance (0 to 1)** (vanilla's is 0.085). Like vanilla's mobs, it drops its held items only when a player kills it. As in vanilla, a dropped tool or shield comes out a little worn; on 26.4 one worn all the way through is lost instead of dropped (about one in forty), unless it is unbreakable. Players can also give it items with `/item replace entity`.

A bow or crossbow pulls by itself while the mob uses it. While it aims, the mob plays its `aim` animation when the animation set has one; without one, its arms take vanilla's bow-and-arrow pose, following its head, on both Minecraft versions and with GeckoLib too. A crossbow uses the same pose. Turn on **Aiming** in the preview to see it. The template **Archer with a bow** and the example **The archers' camp** are ready to use.

**Problems** warns about a hand bone the model does not have (`entities.hand-bone-unknown`) and held items with no hand bones (`entities.held-items-without-hands`), and, for variants, a model or animation set that is not in the project (`entities.variant-unknown-model`, `entities.variant-unknown-animations`), an animation the mob uses that a variant's animations lack (`entities.variant-animation-missing`) and bones those animations move that a variant's model lacks (`entities.variant-bone-missing`).

## Taming

Tick **Can be tamed** in **Taming** (the mob needs the **Animal** base). **Taming food** lists items or `#` tags, **Chance per item** is the chance each food item tames it, **Health once tamed** is its new maximum health and **On tame** is an event that runs when it happens. The owner can then:

- tell it to sit with a right click of an empty hand (**Sits when told (owner's right click)**);
- have it follow (**Follows its owner**, with **Follow speed**, **Starts following at** and **Stops at** in blocks) and teleport to catch up;
- have it fight for them (**Defends its owner**).

A tamed swimmer does not follow its owner, because only walking and flying mobs can. On a mob that can also be ridden, an owner's right click with an empty hand mounts it, and sneaking while right-clicking toggles sitting instead.

## Breeding

Tick **Can have babies** in **Breeding** (the mob needs the **Animal** base). **Breeding food** lists items or tags: feed two of the same kind and they pair up and produce a baby. **Baby size** is the size of a baby next to an adult, hitbox included, and **Grows up after (ticks)** how long that takes. **Follows players holding its food** makes it come to a player with the food in hand, **Babies follow their parents** does what it says, and **On breed** runs an event. A baby inherits a parent's variant. Two different custom mobs never breed with each other.

### Tame before breeding

A mob that has both Taming and Breeding follows the rule that wolves and cats follow: **it breeds only once it is tamed.** A wild one does not go into love mode, and feeding it its taming food tames it. A pair with a wild parent is refused. Babies of tamed parents are born tame, with the same owner and health. If the taming and breeding foods share an item, that item tames a wild mob first and breeds it afterwards.

## Riding

Tick **Can be ridden** in **Riding**. **Needs a saddle to steer** means the player must saddle it first with a vanilla saddle (the saddle is dropped when the mob dies and comes off with shears, as for pigs); without it, anyone can steer. **Who can steer** is **Anyone** or **Its owner only (needs Taming)**. **Ridden speed** multiplies its movement speed, **Jump strength** is the height of the jump bar's jump (0 for no jump), **Riders** is how many fit, and **Saddle bone** names a bone of the model that is shown only while the mob is saddled (the ready-made four-legged and flyer models have a `saddle` bone). **Set the seat position** shifts the seat with **Seat x**, **Seat y** and **Seat z**. **On mount** runs when a player mounts with a right click.

A walking mob is steered like a horse, a flying mob like a happy ghast (where you look; jump rises) and a swimmer along the view. A ridden mob is moved by the rider's game, not the server's; see [Limits](#limits).

## Variants

Tick **Has texture variants** in **Variants** to give a mob several skins. **Picked** is **At random (by weight)** or **By biome**; each **Variant n** has an id, a texture, a weight and (by biome) biomes. A variant can also have a **model** of its own, its own **animations** and a **size (0.25 to 4)**: a small and a big golem, a captain with a slimmer body. The size changes the mob's hitbox, eye height and riders as well as its look. The template **Mob with three models** shows it. **Add a variant** adds one; **Remove Variant n** removes it. The variant is chosen when the mob spawns and saved with it, so a snowy fox stays snowy. The preview's **Variant** switcher (first entry **(base texture)**) and **Show as a baby** check each look.

## Boss bar

Tick **Shows a boss bar** in **Boss bar**. **Bar colour** is pink, blue, red, green, yellow, purple or white; **Bar style** is **Smooth** or **6**, **10**, **12** or **20 notches**. The bar shows the mob's health to players near it: **Seen within (blocks)** sets how near. Beyond the game's tracking range (about 10 chunks for a boss) nobody sees the bar. **Darkens the sky** and **Fogs up the world** are the effects of the wither fight, and **Plays boss music** plays vanilla's boss music, which is only heard in the End. A boss never despawns. For phases, use **On hurt** events running functions.

## Animations for states

In **Appearance**, beside **Idle animation**, **Walk animation** and **Attack animation**, there are **Sit animation**, **Fly animation**, **Swim animation** and **Shoot animation**. The mob plays them in this order of importance: **Sit** while sitting, then **Swim** or **Fly** while moving in that medium, then **Walk**, otherwise **Idle**; **Shoot** and **Attack** play once. A name that the animation set lacks is skipped. Babies play the same animations at their size.

## Choose how the mob is drawn

**Renderer** in **Appearance** has three choices:

- **Automatic (GeckoLib when present)** is the default. On 26.3 and 26.4 the mob is drawn by GeckoLib (on 26.4 by GeckoLib's own test build, 5.6-alpha-1, until GeckoLib releases one). On a target without GeckoLib the same mob is drawn by the built-in renderer.
- **GeckoLib only** always uses GeckoLib. A mob set to this cannot be exported for a target without GeckoLib.
- **Built-in renderer** never uses GeckoLib, on any target. A project whose mobs are all built-in needs no GeckoLib in the jar and no GeckoLib download.

The built-in renderer reads the same model and animation files as GeckoLib, so nothing is converted. It plays the subset of animations that vanilla knows: plain numbers and linear or smooth (`catmullrom`) keyframes. Molang expressions play as 0, other easings play as linear, and sound and particle keyframes are silent; **Problems** names what the mob uses (`entities.vanilla-renderer-subset`). A note under **Renderer** says which renderer a mob gets on the project's version. The ready-made models stay inside the subset.

The [Java project export](eject.md) on 26.3 draws every mob with GeckoLib, including built-in ones, and says so; on 26.4 it does that only in a project with a mob set to **GeckoLib only**, and otherwise draws every mob with a copy of the built-in renderer; held items, aiming, a variant's own model and size and a mob's particles go in too. An ejected mob keeps its normal pose while it roosts or plays dead.

## Traders, storage and shoulder pets

Three more sections of the Entity Studio give a mob something to do with the player's hands and pockets: **Trader** (it sells things through the villager trading screen, with levels and restocking), **Storage** (a chest's worth of slots, opened by sneaking and using it, or with the inventory key while riding) and **Shoulder** (a tamed pet that jumps onto its owner's shoulder, two a player). **Taming** and **Riding** work together with them: a shoulder pet must be an animal with **Taming**, and a pack animal is usually a mount. The whole story, with the Creator's **Wandering merchant** flow and the village job, is in [Villagers, traders and pets that carry things](villagers-and-traders.md).

## In Try it

[Try it](try-it.md#mobs) runs these goals about right: **Wander**, **Look at player**, **Look around**, **Tempted by items**, **Follow**, **Flee**, **Panic when hurt**, **Melee attack**, **Leap at target** and **Ranged attack** (a blow or a shot at you is a chip, "Would hit you for 3"), with hovering, flying through walls and swimming. A mob shooting at you raises its arms to aim and holds its items at its hands. Swooping, roosting, collecting, digging, bartering, playing dead, the dash, breeding, taming and riding are only in the game, and Try it says so once in **What happened**.

## Limits

- **Riding moves on the rider's game.** In Minecraft a ridden mob follows what the rider's client says, so steering, speed and jumping run the rider's copy of the mob. Server and player must have the same version of the mod. Launching, teleporting or knocking back a ridden mob may be lost or jitter.
- **Update client and server together.** Each side reads the mob's definition itself, so a server with a newer jar than the player shows wrong skins, animations or steering. Held items, a variant's own model and the particles a mob gives off are drawn by the player's game, so they need the Fabric mod jar there too; the vanilla packs leave them out (`entities.client-needs-jar`).
- **The built-in renderer is a subset of GeckoLib** (see above), and drawing is checked in the game only, so report anything that looks wrong.
- **Some vanilla behaviours are out of reach.** A warden's senses, a frog's tongue, a piglin's brain and sculk reactions are the game's own code, not offered. Fetching, digging, bartering, playing dead, swooping, roosting, hovering, flying through walls and the dash are goals of MCSuperMods with vanilla's numbers, checked in the game by the tests.
- **Fish buckets are for swimmers only.** A mob that does not swim cannot be caught.
- **Held items need hand bones.** A mob without them can hold items but nothing is drawn; **Problems** warns. A mob summoned with `/summon` and data of its own gets no held items.
- **A crossbow uses the bow's pose** unless the mob has an `aim` animation.
- **Two animations in one tick.** With the built-in renderer, two animations triggered in the same tick play only the second.
- **Spawn caps are shared.** A custom creature counts against the same limit as vanilla animals (or monsters, or fish), so many of them thin the vanilla ones out.
- **Boss music only in the End**, and a boss bar only for players within range.
- **The base needs a restart** to change (see above).
- **Saddles use a vanilla tag.** A data pack that replaces `#minecraft:can_equip_saddle` outright stops custom mobs being saddled.
- **Traders, storage and shoulder pets have limits of their own**: reputation is the trader's own (no gossip), no hopper access, two small shoulder pets per player. They are listed under [Villagers, traders and pets that carry things](villagers-and-traders.md#limits).
- **A modpack with GeckoLib on one side only** can make automatic mobs behave differently on client and server: ship GeckoLib to both or to neither.

## The in-game check

Install the jar as in [Entities and models](entities-and-models.md#the-in-game-check) and, in a creative world, try what the mob has:

1. Spawn it with its egg. It looks like the preview, with the right variant, and idles and walks.
2. A pet: feed it the taming food until it is tame, right-click to make it sit, walk away and see it follow. Breed two tamed pets with the breeding food and see a baby at the baby size.
3. A mount: saddle it, right-click it and steer. Check the jump bar and, for a flyer, rising while you jump.
4. A shooter: stand in its sight and see it fire at the range you chose; the shoot animation plays once per shot.
5. A boss: summon it from its egg and look for the bar, the style and the sky.
6. A trader: use it with an empty hand and trade; a pack animal: use a chest on it and open it while sneaking; a shoulder pet: tame it and stand near it ([the checks](villagers-and-traders.md#the-in-game-check)).
7. A fish bucket: use a water bucket on the mob, look at the bucket's name, pour it out and see the same mob.
8. Habits: a hovering mob over a cliff, a phasing one charging through a wall, a swooping one at night, a roosting one under a ceiling by day, a collector given an item, a digger on its blocks, a barterer given its item, a mob playing dead after a hit, a dash at a full jump bar.

The sample project `fixtures/sample-creatures` has a full checklist for 26.3 and 26.4: [`fixtures/sample-creatures/README.md`](https://github.com/MEZTKING/MCSuperMods/blob/main/fixtures/sample-creatures/README.md).

## Troubleshooting

| Problem | What to do |
|---|---|
| **Problems** says a component needs the base "animal" | Set **Base** to **Animal** (or pick **Pet** or **Farm animal** under **Kind of mob**) and restart the game. |
| A wild pet will not breed | It must be tamed first; feed it its taming food. |
| Feeding a mob its taming food does nothing | Check the food is in **Taming food** and the mob's base is **Animal**. |
| The mob never shoots | Add the **Ranged attack** goal and tick **Shoots projectiles**. |
| The saddle does not go on | The mob needs **Can be ridden** with **Needs a saddle to steer**, and no data pack may replace the `can_equip_saddle` tag. |
| A variant shows the base skin | Check the variant's texture exists; **Problems** reports a missing one. |
| The mob is invisible with the built-in renderer | The built-in renderer draws nothing for a missing or broken model or animation file; the game log says which, once. |
| The export refuses a mob on a version without GeckoLib | The mob is set to **GeckoLib only**; choose **Automatic (GeckoLib when present)** or **Built-in renderer**. |
