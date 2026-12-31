from game.log import system_message
from mechanics.dice.common_dice import *
from mechanics.stats.stats import spend_mana, get_stat_value

def get_dice_cost(dice_state, game_state, current_player, action):
    base_cost = dice_state[f"{action}_cost"]
    modifier = get_stat_value(game_state, current_player, "Dice Cost", 0)
    return max(0, base_cost * (1 + modifier))

def dice_roll(dice_state):
    return classic_dice_roll(dice_state)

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
        game_state.setdefault("game_events", []).append({
            "type": "dice_result",
            "player": current_player,
            "result": result,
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