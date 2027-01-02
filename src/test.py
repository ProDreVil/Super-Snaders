
from pprint import pprint

from game.assignments import create_game_state

game_state = create_game_state(2)

for player_id in game_state["player_list"]:
    stats = game_state["players"][player_id]["stats"]

    print(f"\n===== {player_id} =====")

    for name in (
        "Critical Chance",
        "Critical Multiplier",
        "Converted Critical Multiplier",
    ):
        print(f"\n{name}:")
        pprint(stats.get(name, "MISSING"))

    print("\nCritical Chance overflow:")
    print(stats["Critical Chance"].get("overflow", "MISSING"))
