from mechanics.stats.stats import get_stat_value, change_stat

def apply_hoppies(game_state, current_player):
    hoppies = get_stat_value(game_state, current_player, "Hoppies")
    multiplier = get_stat_value(game_state, current_player, "Moves Multiplier")
    bonus_moves = hoppies * multiplier
    change_stat(game_state, current_player, "Moves", bonus_moves)
    return bonus_moves

def multiply_die_value_by_moves_multiplier(game_state, current_player, dice_value):
    multiplier = get_stat_value(game_state, current_player, "Moves Multiplier")
    print("MULTIPLIER:", get_stat_value(
    game_state, current_player, "Moves Multiplier"
))
    return dice_value * multiplier