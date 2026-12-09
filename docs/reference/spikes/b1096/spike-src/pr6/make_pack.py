"""B1096 throwaway (PR6): fixtures/sample-game-modes' vanilla data pack with its arena rules compiled
to functions by hand, as ADR 0144 D2 describes: one function per rule,
<ns>:msm_rules/run/<book path>/<hook>/<rule key>, listed in the hook's tag as an optional entry in
place of the bridge's signal function, which is removed. A copy of the exported zip; the fixture
is not touched.

python3 -I make_pack.py <exported zip> <out zip>
"""
import json
import sys
import zipfile

NS = "msm_sample_game_modes"
HOOKS = {
    # hook tag (under tags/function/msm_games/) -> (signal function removed, rule key, function lines)
    "area/arena/arena/entered": (
        "msm_rules/signal/area/arena/arena/entered",
        "join_red",
        ["team join msm_sample_game_modes.arena.red @s"],
    ),
    "timer/arena/round/ended": (
        "msm_rules/signal/timer/arena/round/ended",
        "round_point",
        ["scoreboard players add @a msm_sample_game_modes.arena.points 1"],
    ),
    "one_block/one_block/magic_block/broken": (
        "msm_rules/signal/one_block/one_block/magic_block/broken/2",
        "phase_two",
        # the one block's phase index is 1 in its second phase (the signal function's own test)
        ['execute if score #one_block.magic_block.phase msm_sample_game_modes.msm_one_block matches 1 run tellraw @a "Underground at last!"'],
    ),
}

src, out = sys.argv[1], sys.argv[2]
removed = {f"data/{NS}/function/{sig}.mcfunction" for sig, _, _ in HOOKS.values()}
tags = {f"data/{NS}/tags/function/msm_games/{hook}.json": hook for hook in HOOKS}
with zipfile.ZipFile(src) as zin, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zout:
    for info in zin.infolist():
        if info.filename in removed:
            continue
        data = zin.read(info.filename)
        if info.filename in tags:
            hook = tags[info.filename]
            _, key, _ = HOOKS[hook]
            run = f"{NS}:msm_rules/run/arena_rules/{hook}/{key}"
            data = (json.dumps({"values": [{"id": run, "required": False}]}, indent=2, sort_keys=True) + "\n").encode()
        zout.writestr(info, data)
    for hook, (_, key, lines) in HOOKS.items():
        zout.writestr(f"data/{NS}/function/msm_rules/run/arena_rules/{hook}/{key}.mcfunction", "\n".join(lines) + "\n")
print(out)
