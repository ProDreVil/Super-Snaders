from game.assignments import define_stats

stats = define_stats(["Player 1", "Player 2"])

print("Health:", stats["Player 1"]["Health"])
print("Lives:", stats["Player 1"]["Lives"])
print("Cash:", stats["Player 1"]["Cash"])