# The dev request run_function (ADR 0145 D11, B1122): a build function's first part, as a building's (ADR 0145 A3):
# it places at the spot, leaves a marker there and schedules the next part one tick later.
setblock ~ ~ ~ minecraft:gold_block
summon minecraft:marker ~ ~ ~ {Tags:["msm_b1122_spot"]}
schedule function msm_test:build/dev_spot/part_2 1t append
