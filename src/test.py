from game.assignments import create_game_state
from mechanics.dice.common_dice import classic_dice_shake, classic_dice_roll
from mechanics.dice.dice import use_dice

game_state = create_game_state(2)
current_player = "player-1"

dice_state = game_state["players"][current_player]["dice"]

mana = game_state["players"][current_player]["stats"]["Mana"]["value"]
mana["current"] = 80

print("\n--- SHAKE ---")
result = use_dice("shake", dice_state, game_state, current_player)

if isinstance(result, dict) and result.get("confirmation_required"):
    print("Confirmation required!")

    print("\n--- CONFIRM SHAKE ---")
    result = use_dice(
        "shake",
        dice_state,
        game_state,
        current_player,
        confirmed=True
    )