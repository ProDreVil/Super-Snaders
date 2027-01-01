import math
from flask import Flask, render_template
from flask import send_from_directory
from flask import jsonify, request
from pathlib import Path

from game.assignments import create_game_state
from game.board import create_board, traverse_player
from game.logic import clear_game_events
from game.progression import turn_start, round_start, end_turn
from mechanics.dice.dice import use_dice, get_dice_cost
from mechanics.stats.secondary_stats import multiply_die_value_by_moves_multiplier
from mechanics.stats.stats import change_stat, clear_stat_events
from utils.reader import load_stats, process_description

app = Flask(__name__, template_folder="../web/templates", static_folder="../web/static")

PLAYER_COUNT = 2

def reset_game_state():
    global game_state
    game_state = create_game_state(PLAYER_COUNT)
    game_state["current_turn"] = 1
    current_player = game_state["turn_order"][1]
    game_state["active_player"] = current_player
    round_start(game_state)
    turn_start(current_player, game_state)
    clear_game_events(game_state)
    board_size, board = create_board(PLAYER_COUNT)
    game_state["board_size"] = board_size
    game_state["board"] = board

@app.route("/api/game/status")
def api_game_status():
    return jsonify({
        "active_player": game_state["active_player"],
        "current_turn": game_state["current_turn"],
        "turn_order": game_state["turn_order"],
        "players": {
            player_id: {
                "name": player["name"],
                "position": player["position"],
                "stats": player["stats"],
                "unlocked_stats": player["unlocked_stats"],
                "quick_access": player["quick_access"],
                "move_counter": player["move_counter"],
            }
            for player_id, player in game_state["players"].items()
        }
    })

@app.route("/api/stats/definitions")
def api_stats_definitions():
    definitions = load_stats()

    active_player = game_state["players"][game_state["active_player"]]
    player_stats = active_player["stats"]

    for definition in definitions.values():
        definition["description_data"] = process_description(definition["description_data"], player_stats)
    return jsonify(definitions)

@app.route("/api/stats/quick-access", methods=["POST"])
def api_update_quick_access():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data"}), 400

    stat_name = data.get("stat")
    current_player = game_state["active_player"]
    player = game_state["players"][current_player]

    if stat_name not in player["unlocked_stats"]:
        return jsonify({"error": "Stat is not unlocked"}), 400

    if stat_name in ("Health", "Mana", "Experience"):
        return jsonify({"error": "Resources cannot be moved"}), 400

    quick_access = player["quick_access"]

    if stat_name in quick_access:
        quick_access.remove(stat_name)
    else:
        if len(quick_access) >= 6:
            return jsonify({"error": "Quick Access is full"}), 400

        quick_access.append(stat_name)

    return jsonify({
        "quick_access": quick_access,
        "unlocked_stats": player["unlocked_stats"]
    })

reset_game_state()

@app.route("/")
def index():
    reset_game_state()

    return render_template(
        "index.html",
        board=game_state["board"],
        board_size=game_state["board_size"]
    )

ASSET_FOLDER = Path(__file__).resolve().parent.parent / "assets"

@app.route("/assets/<path:filename>")
def serve_assets(filename):
    return send_from_directory(ASSET_FOLDER, filename)

@app.route("/api/traverse", methods=["POST"])
def api_traverse():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data"}), 400

    player = data.get("player")
    movement = data.get("movement")

    if player not in game_state["players"]:
        return jsonify({"error": "Invalid player"}), 400

    if not isinstance(movement, int) or isinstance(movement, bool) or movement < 0:
        return jsonify({"error": "Invalid movement"}), 400

    result = traverse_player(player, movement, game_state)

    return jsonify(result)

@app.route("/api/dice/status")
def api_dice_status():
    current_player = game_state["active_player"]
    player = game_state["players"][current_player]
    dice = player["dice"]
    mana = player["stats"]["Mana"]["value"]
    shake_cost = get_dice_cost(dice, game_state, current_player, "shake")
    roll_cost = get_dice_cost(dice, game_state, current_player, "roll")
    return jsonify({
        "mana": mana["current"],
        "shake_cost": round(shake_cost),
        "roll_cost": round(roll_cost),
        "name": dice["name"],
        "face_images": dice["face_images"],
        "can_shake": mana["current"] >= shake_cost,
        "can_roll": mana["current"] >= roll_cost,
        "top_face": dice["top_face"],
        "odds": dice["odds"],
    })

@app.route("/api/dice", methods=["POST"])
def api_dice():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data"}), 400

    action = data.get("action")
    if action not in ("roll", "shake"):
        return jsonify({"error": "Invalid dice action"}), 400

    current_player = game_state["active_player"]
    player = game_state["players"][current_player]

    result = use_dice(
        action,
        player["dice"],
        game_state,
        current_player,
        data.get("confirmed", False)
    )

    if result is None:
        return jsonify({"error": "Dice action failed"}), 400

    if isinstance(result, dict) and result.get("confirmation_required"):
        return jsonify(result)

    clear_game_events(game_state)

    return jsonify({
        "result": result,
        "last_roll": player["dice"]["last_roll"]
    })

@app.route("/api/go", methods=["POST"])
def api_go():
    clear_stat_events(game_state)
    current_player = game_state["active_player"]
    player = game_state["players"][current_player]
    dice_state = player["dice"]

    dice_result = dice_state["last_roll"]

    if dice_result is None:
        return jsonify({"error": "Roll a die first"}), 400

    moves_gain = multiply_die_value_by_moves_multiplier(game_state, current_player, dice_result)
    change_stat(game_state, current_player, "Moves", moves_gain)

    moves = player["stats"]["Moves"]["value"]
    move_counter = math.floor(moves)

    change_stat(game_state, current_player, "Moves", -move_counter)

    result = traverse_player(current_player, move_counter, game_state)

    player["move_counter"] = (len(result["path"]) if result["interrupted"] else move_counter)

    refunded_moves = 0
    refund_event = None

    if result["life_lost"]:
        refunded_moves = move_counter - len(result["path"])
        
        if refunded_moves > 0:
            change_stat(
                game_state,
                current_player,
                "Moves",
                refunded_moves
            )

            if result["backtrack_path"]:
                refund_event = game_state["game_events"][-1].copy()
                game_state["game_events"][-1]["backtrack_refund"] = True

    events = game_state.setdefault("game_events", [])

    if result["path"]:
        events.append({
            "type": "movement",
            "player": current_player,
            "start": result["start"],
            "destination": (
                result["path"][-1]
                if result["interrupted"]
                else result["destination"]
            ),
            "path": result["path"],
            "steps": result["steps"],
            "won": False if result["interrupted"] else result["won"]
        })

    if result["backtrack_path"]:
        events.append({
            "type": "backtrack_movement",
            "player": current_player,
            "start": result["path"][-1],
            "destination": result["destination"],
            "path": result["backtrack_path"],
            "steps": result["backtrack_steps"],
            "refund_event": refund_event
        })

    player["move_counter"] = 0
    dice_state["last_roll"] = None

    next_player = None
    transition_cash = None

    cash_before = {
        player_id: player["stats"]["Cash"]["value"]
        for player_id, player in game_state["players"].items()
    }

    if not result["won"]:
        next_player = end_turn(current_player, game_state)

        transition_cash = None

        if next_player is not None:
            old_cash = cash_before[next_player]
            new_cash = game_state["players"][next_player]["stats"]["Cash"]["value"]

            if old_cash != new_cash:
                transition_cash = {
                    "player": next_player,
                    "old_value": old_cash,
                    "new_value": new_cash
                }

    response = {
        **result,
        "player": current_player,
        "move_counter": move_counter,
        "remaining_moves": player["stats"]["Moves"]["value"],
        "next_player": next_player,
        "stat_events": game_state["stat_events"],
        "game_events": game_state["game_events"].copy(),
        "transition_cash": transition_cash,
    }

    clear_game_events(game_state)
    return jsonify(response)

@app.route("/api/skip", methods=["POST"])
def api_skip():
    clear_stat_events(game_state)
    current_player = game_state["active_player"]
    cash_before = {
        player_id: player["stats"]["Cash"]["value"]
        for player_id, player in game_state["players"].items()
    }
    next_player = end_turn(current_player, game_state)
    transition_cash = None

    if next_player is not None:
        old_cash = cash_before[next_player]
        new_cash = game_state["players"][next_player]["stats"]["Cash"]["value"]

        if old_cash != new_cash:
            transition_cash = {
                "player": next_player,
                "old_value": old_cash,
                "new_value": new_cash
            }

    response = {
        "skipped": True,
        "player": current_player,
        "next_player": next_player,
        "stat_events": game_state["stat_events"],
        "game_events": game_state["game_events"].copy(),
        "transition_cash": transition_cash,
    }

    clear_game_events(game_state)
    return jsonify(response)

if __name__ == "__main__":
    app.run(debug=True)