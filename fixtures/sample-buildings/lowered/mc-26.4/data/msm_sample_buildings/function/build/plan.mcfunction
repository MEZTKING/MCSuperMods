# msm:building {"id":"msm_sample_buildings:plan","origin":[5,0,4],"parts":1,"size":[11,7,8]}
# Places the building msm_sample_buildings:plan, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-5 ~-4 ~5 ~3
place template msm_sample_buildings:plan/piece_0_0_0 ~-5 ~ ~-4
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+plan+T0+S2"]}
schedule function msm_sample_buildings:build/plan/part_2 1t append
