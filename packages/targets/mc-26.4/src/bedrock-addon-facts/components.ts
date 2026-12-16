/**
 * Bedrock's block, item and entity components at the paired version, names only (ADR 0160 D4
 * and D6, plugin API 1.56.0 `BedrockComponentFacts`), read on 2026-12-16 by B1429 from the
 * forms of Microsoft's MIT `@minecraft/bedrock-schemas` 1.26.60 (`forms/block/components`,
 * `forms/item/item_components`, `forms/entity/entity_component_definitions`) in the shape B1426
 * recommended (BPQ3): blocks' and items' components with their value kinds, first-level fields
 * and values when there are at most twelve, entities' component names only, `minecraft:`
 * dropped, no ranges (the forms give almost none; ranges stay the `values` facts) and no
 * descriptions. The block and entity forms say 1.26.60; the item form says 1.26.50, so items'
 * shapes are "(verify at implementation)" for 1.26.60.
 *
 * Written compactly (space-separated words, expanded by `value` and `shape` when the facts load)
 * to keep main's bundle within B1429's share. The same file in every built-in target with
 * Bedrock add-on facts (the targets' test keeps it so). Loaded only through
 * `Target.loadBedrockAddonFacts`.
 */
import type {
  BedrockComponentFacts,
  BedrockComponentShape,
  BedrockComponentValueShape,
} from '@msm/plugin-api';

/** Space- or line-separated words, as a sorted list (each list here is written sorted). */
function words(text: string): string[] {
  return text.split(/\s+/).filter((word) => word !== '');
}

/** A value's shape: its kinds and, when it is one of a few, its values. */
function value(kinds: string, values?: string): BedrockComponentValueShape {
  return values === undefined
    ? { kinds: words(kinds) }
    : { kinds: words(kinds), values: words(values) };
}

/** A component's shape: its value and, for an object, its first-level fields. */
function shape(
  kinds: string,
  fields?: Record<string, BedrockComponentValueShape>,
  values?: string,
): BedrockComponentShape {
  const out: BedrockComponentShape = value(kinds, values);
  return fields === undefined ? out : { ...out, fields };
}

export const COMPONENTS: BedrockComponentFacts = {
  blocks: {
    block_entity: shape('object', {
      container: value('object'),
      dynamic_properties: value('boolean'),
    }),
    breathability: shape('object'),
    chest_obstruction: shape('object', {
      obstruction_rule: value('stringEnum', 'always never shape'),
    }),
    collision_box: shape('boolean objectArray', {
      origin: value('numberArray object'),
      size: value('numberArray object'),
    }),
    connection_rule: shape('object', {
      accepts_connections_from: value('stringEnum', 'all none only_fences'),
      enabled_directions: value('stringArray', 'east north south west'),
    }),
    crafting_table: shape('object', {
      crafting_tags: value('stringArray'),
      table_name: value('string'),
    }),
    destructible_by_explosion: shape('boolean object', { explosion_resistance: value('float') }),
    destructible_by_mining: shape('boolean object', {
      item_specific_speeds: value('objectArray'),
      seconds_to_destroy: value('float'),
    }),
    destruction_particles: shape('object', {
      particle_count: value('int'),
      texture: value('string'),
      tint_method: value(
        'string',
        'birch_foliage default_foliage dry_foliage evergreen_foliage grass none water',
      ),
    }),
    display_name: shape('string'),
    embedded_visual: shape('object', {
      geometry: value('object objectArray'),
      material_instances: value('objectArray'),
    }),
    enchantment_power_transmitter: shape('boolean'),
    entity_fall_on: shape('object', {
      min_fall_distance: value('float'),
      minimum_fall_distance: value('float'),
    }),
    flammable: shape('boolean object', {
      catch_chance_modifier: value('int'),
      destroy_chance_modifier: value('int'),
      lava_flammable: value('stringEnum', 'always never'),
    }),
    flower_pottable: shape('object'),
    friction: shape('number'),
    geometry: shape('object string', {
      bone_visibility: value('keyedBooleanCollection object'),
      culling: value('string'),
      culling_layer: value('string'),
      culling_shape: value('string'),
      identifier: value('string'),
      n_way_visual_rotation: value('object'),
      uv_lock: value('object'),
    }),
    instrument_sound: shape('object'),
    item_visual: shape('object', {
      geometry: value('object string'),
      material_instances: value('object'),
    }),
    jukebox_playlist_source: shape('object'),
    leashable: shape('object', { offset: value('numberArray object') }),
    light_dampening: shape('int'),
    light_emission: shape('int'),
    liquid_detection: shape('object', {
      can_contain_liquid: value('boolean'),
      detection_rules: value('objectArray'),
      liquid_type: value('string'),
      on_liquid_touches: value('minecraftEventTrigger'),
      stops_liquid_flowing_from_direction: value('stringArray'),
      use_liquid_clipping: value('boolean'),
    }),
    loot: shape('object'),
    map_color: shape('numberArray object string', {
      color: value('numberArray string'),
      tint_method: value(
        'string',
        'birch_foliage default_foliage dry_foliage evergreen_foliage grass none water',
      ),
    }),
    material_instances: shape('object'),
    movable: shape('object', {
      movement_type: value('stringEnum', 'immovable popped push push_pull'),
      sticky: value('stringEnum', 'none same'),
    }),
    neighbor_change: shape('object', {
      neighbor_directions: value('stringArray', 'all down east north south up west'),
    }),
    on_fall_on: shape('object'),
    on_interact: shape('object'),
    on_placed: shape('object'),
    on_player_destroyed: shape('object'),
    on_player_placing: shape('object'),
    on_step_off: shape('object'),
    on_step_on: shape('object'),
    placement_filter: shape('object', { conditions: value('objectArray') }),
    precipitation_interactions: shape('object', {
      precipitation_behavior: value(
        'stringEnum',
        'none obstruct_rain obstruct_rain_accumulate_snow snowlogging',
      ),
    }),
    queued_ticking: shape('object'),
    random_offset: shape('object', { x: value('object'), y: value('object'), z: value('object') }),
    random_ticking: shape('object'),
    redstone_conductivity: shape('object', {
      allows_wire_to_step_down: value('boolean'),
      redstone_conductor: value('boolean'),
    }),
    redstone_consumer: shape('object', {
      min_power: value('int'),
      propagates_power: value('boolean'),
    }),
    redstone_producer: shape('object', {
      connected_faces: value('stringEnum', 'down east north south up west'),
      power: value('int'),
      strongly_powered_face: value('string', 'down east north south up west'),
      transform_relative: value('boolean'),
    }),
    replaceable: shape('object'),
    selection_box: shape('boolean object', {
      origin: value('numberArray object'),
      size: value('numberArray object'),
    }),
    sound: shape('object', { sound: value('string') }),
    support: shape('object', { shape: value('stringEnum', 'fence stair') }),
    tags: shape('object'),
    tick: shape('object', { interval_range: value('numberArray'), looping: value('boolean') }),
    transformation: shape('object', {
      rotation: value('numberArray object'),
      rotation_pivot: value('object point3'),
      scale: value('numberArray object'),
      scale_pivot: value('object point3'),
      translation: value('numberArray object'),
    }),
    unit_cube: shape('object'),
    vibration_properties: shape('object', {
      dampen_vibrations: value('boolean'),
      occlude_vibrations: value('boolean'),
    }),
  },
  items: {
    allow_off_hand: shape('boolean object', { value: value('boolean') }),
    block_placer: shape('object', {
      aligned_placement: value('boolean'),
      block: value('string'),
      replace_block_item: value('boolean'),
      use_on: value('object objectArray string'),
    }),
    bundle_interaction: shape('object', { num_viewable_slots: value('int') }),
    can_destroy_in_creative: shape('boolean object', { value: value('boolean') }),
    compostable: shape('object', { composting_chance: value('int') }),
    cooldown: shape('object', {
      category: value('string'),
      duration: value('float'),
      type: value('string', 'attack use'),
    }),
    damage: shape('int object', { value: value('int') }),
    damage_absorption: shape('object', { absorbable_causes: value('stringArray') }),
    digger: shape('object', {
      destroy_speeds: value('objectArray'),
      use_efficiency: value('boolean'),
    }),
    display_name: shape('object', { value: value('string') }),
    durability: shape('object', { damage_chance: value('object'), max_durability: value('int') }),
    durability_sensor: shape('object', {
      durability_thresholds: value('objectArray'),
      sound_event: value('string'),
    }),
    dyeable: shape('object', { default_color: value('numberArray string') }),
    enchantable: shape('object', { slot: value('string'), value: value('int') }),
    entity_placer: shape('object', {
      dispense_on: value('object objectArray string'),
      entity: value('string'),
      use_on: value('object objectArray string'),
    }),
    fire_resistant: shape('object', { value: value('boolean') }),
    food: shape('object', {
      can_always_eat: value('boolean'),
      nutrition: value('int'),
      remove_effects: value('stringArray'),
      saturation_modifier: value('float'),
      using_converts_to: value('keyedStringCollection string'),
    }),
    fuel: shape('float object', { duration: value('float') }),
    glint: shape('boolean object', { value: value('boolean') }),
    hand_equipped: shape('boolean object', { value: value('boolean') }),
    hover_text_color: shape('object string', { value: value('string') }),
    icon: shape('object string', { textures: value('string') }),
    interact_button: shape('boolean string'),
    kinetic_weapon: shape('object', {
      creative_reach: value('object'),
      damage_conditions: value('object'),
      damage_modifier: value('float'),
      damage_multiplier: value('float'),
      delay: value('int'),
      dismount_conditions: value('object'),
      hitbox_margin: value('float'),
      knockback_conditions: value('object'),
      reach: value('object'),
    }),
    liquid_clipped: shape('boolean object', { value: value('boolean') }),
    max_stack_size: shape('int object', { value: value('int') }),
    piercing_weapon: shape('object', {
      creative_reach: value('object'),
      hitbox_margin: value('float'),
      reach: value('object'),
    }),
    projectile: shape('object', {
      minimum_critical_power: value('float'),
      projectile_entity: value('string'),
    }),
    rarity: shape('object string', { value: value('string') }),
    record: shape('object', {
      comparator_signal: value('int'),
      duration: value('float'),
      sound_event: value('string'),
    }),
    repairable: shape('object', { repair_items: value('object string') }),
    shooter: shape('object', {
      ammunition: value('objectArray'),
      charge_on_draw: value('boolean'),
      max_draw_duration: value('float'),
      scale_power_by_draw_duration: value('boolean'),
    }),
    should_despawn: shape('boolean object', { value: value('boolean') }),
    stacked_by_data: shape('boolean object', { value: value('boolean') }),
    storage_item: shape('object', {
      allow_nested_storage_items: value('boolean'),
      allowed_items: value('keyedStringCollection string'),
      banned_items: value('keyedStringCollection string'),
      max_slots: value('int'),
    }),
    storage_weight_limit: shape('object', { max_weight_limit: value('int') }),
    storage_weight_modifier: shape('object', { weight_in_storage_item: value('int') }),
    swing_duration: shape('object', { value: value('float') }),
    swing_sounds: shape('object', {
      attack_critical_hit: value('string'),
      attack_hit: value('string'),
      attack_miss: value('string'),
    }),
    tags: shape('object', { tags: value('stringArray') }),
    throwable: shape('object', {
      do_swing_animation: value('boolean'),
      launch_power_scale: value('float'),
      max_draw_duration: value('float'),
      max_launch_power: value('float'),
      min_draw_duration: value('float'),
      scale_power_by_draw_duration: value('boolean'),
    }),
    use_animation: shape('object string', { value: value('object') }),
    use_modifiers: shape('object', {
      emit_vibrations: value('boolean'),
      movement_modifier: value('float'),
      start_sound: value('string'),
      start_using: value('string', 'always if_first'),
      use_duration: value('float'),
    }),
    wearable: shape('object', {
      dispensable: value('boolean'),
      hides_player_location: value('boolean'),
      protection: value('int'),
      slot: value(
        'stringEnum',
        'slot.armor.body slot.armor.chest slot.armor.feet slot.armor.head slot.armor.legs slot.weapon.mainhand slot.weapon.offhand',
      ),
    }),
  },
  entities: words(`
    absorption addrider admire_item ageable air_drag_modifier ambient_sound_interval anger_level
    angry annotation.break_door annotation.open_door apply_knockback_rules area_attack attack
    attack_cooldown attack_damage balloon balloonable barter behavior.admire_item
    behavior.aquatic_charge_attack behavior.avoid_block behavior.avoid_mob_type behavior.barter
    behavior.beg behavior.break_door behavior.breed behavior.celebrate behavior.celebrate_survive
    behavior.charge_attack behavior.charge_held_item behavior.circle_around_anchor
    behavior.controlled_by_player behavior.croak behavior.defend_trusted_target
    behavior.defend_village_target behavior.delayed_attack behavior.dig behavior.door_interact
    behavior.dragonchargeplayer behavior.dragondeath behavior.dragonflaming
    behavior.dragonholdingpattern behavior.dragonlanding behavior.dragonscanning
    behavior.dragonstrafeplayer behavior.dragontakeoff behavior.drink_milk behavior.drink_potion
    behavior.drop_item_for behavior.eat_block behavior.eat_carried_item behavior.eat_mob
    behavior.emerge behavior.enderman_leave_block behavior.enderman_take_block behavior.equip_item
    behavior.explore_outskirts behavior.fertilize_farm_block behavior.find_cover
    behavior.find_mount behavior.find_underwater_treasure behavior.fire_at_target behavior.flee_sun
    behavior.float behavior.float_tempt behavior.float_wander behavior.follow_caravan
    behavior.follow_mob behavior.follow_owner behavior.follow_parent behavior.follow_target_captain
    behavior.follow_target_leader behavior.go_and_give_items_to_noteblock
    behavior.go_and_give_items_to_owner behavior.go_home behavior.guardian_attack
    behavior.harvest_farm_block behavior.hide behavior.hold_ground behavior.hover
    behavior.hurt_by_target behavior.inspect_bookshelf behavior.investigate_suspicious_location
    behavior.jump_around_target behavior.jump_to_block behavior.knockback_roar behavior.lay_down
    behavior.lay_egg behavior.leap_at_target behavior.look_at_entity behavior.look_at_player
    behavior.look_at_target behavior.look_at_trading_player behavior.make_love
    behavior.melee_attack behavior.melee_box_attack behavior.mingle behavior.mount_pathing
    behavior.move_around_target behavior.move_indoors behavior.move_outdoors
    behavior.move_through_village behavior.move_to_block behavior.move_to_land
    behavior.move_to_lava behavior.move_to_liquid behavior.move_to_poi
    behavior.move_to_random_block behavior.move_to_village behavior.move_to_water
    behavior.move_towards_dwelling_restriction behavior.move_towards_home_restriction
    behavior.move_towards_target behavior.nap behavior.nearest_attackable_target
    behavior.nearest_prioritized_attackable_target behavior.ocelot_sit_on_block
    behavior.ocelotattack behavior.offer_flower behavior.open_door behavior.owner_hurt_by_target
    behavior.owner_hurt_target behavior.panic behavior.pet_sleep_with_owner behavior.pickup_items
    behavior.place_block behavior.play behavior.play_dead behavior.player_ride_tamed
    behavior.raid_garden behavior.ram_attack behavior.random_breach behavior.random_fly
    behavior.random_hover behavior.random_look_around behavior.random_look_around_and_sit
    behavior.random_search_and_dig behavior.random_sitting behavior.random_stroll
    behavior.random_swim behavior.ranged_attack behavior.receive_love behavior.restrict_open_door
    behavior.restrict_sun behavior.rise_to_liquid_level behavior.roar behavior.roll
    behavior.run_around_like_crazy behavior.scared behavior.send_event behavior.share_items
    behavior.silverfish_merge_with_stone behavior.silverfish_wake_up_friends
    behavior.skeleton_horse_trap behavior.sleep behavior.slime_attack behavior.slime_float
    behavior.slime_keep_on_jumping behavior.slime_random_direction behavior.snacking
    behavior.sneeze behavior.sniff behavior.sonic_boom behavior.squid_dive behavior.squid_flee
    behavior.squid_idle behavior.squid_move_away_from_ground behavior.squid_out_of_water
    behavior.stalk_and_pounce_on_target behavior.stay_near_noteblock behavior.stay_while_sitting
    behavior.stomp_attack behavior.stomp_turtle_egg behavior.stroll_towards_village
    behavior.summon_entity behavior.swell behavior.swim_idle behavior.swim_up_for_breath
    behavior.swim_wander behavior.swim_with_entity behavior.swoop_attack behavior.take_block
    behavior.take_flower behavior.target_when_pushed behavior.teleport_to_owner behavior.tempt
    behavior.timer_flag_1 behavior.timer_flag_2 behavior.timer_flag_3 behavior.trade_interest
    behavior.trade_with_player behavior.transport_items behavior.use_kinetic_weapon
    behavior.vex_copy_owner_target behavior.vex_random_move behavior.wither_random_attack_pos_goal
    behavior.wither_target_highest_damage behavior.work behavior.work_composter block_climber
    block_movement_slowdown_immunity block_sensor body_rotation_always_follows_head
    body_rotation_blocked boostable boss bounciness break_blocks breathable breedable bribeable
    bucketable buoyant burns_in_daylight can_climb can_fly can_join_raid can_power_jump
    can_stand_on_brittle_ice can_stand_on_powder_snow cannot_be_attacked celebrate_hunt
    collision_box color color2 combat_regeneration conditional_bandwidth_optimization
    custom_hit_test damage_over_time damage_sensor dash dash_action default_look_angle despawn
    dimension_bound drying_out_timer dweller economy_trade_table
    entity_armor_equipment_slot_mapping entity_sensor environment_sensor equip_item equipment
    equippable exhaustion_values experience_reward explode fire_immune floats_in_liquid flocking
    flying_speed follow_range free_camera_controlled freezing_immune freezing_vulnerable
    friction_modifier game_event_movement_tracking genetics giveable ground_offset group_size
    grows_crop healable health heartbeat hide home horse.jump_strength hurt_on_condition
    ignore_cannot_be_attacked input_air_controlled input_ground_controlled inside_block_notifier
    insomnia instant_despawn interact inventory is_baby is_charged is_chested is_collidable
    is_dyeable is_hidden_when_invisible is_ignited is_illager_captain is_pregnant is_saddled
    is_shaking is_sheared is_stackable is_stunned is_tamed item_controllable item_hopper
    jump.dynamic jump.static knockback_resistance lava_movement leashable leashable_to looked_at
    loot luck managed_wandering_trader mark_variant memory_behavior.flee_threat
    memory_behavior.follow_target memory_sensor.game_event memory_sensor.in_range_of_entity
    mob_effect mob_effect_immunity movement movement.amphibious movement.basic movement.dolphin
    movement.fly movement.generic movement.glide movement.hover movement.jump movement.skip
    movement.sway movement_sound_distance_offset nameable navigation.climb navigation.float
    navigation.fly navigation.generic navigation.hover navigation.swim navigation.walk
    not_pickable_from_inside npc offspring on_death on_equipment_changed on_friendly_anger on_hurt
    on_hurt_by_player on_ignite on_start_landing on_start_takeoff on_target_acquired
    on_target_escape on_wake_with_owner out_of_control peek persistent physics player.exhaustion
    player.experience player.hunger player.level player.saturation preferred_path projectile
    push_through pushable pushable_by_block pushable_by_entity raid_trigger rail_movement
    rail_sensor ravager_blocked reflect_projectiles renders_when_invisible rideable
    rotation_axis_aligned rotation_locked_to_vehicle scale scale_by_age scheduler shareables
    shooter sittable skin_id sound_volume spawn_egg_interaction spawn_entity spawn_on_death
    spell_effects strength suspect_tracking tameable tamemount target_nearby_sensor teleport
    tick_world timer trade_resupply trade_table trail transformation transient trust trusting
    type_family underwater_mount_breathing underwater_movement uses_legacy_ambient_sounds
    uses_legacy_friction uses_uniform_air_drag variable_max_auto_step variant
    vertical_movement_action vibration_damper vibration_listener walk_animation_speed wants_jockey
    water_movement wither_target_highest_damage
  `),
};
