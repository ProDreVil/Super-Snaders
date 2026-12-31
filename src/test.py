from game.assignments import create_game_state
from mechanics.stats.stats import apply_damage

game = create_game_state(2)
player_id = game["player_list"][0]
player = game["players"][player_id]
stats = player["stats"]

# Prepare test values
stats["Health"]["value"]["current"] = 10
stats["Lives"]["value"] = 2
stats["Backtrack"]["value"] = 0
player["position"] = 10

result = apply_damage(game, player_id, 15)

print("Result:", result)
print("Health:", stats["Health"]["value"])
print("Lives:", stats["Lives"]["value"])
print("Backtrack:", stats["Backtrack"]["value"])

# Test final Life loss
stats["Health"]["value"]["current"] = 10

result = apply_damage(game, player_id, 15)

print("\nFinal Life Test:")
print("Result:", result)
print("Health:", stats["Health"]["value"])
print("Lives:", stats["Lives"]["value"])
print("Backtrack:", stats["Backtrack"]["value"])
print("Alive:", player.get("alive", True))

# Test death with zero Lives
result = apply_damage(game, player_id, 100)

print("\nDeath Test:")
print("Result:", result)
print("Health:", stats["Health"]["value"])
print("Lives:", stats["Lives"]["value"])
print("Alive:", player.get("alive", True))