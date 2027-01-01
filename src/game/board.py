from game.log import system_message
from mechanics.stats.primary_stats import gain_experience
from mechanics.stats.stats import apply_damage, change_stat
from utils.config import BOARD_TILES_MULTIPLIER, BOARD_COLS

def create_board(player_count):
    board_size = player_count * BOARD_TILES_MULTIPLIER
    cols = BOARD_COLS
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
    player = game_state["players"][current_player]
    if player.get("alive", True) is False:
        return {
            "path": [],
            "backtrack_path": [],
            "steps": [],
            "backtrack_steps": [],
            "start": player["position"],
            "destination": player["position"],
            "interrupted": True,
            "dead": True,
            "won": False
        }
    player_name = player["name"]
    start = player["position"]
    board_size = game_state["board_size"]
    path = []
    backtrack_path = []
    steps = []
    backtrack_steps = []
    interrupted = False
    dead = False
    life_lost = False
    events = game_state.setdefault("game_events", [])
    for tile in calculate_traversal_path(start, movement, board_size):
        player["position"] = tile
        path.append(tile)
        event_start = len(events)
        gain_experience(game_state, current_player, 1, source="tile_traversal")
        damage_result = apply_damage(game_state, current_player, 5, source="tile_traversal")
        tile_events = []
        for event in events[event_start:]:
            if event["type"] == "stat_change":
                event["traversal_tile"] = tile
                event["source"] = "tile_traversal"
                tile_events.append(event.copy())
        steps.append({
            "tile": tile,
            "stat_events": tile_events,
            "life_lost": damage_result["life_lost"],
            "dead": damage_result["dead"]
        })
        if damage_result["dead"]:
            dead = True
            interrupted = True
            break
        if damage_result["life_lost"]:
            life_lost = True
            interrupted = True
            backtrack_tiles = damage_result["backtrack_tiles"]
            backtrack_path = list(range(player["position"] - 1, player["position"] - backtrack_tiles - 1, -1))
            for backtrack_tile in backtrack_path:
                player["position"] = backtrack_tile
                event_start = len(events)
                gain_experience(game_state, current_player, 1, source="backtrack_traversal")
                tile_events = []
                for event in events[event_start:]:
                    if event["type"] == "stat_change":
                        event["backtrack_tile"] = backtrack_tile
                        tile_events.append(event.copy())
                backtrack_steps.append({"tile": backtrack_tile, "stat_events": tile_events})
            break
    destination = player["position"]
    system_message(f"{player_name} traversed from tile {start} to tile {destination}.", "MOVEMENT")
    return {
        "path": path,
        "backtrack_path": backtrack_path,
        "steps": steps,
        "backtrack_steps": backtrack_steps,
        "start": start,
        "destination": destination,
        "interrupted": interrupted,
        "life_lost": life_lost,
        "dead": dead,
        "won": destination >= board_size and not dead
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