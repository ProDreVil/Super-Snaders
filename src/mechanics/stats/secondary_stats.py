from mechanics.stats.stats import get_stat_value, change_stat

def get_backtrack_generation(game_state, current_player, inflicted=False):
    generation = get_stat_value(game_state, current_player, "Backtrack Generation", 0)
    if inflicted:
        return 1 - generation
    return 1 + generation

def get_dice_cost_modifier(game_state, current_player):
    return 1 + get_stat_value(game_state, current_player, "Dice Cost", 0)

def apply_hoppies(game_state, current_player):
    hoppies = get_stat_value(game_state, current_player, "Hoppies")
    multiplier = get_stat_value(game_state, current_player, "Moves Multiplier")
    bonus_moves = hoppies * multiplier
    change_stat(game_state, current_player, "Moves", bonus_moves)
    return bonus_moves

def multiply_die_value_by_moves_multiplier(game_state, current_player, dice_value):
    multiplier = get_stat_value(game_state, current_player, "Moves Multiplier")
    return dice_value * multiplier

def get_potency_multiplier(game_state, current_player):
    potency = get_stat_value(game_state, current_player, "Potency", 0)
    return 1 + potency

def calculate_regeneration(game_state, current_player):
    stats = game_state["players"][current_player]["stats"]
    health = stats["Health"]["value"]
    mana = stats["Mana"]["value"]
    regeneration = get_stat_value(game_state, current_player, "Regeneration", 0)
    return { "health": health["maximum"] * regeneration, "mana": mana["maximum"] * regeneration }

def calculate_rejuvenation(game_state, current_player):
    return get_stat_value(game_state, current_player, "Rejuvenation", 0)

def apply_regeneration(game_state, current_player):
    from mechanics.stats.stats import replenish_mana, heal_health
    recovery = calculate_regeneration(game_state, current_player)
    heal_health(game_state, current_player, recovery["health"], source="regeneration")
    replenish_mana(game_state, current_player, recovery["mana"], source="regeneration")
    return recovery

def apply_rejuvenation(game_state, current_player):
    from mechanics.stats.stats import heal_health
    amount = calculate_rejuvenation(game_state, current_player)
    return heal_health(game_state, current_player, amount, source="rejuvenation")