from game.actions import input_players
from game.ai import bot_turn
from game.assignments import create_game_state
from game.board import create_board, display_board
from game.log import save_log, start_log, system_message
from game.logic import player_turn
from mechanics.stats.primary_stats import generate_economy
from mechanics.stats.secondary_stats import apply_hoppies, apply_regeneration, apply_rejuvenation
from mechanics.stats.stats import replenish_mana
from utils.config import MAX_ROUNDS

def start_game():
    start_log()
    system_message("New game started.")
    player_count = input_players()
    board_size, board = create_board(player_count)
    display_board(board)
    game_state = create_game_state(player_count)
    game_state["board_size"] = board_size
    game_loop(game_state)

def round_start(game_state):
    game_state["current_round"] += 1
    game_state["current_turn"] = 0
    current_round = game_state["current_round"]
    system_message(f"Round {current_round} started.", "ROUND")

def round_end(game_state):
    current_round = game_state["current_round"]
    system_message(f"Round {current_round} ended.", "ROUND")

def turn_start(current_player, game_state):
    game_state["current_turn"] += 1
    game_state["turn_tracker"] += 1
    player = game_state["players"][current_player]
    player_name = player["name"]
    if game_state["current_round"] > 1:
        generate_economy(game_state, current_player)
    apply_regeneration(game_state, current_player)
    bonus_moves = apply_hoppies(game_state, current_player)
    system_message(f"{player_name} gained {bonus_moves} Moves from Hoppies.", "MOVES")

def turn_end(current_player, game_state):
    apply_rejuvenation(game_state, current_player)
    replenish_mana(game_state, current_player)

def end_turn(current_player, game_state):
    player = game_state["players"][current_player]
    if player.get("alive", True):
        turn_end(current_player, game_state)
    turn_order = list(game_state["turn_order"].values())
    current_index = turn_order.index(current_player)
    next_player = None
    wrapped = False
    for offset in range(1, len(turn_order) + 1):
        next_index = (current_index + offset) % len(turn_order)
        candidate = turn_order[next_index]
        if current_index + offset >= len(turn_order):
            wrapped = True
        if game_state["players"][candidate].get("alive", True):
            next_player = candidate
            break
    if next_player is None:
        game_state["active_player"] = None
        system_message("All players have been eliminated.", "INFO")
        return None
    if wrapped:
        round_end(game_state)
        round_start(game_state)
    game_state["active_player"] = next_player
    turn_start(next_player, game_state)
    return next_player

def game_loop(game_state):
    while game_state["current_round"] < MAX_ROUNDS:
        turn_loop(game_state)
    system_message(f"Reached the temporary limit of {MAX_ROUNDS} rounds.", "INFO")

def turn_loop(game_state):
    round_start(game_state)
    for i in range(1, game_state["player_count"] + 1):
        current_player = game_state["turn_order"][i]
        turn_start(current_player, game_state)
        if current_player == "player-1": # Assuming player-1 is the human player
            player_turn(current_player, game_state)
        else:
            bot_turn(current_player, game_state)
        turn_end(current_player, game_state)
    round_end(game_state)

def end_game():
    system_message("Game ended.")
    save_log()
    print("\nTHIS IS THE END")