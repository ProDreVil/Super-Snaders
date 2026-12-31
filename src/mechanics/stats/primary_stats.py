from mechanics.stats.stats import change_stat, players_stats

def generate_economy(game_state, current_player):
    player = game_state["players"][current_player]
    economy = player["stats"]["Economy"]["value"]
    change_stat(game_state, current_player, "Cash", economy)

def update_experience_maximum(game_state, current_player):
    stats = players_stats(game_state, current_player)
    level = stats["Level"]["value"]
    experience = stats["Experience"]["value"]
    experience["maximum"] = 100 + (10 * level)
    experience["current"] = min(experience["current"], experience["maximum"])

def gain_level(game_state, current_player, amount=1):
    change_stat(game_state, current_player, "Level", amount)
    update_experience_maximum(game_state, current_player)

def gain_experience(game_state, current_player, amount):
    from mechanics.stats.stats import change_stat
    stats = players_stats(game_state, current_player)
    experience = stats["Experience"]["value"]
    total = experience["current"] + amount
    while total >= experience["maximum"]:
        total -= experience["maximum"]
        gain_level(game_state, current_player)
    change_stat(game_state, current_player, "Experience", total - experience["current"], bypass_limits=True)