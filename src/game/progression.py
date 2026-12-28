from game.actions import input_players
from game.ai import bot_turn
from game.assignments import create_game_state
from game.board import create_board, display_board
from game.log import save_log, start_log, system_message
from game.logic import (player_turn, turn_start, turn_end, round_start, round_end)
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

def game_loop(game_state):
    while game_state["current_turn"] < MAX_ROUNDS:
        turn_loop(game_state)
    system_message(f"Reached the temporary limit of {MAX_ROUNDS} rounds.", "INFO")

def turn_loop(game_state):
    game_state["current_turn"] += 1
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