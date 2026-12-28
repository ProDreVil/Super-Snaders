from game.log import system_message
from utils.config import BOARD_TILES_MULTIPLIER

def create_board(player_count):
    board_size = player_count * BOARD_TILES_MULTIPLIER
    cols = 10
    rows = board_size // cols
    board = [
        list(range(row * cols + 1, (row + 1) * cols + 1))
        if row % 2 == 0
        else list(range((row + 1) * cols, row * cols, -1))
        for row in range(rows)
    ]
    system_message(f"Board size: {board_size} tiles.", "INFO")
    randomize_board(board_size)
    return board_size, board

def display_board(board):
    print("=" * 60)
    for row in reversed(board):
        print(" | ".join(f"{tile:3}" for tile in row))
    print("=" * 60)

def randomize_board(board_size):
    pass

def detect_position(position, movement, board_size):
    return min(position + movement, board_size)

def calculate_traversal_path(position, movement, board_size):
    destination = detect_position(position, movement, board_size)
    return list(range(position + 1, destination + 1))

def traverse_player(current_player, movement, game_state):
    player_state = game_state["players"][current_player]
    player_name = player_state["name"]
    old_position = player_state["position"]
    board_size = game_state["board_size"]
    path = calculate_traversal_path(old_position, movement, board_size)
    if not path:
        return {
            "path": [],
            "start": old_position,
            "destination": old_position,
            "won": old_position >= board_size
        }
    destination = path[-1]
    player_state["position"] = destination
    system_message(f"{player_name} traversed from tile {old_position} to tile {destination}.", "MOVEMENT")
    return {
        "path": path,
        "start": old_position,
        "destination": destination,
        "won": destination >= board_size
    }

def move_player(current_player, movement, game_state):
    player_state = game_state["players"][current_player]
    player_name = player_state["name"]
    old_position = player_state["position"]
    new_position = detect_position(old_position, movement, game_state["board_size"])
    player_state["position"] = new_position
    system_message(f"{player_name} is now at tile {new_position}/{game_state['board_size']}.", "POSITION")
    system_message(f"{player_name} moved from tile {old_position} to tile {new_position}.", "MOVEMENT")
    return new_position

def deploy_snakes():
    pass

def deploy_ladders():
    pass

def deploy_tiles():
    pass