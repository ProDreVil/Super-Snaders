from utils.reader import load_stats

stats = load_stats()

for name, definition in stats.items():
    print(name, "->", definition["description"])