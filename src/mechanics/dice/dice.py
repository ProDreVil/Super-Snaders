import random

from game.log import system_message
from mechanics.dice.common_dice import *
from mechanics.stats.secondary_stats import get_dice_cost_modifier
from mechanics.stats.stats import spend_mana, get_stat_value

def get_dice_cost(dice_state, game_state, current_player, action):
    base_cost = dice_state[f"{action}_cost"]
    modifier = get_dice_cost_modifier(game_state, current_player)
    return max(0, base_cost * modifier)

def dice_roll(dice_state):
    return classic_dice_roll(dice_state)

def apply_critical(game_state, current_player, dice_result):
    critical_chance = get_stat_value(game_state, current_player, "Critical Chance", 0)
    critical_multiplier = get_stat_value(game_state, current_player, "Critical Multiplier", 1)
    is_critical = random.random() < critical_chance
    if is_critical:
        final_result = dice_result * critical_multiplier
    else:
        final_result = dice_result
    return {
        "original": dice_result,
        "result": final_result,
        "critical": is_critical,
        "critical_multiplier": critical_multiplier if is_critical else 1
    }

def dice_states():
    pass

def use_dice(action, dice_state, game_state, current_player, confirmed=False):
    player_name = game_state["players"][current_player]["name"]
    actions = {"roll": classic_dice_roll, "shake": classic_dice_shake}
    if action not in actions:
        raise ValueError(f"Unknown dice action: {action}")
    cost = get_dice_cost(dice_state, game_state, current_player, action)
    roll_cost = get_dice_cost(dice_state, game_state, current_player, "roll")
    mana = game_state["players"][current_player]["stats"]["Mana"]["value"]
    if mana["current"] < cost:
        print(f"Not enough Mana to {action}.")
        return None
    if action == "shake" and mana["current"] - cost < roll_cost and not confirmed:
        return {"confirmation_required": True}
    if not spend_mana(game_state, current_player, cost):
        return None
    system_message(f"{player_name} spent {cost} MP to {action} the {dice_state['name']}.", "DICE")
    result = actions[action](dice_state)
    if action == "roll":
        dice_state["original_roll"] = result
        dice_state["critical"] = False
        dice_state["critical_multiplier"] = 1
        critical_result = apply_critical(
            game_state,
            current_player,
            result
        )
        dice_state["original_roll"] = result
        dice_state["last_roll"] = critical_result["result"]
        dice_state["critical"] = critical_result["critical"]
        dice_state["critical_multiplier"] = critical_result["critical_multiplier"]
        game_state.setdefault("game_events", []).append({
            "type": "dice_result",
            "player": current_player,
            "result": critical_result["result"],
            "original_result": critical_result["original"],
            "critical": critical_result["critical"],
            "critical_multiplier": critical_result["critical_multiplier"],
            "die": dice_state["name"]
        })
    system_message(f"{player_name}'s remaining Mana: {mana['current']}/{mana['maximum']} MP.", "DICE")
    return result

def dice_slots():
    pass

def dice_odds(dice_state):
    weights = dice_state["weights"]
    total_weight = sum(weights.values())
    if total_weight <= 0:
        raise ValueError("Total dice weight must be greater than zero.")
    return {face: weight / total_weight * 100 for face, weight in weights.items()}