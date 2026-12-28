from game.assignments import create_game_state
from game.logic import turn_start, turn_end, round_start, round_end

game_state = create_game_state(2)

# Give both players reduced Mana
for player in game_state["player_list"]:
    mana = game_state["players"][player]["stats"]["Mana"]["value"]
    mana["current"] = 50

# ROUND START
game_state["current_turn"] = 1
round_start(game_state)

# PLAYER 1 TURN
turn_start("player-1", game_state)

print("Player 1 Mana before Turn End:",
      game_state["players"]["player-1"]["stats"]["Mana"]["value"]["current"])

turn_end("player-1", game_state)

# PLAYER 2 TURN
turn_start("player-2", game_state)

print("Player 2 Mana before Turn End:",
      game_state["players"]["player-2"]["stats"]["Mana"]["value"]["current"])

turn_end("player-2", game_state)