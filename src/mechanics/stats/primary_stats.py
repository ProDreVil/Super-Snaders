from mechanics.stats.stats import change_stat, players_stats
from utils.reader import load_stats, parse_stat_value

def generate_economy(game_state, current_player):
    player = game_state["players"][current_player]
    economy = player["stats"]["Economy"]["value"]
    change_stat(game_state, current_player, "Cash", economy, source="economy")
    
def update_experience_maximum(game_state, current_player):
    stats = players_stats(game_state, current_player)
    level = stats["Level"]["value"]
    experience = stats["Experience"]["value"]
    definition = load_stats()["Experience"]
    base_maximum = parse_stat_value(definition["initial_value"])["maximum"]
    experience["maximum"] = base_maximum + (10 * level)
    experience["current"] = min(experience["current"], experience["maximum"])

def gain_level(game_state, current_player, amount=1):
    change_stat(game_state, current_player, "Level", amount, source="level_up")
    update_experience_maximum(game_state, current_player)

def gain_experience(game_state, current_player, amount, source=None):
    from mechanics.stats.stats import change_stat
    stats = players_stats(game_state, current_player)
    experience = stats["Experience"]["value"]
    total = experience["current"] + amount
    while total >= experience["maximum"]:
        total -= experience["maximum"]
        gain_level(game_state, current_player)
    change_stat(game_state, current_player, "Experience", total - experience["current"], bypass_limits=True, source=source)