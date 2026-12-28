from game.board import calculate_traversal_path, traverse_player

game_state = {
    "board_size": 100,
    "players": {
        "Player 1": {"position": 98}
    }
}

result = traverse_player("Player 1", 5, game_state)
print(result)
print(game_state["players"]["Player 1"]["position"])