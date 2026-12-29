from game.actions import execute_action, has_valid_actions, turn_action
from game.board import move_player
from game.log import system_message
from mechanics.stats.stats import replenish_mana, get_stat_value

def winner():
    pass

def death():
    pass

def round_start(game_state):
    current_round = game_state["current_turn"]
    system_message(f"Round {current_round} started.", "ROUND")

def round_end(game_state):
    current_round = game_state["current_turn"]
    system_message(f"Round {current_round} ended.", "ROUND")

def turn_start(current_player, game_state):
    player = game_state["players"][current_player]
    player_name = player["name"]
    stats = player["stats"]
    hoppies = get_stat_value(game_state, current_player, "Hoppies", 0)
    multiplier = get_stat_value(game_state, current_player, "Moves Multiplier", 1)
    bonus_moves = hoppies * multiplier
    if bonus_moves:
        stats["Moves"]["value"] += bonus_moves
    system_message(f"{player_name} gained {bonus_moves} Moves from Hoppies.", "MOVES")

def turn_end(current_player, game_state):
    replenish_mana(game_state, current_player)

def end_turn(current_player, game_state):
    turn_end(current_player, game_state)
    turn_order = list(game_state["turn_order"].values())
    current_index = turn_order.index(current_player)
    next_index = (current_index + 1) % len(turn_order)
    next_player = turn_order[next_index]
    if next_index == 0:
        round_end(game_state)
        game_state["current_turn"] += 1
        round_start(game_state)
    game_state["active_player"] = next_player
    turn_start(next_player, game_state)
    return next_player

def process_turn(current_player, game_state, action_selector, is_bot=False):
    player_state = game_state["players"][current_player]
    player_name = player_state["name"]
    board_size = game_state["board_size"]
    turn_type = " (Bot)" if is_bot else ""
    print(f"--- {player_name}'s Turn{turn_type} ---")
    system_message(f"{player_name} is at tile {player_state['position']}/{board_size}.", "POSITION")
    while True:
        if not has_valid_actions(current_player, game_state):
            system_message(f"{player_name} has no valid actions left. Turn skipped.", "ACTION")
            break
        choice = turn_action(current_player, game_state) if action_selector == turn_action else action_selector()
        result = execute_action(current_player, choice, game_state)
        if result["type"] == "move":
            move_player(current_player, result["distance"], game_state)
            break
        if result["type"] == "end_turn":
            return
        print(f"Position: {player_state['position']}/{board_size}")

def player_turn(current_player, game_state):
    process_turn(current_player, game_state, turn_action)

def fall_snake():
    pass

def climb_ladder():
    pass

def fight_players():
    pass