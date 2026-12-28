from flask import Flask, render_template
from flask import send_from_directory
from flask import jsonify, request
from pathlib import Path

from game.assignments import create_game_state
from game.board import create_board, traverse_player

app = Flask(__name__, template_folder="../web/templates", static_folder="../web/static")

PLAYER_COUNT = 2

game_state = create_game_state(PLAYER_COUNT)

board_size, board = create_board(PLAYER_COUNT)
game_state["board_size"] = board_size
game_state["board"] = board

@app.route("/")
def index():
    return render_template("index.html")

ASSET_FOLDER = Path(__file__).resolve().parent.parent / "assets"

@app.route("/assets/<path:filename>")
def serve_assets(filename):
    return send_from_directory(ASSET_FOLDER, filename)

@app.route("/api/traverse", methods=["POST"])
def api_traverse():
    data = request.get_json()

    player = data.get("player")
    movement = data.get("movement")

    if player not in game_state["players"]:
        return jsonify({"error": "Invalid player"}), 400

    if not isinstance(movement, int) or isinstance(movement, bool) or movement < 0:
        return jsonify({"error": "Invalid movement"}), 400

    result = traverse_player(player, movement, game_state)

    return jsonify(result)

if __name__ == "__main__":
    app.run(debug=True)