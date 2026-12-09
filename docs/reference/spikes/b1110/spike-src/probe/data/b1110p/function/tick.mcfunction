scoreboard players operation #prev b1110p.var = #tick b1110p.var
scoreboard players add #tick b1110p.var 1
# The first tick a player is in the player list (no score yet, or not the tick before's).
execute as @a unless score @s b1110p.last = #prev b1110p.var run function b1110p:log {what:"seen_listed"}
scoreboard players operation @a b1110p.last = #tick b1110p.var
# Dead and alive again by the player's Health, not by deathCount or @e.
execute as @a[nbt={Health:0f}] unless score @s b1110p.dead matches 1 run function b1110p:seen/dead
execute as @a[scores={b1110p.dead=1},nbt=!{Health:0f}] run function b1110p:seen/alive
