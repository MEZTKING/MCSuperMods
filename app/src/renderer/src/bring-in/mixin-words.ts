/**
 * What a mod's Mixins change, in words (ADR 0151 D10; B1250): the classes a Mixin's `@Mixin`
 * annotation names (read from the class file's annotation by B1238's `class-names.ts`, never its
 * code) as a sentence such as "Changes how zombies work".
 *
 * B1237's census (C9): 5,421 of 5,810 targets are Minecraft's classes by Mojang's names, about 1
 * in 15 is another mod's or a library's, and a target by number is rare. So one table of Mojang's
 * class names serves Fabric, Forge and NeoForge alike; a Mojang class the table does not know is
 * said by its own name split into words; another mod's class is "another mod or a library"; a
 * target by number is "a part of Minecraft". Pure: names in, sentences out.
 *
 * @packageDocumentation
 */

/**
 * Mojang's class names (the outer class's simple name) to the things they stand for, as
 * `Name=words` pairs split by `;`: words ending in `!` take "works" (one thing), the rest "work".
 * Only the classes players know by sight; every other class is said by its own name. Kept as one
 * text, which is smaller in the page's chunk than an object of the same pairs.
 */
const MOJANG_TABLE =
  'Entity=every thing in the world (mobs, players, dropped items);' +
  'LivingEntity=mobs and players;Mob=mobs;PathfinderMob=mobs finding their way;' +
  'Monster=monsters;Animal=animals;Player=players;ServerPlayer=players on the server;' +
  'LocalPlayer=the player on your own computer!;' +
  'AbstractClientPlayer=players as your computer sees them;Zombie=zombies;' +
  'ZombieVillager=zombie villagers;Husk=husks;Drowned=drowned;Skeleton=skeletons;' +
  'AbstractSkeleton=skeletons;Stray=strays;WitherSkeleton=wither skeletons;Creeper=creepers;' +
  'Spider=spiders;CaveSpider=cave spiders;EnderMan=endermen;Witch=witches;Slime=slimes;' +
  'MagmaCube=magma cubes;Blaze=blazes;Ghast=ghasts;Phantom=phantoms;Piglin=piglins;' +
  'PiglinBrute=piglin brutes;ZombifiedPiglin=zombified piglins;Hoglin=hoglins;' +
  'Guardian=guardians;ElderGuardian=elder guardians;Shulker=shulkers;Warden=the warden!;' +
  'EnderDragon=the ender dragon!;WitherBoss=the wither!;Villager=villagers;' +
  'AbstractVillager=villagers and wandering traders;WanderingTrader=wandering traders;' +
  'IronGolem=iron golems;SnowGolem=snow golems;Pillager=pillagers;Vindicator=vindicators;' +
  'Evoker=evokers;Ravager=ravagers;Pig=pigs;Cow=cows;Sheep=sheep;Chicken=chickens;' +
  'Rabbit=rabbits;AbstractHorse=horses, donkeys and mules;Horse=horses;Llama=llamas;' +
  'Wolf=wolves;Cat=cats;Fox=foxes;Bee=bees;Parrot=parrots;Turtle=turtles;Dolphin=dolphins;' +
  'Squid=squid;Axolotl=axolotls;Frog=frogs;Goat=goats;Allay=allays;Camel=camels;' +
  'Sniffer=sniffers;Armadillo=armadillos;Bat=bats;ItemEntity=dropped items;' +
  'ExperienceOrb=experience orbs;Boat=boats;AbstractBoat=boats;AbstractMinecart=minecarts;' +
  'Projectile=arrows and other things thrown or shot;AbstractArrow=arrows;' +
  'FishingHook=fishing hooks;PrimedTnt=lit TNT;FallingBlockEntity=falling blocks;' +
  'ArmorStand=armour stands;ItemFrame=item frames;Block=blocks;BlockBehaviour=blocks;' +
  'BlockStateBase=blocks in the world;BlockState=blocks in the world;' +
  'BlockEntity=blocks that hold things;CropBlock=crops;FarmBlock=farmland;' +
  'SaplingBlock=saplings;LeavesBlock=leaves;FireBlock=fire!;ChestBlock=chests;' +
  'ChestBlockEntity=chests;AbstractFurnaceBlockEntity=furnaces;HopperBlockEntity=hoppers;' +
  'PistonBaseBlock=pistons;RedStoneWireBlock=redstone dust!;BedBlock=beds;DoorBlock=doors;' +
  'LiquidBlock=water and lava;FlowingFluid=flowing water and lava;BeaconBlockEntity=beacons;' +
  'SpawnerBlockEntity=monster spawners;BaseSpawner=monster spawners;Item=items;' +
  'ItemStack=items;BlockItem=items that place blocks;BowItem=bows;CrossbowItem=crossbows;' +
  'TridentItem=tridents;ShieldItem=shields;FishingRodItem=fishing rods;BucketItem=buckets;' +
  'BoneMealItem=bone meal!;Enchantment=enchantments;EnchantmentHelper=enchantments;' +
  'PotionContents=potions;MobEffect=status effects;FoodData=hunger!;' +
  'Inventory=the player’s inventory!;Screen=screens;TitleScreen=the title screen!;' +
  'PauseScreen=the pause screen!;OptionsScreen=the settings screen!;ChatScreen=chat!;' +
  'ChatComponent=chat!;AbstractContainerScreen=screens of chests and other containers;' +
  'InventoryScreen=the inventory screen!;CreativeModeInventoryScreen=the creative inventory!;' +
  'AbstractContainerMenu=chests and other containers;CraftingMenu=crafting tables;' +
  'AnvilMenu=anvils;EnchantmentMenu=enchanting tables;' +
  'Gui=the on-screen display (health, hunger, the hotbar)!;' +
  'DebugScreenOverlay=the debug screen!;Minecraft=the game on your own computer!;' +
  'MinecraftServer=the server!;DedicatedServer=a dedicated server!;Level=the world!;' +
  'ServerLevel=the world on the server!;ClientLevel=the world on your own computer!;' +
  'LevelChunk=chunks of the world;ChunkMap=loading chunks!;ChunkGenerator=world generation!;' +
  'NoiseBasedChunkGenerator=world generation!;Biome=biomes;Explosion=explosions;' +
  'ServerExplosion=explosions;RecipeManager=recipes;LootTable=loot tables;Commands=commands;' +
  'GameRules=game rules;Raid=raids;GameRenderer=drawing the game!;' +
  'LevelRenderer=drawing the world!;EntityRenderDispatcher=drawing mobs and things!;' +
  'ItemRenderer=drawing items!;LightTexture=light!;FogRenderer=fog!;SoundEngine=sound!;' +
  'SoundManager=sound!;MusicManager=music!;KeyboardHandler=the keyboard!;' +
  'MouseHandler=the mouse!;Options=the settings;Window=the game’s window!;' +
  'Connection=the connection between players and servers!;' +
  'ServerGamePacketListenerImpl=how the server talks to players;' +
  'ClientPacketListener=how your computer talks to the server;' +
  'PlayerList=the list of players on a server!';

/** The table read once: a class's simple name to its words and whether they take "works". */
const MOJANG_CLASSES: ReadonlyMap<string, readonly [words: string, one: boolean]> = new Map(
  MOJANG_TABLE.split(';').map((pair) => {
    const [name = '', words = ''] = pair.split('=');
    const one = words.endsWith('!');
    return [name, [one ? words.slice(0, -1) : words, one]] as const;
  }),
);

/** Class name suffixes that say what an unknown Mojang class is. */
const SUFFIXES: readonly (readonly [suffix: string, words: (rest: string) => string])[] = [
  ['BlockEntity', (rest) => `Changes how ${rest} blocks work`],
  ['Block', (rest) => `Changes how ${rest} blocks work`],
  ['Item', (rest) => `Changes how ${rest} items work`],
  ['Screen', (rest) => `Changes the ${rest} screen`],
  ['Menu', (rest) => `Changes the ${rest} menu`],
  ['Renderer', (rest) => `Changes how ${rest} are drawn`],
  ['Model', (rest) => `Changes the shape of ${rest}`],
];

/** Whether a dotted class name is Minecraft's own (Mojang's packages). */
export function isMinecraftClass(name: string): boolean {
  return name.startsWith('net.minecraft.') || name.startsWith('com.mojang.');
}

/** Whether a class is named by number (`class_1234`): its name says nothing. */
export function isNumberedClass(name: string): boolean {
  return /(^|[.$])class_\d+($|\$)/.test(name);
}

/** A dotted class name's simple name, of the outer class (`a.b.Zombie$Goal` is `Zombie`). */
export function simpleClassName(name: string): string {
  const last = name.slice(name.lastIndexOf('.') + 1);
  const outer = last.split('$')[0] ?? last;
  return outer === '' ? last : outer;
}

/** A class's simple name split into lower-case words (`LivingEntity` is "living entity"). */
export function classNameWords(simple: string): string {
  const words = simple
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_$]+/g, ' ')
    .trim();
  return words === '' ? simple : words.toLowerCase();
}

/** What a Mixin target is: Minecraft's (known by name or not), another mod's, or numbered. */
export type MixinTargetKind = 'minecraft' | 'numbered' | 'other';

/** One target of a Mixin in words. */
export interface MixinTargetWords {
  /** The sentence ("Changes how zombies work"). */
  readonly sentence: string;
  readonly kind: MixinTargetKind;
  /** Whether the class is in MSM's table (not only its name in words). */
  readonly known: boolean;
}

/** A Mixin target (a dotted class name) in words. */
export function mixinTargetWords(target: string): MixinTargetWords {
  if (isNumberedClass(target)) {
    return { sentence: 'Changes a part of Minecraft', kind: 'numbered', known: false };
  }
  const simple = simpleClassName(target);
  if (!isMinecraftClass(target)) {
    return {
      sentence: `Changes how another mod or a library works (its ${classNameWords(simple)})`,
      kind: 'other',
      known: false,
    };
  }
  const thing = MOJANG_CLASSES.get(simple);
  if (thing !== undefined) {
    const [words, one] = thing;
    return {
      sentence: `Changes how ${words} ${one ? 'works' : 'work'}`,
      kind: 'minecraft',
      known: true,
    };
  }
  for (const [suffix, words] of SUFFIXES) {
    if (simple.length > suffix.length && simple.endsWith(suffix)) {
      const rest = classNameWords(simple.slice(0, -suffix.length));
      return { sentence: words(rest), kind: 'minecraft', known: false };
    }
  }
  return {
    sentence: `Changes Minecraft’s ${classNameWords(simple)}`,
    kind: 'minecraft',
    known: false,
  };
}

/**
 * The sentences of a list of Mixin targets, each once, in the order first named: several
 * Mixins on one class say it once.
 */
export function mixinSentences(targets: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const target of targets) {
    const { sentence } = mixinTargetWords(target);
    if (seen.has(sentence)) continue;
    seen.add(sentence);
    out.push(sentence);
  }
  return out;
}
