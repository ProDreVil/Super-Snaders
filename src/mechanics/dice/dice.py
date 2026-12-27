from game.log import system_message
from mechanics.dice.common_dice import *
from mechanics.stats.stats import spend_mana

def dice_roll(dice_state):
    return classic_dice_roll(dice_state)

def dice_states():
    pass

def use_dice(action, dice_state, game_state, current_player):
    actions = {"roll": classic_dice_roll, "shake": classic_dice_shake}
    if action not in actions:
        raise ValueError(f"Unknown dice action: {action}")
    cost = dice_state[f"{action}_cost"]
    reserve_mana = dice_state["roll_cost"] if action == "shake" else 0
    mana = game_state["players"][current_player]["stats"]["Mana"]["value"]
    if mana["current"] - cost < reserve_mana:
        print(f"Not enough Mana to {action} while retaining enough to roll.")
        return None
    if not spend_mana(game_state, current_player, cost, reserve_mana):
        return None
    system_message(f"{current_player} spent {cost} MP to {action} the {dice_state['name']}.", "DICE")
    result = actions[action](dice_state)
    system_message(f"{current_player}'s remaining Mana: {mana['current']}/{mana['maximum']} MP.", "DICE")
    return result

def dice_slots():
    pass

def dice_odds(dice_state):
    weights = dice_state["weights"]
    total_weight = sum(weights.values())
    if total_weight <= 0:
        raise ValueError("Total dice weight must be greater than zero.")
    return {face: weight / total_weight * 100 for face, weight in weights.items()}