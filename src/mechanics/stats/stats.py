import random

from game.log import system_message
from utils.reader import load_stats, parse_stat_value

def players_stats(game_state, current_player):
    return game_state["players"][current_player]["stats"]

def clear_stat_events(game_state):
    game_state["stat_events"] = []

def initialize_stat(game_state, current_player, stat_name, stat_type):
    stats = players_stats(game_state, current_player)
    unlocked_stats = game_state["players"][current_player]["unlocked_stats"]
    if stat_name in stats:
        if stat_name not in unlocked_stats:
            unlocked_stats.append(stat_name)
        return stats[stat_name]
    definition = load_stats(stat_type)[stat_name]
    initial_value = definition["initial_value"]
    default_value = definition["default_value"]
    value = (
        parse_stat_value(initial_value)
        if initial_value is not None
        else 0
    )
    stats[stat_name] = {
        "value": value,
        "point_value": parse_stat_value(definition["point_value"]),
        "default_value": (
            parse_stat_value(default_value)
            if default_value is not None
            else None
        )
    }
    unlocked_stats.append(stat_name)
    return stats[stat_name]

def initialize_quick_access(game_state, current_player):
    player = game_state["players"][current_player]
    if "quick_access" in player:
        return
    stats = load_stats()
    eligible_stats = [
        name
        for name, definition in stats.items()
        if definition["category"] == "PRIMARY"
        and name not in ("Health", "Mana", "Experience")
        and name in player["unlocked_stats"]
    ]
    player["quick_access"] = random.sample(
        eligible_stats,
        min(4, len(eligible_stats))
    )

def get_stat_value(game_state, current_player, stat_name, neutral_value=0):
    stats = players_stats(game_state, current_player)
    return stats.get(stat_name, {}).get("value", neutral_value)

def change_stat(game_state, current_player, stat_name, amount, bypass_limits=False, source=None):
    stats = players_stats(game_state, current_player)
    if stat_name not in stats:
        raise KeyError(f"{stat_name} has not been initialized.")
    stat = stats[stat_name]
    value = stat["value"]
    if isinstance(value, dict):
        old_value = value["current"]
        new_value = old_value + amount
        if not bypass_limits:
            new_value = max(0, min(new_value, value["maximum"]))
        value["current"] = new_value
    else:
        old_value = value
        new_value = old_value + amount
        stat["value"] = new_value
    if old_value != new_value:
        event_data = {
            "player": current_player,
            "stat": stat_name,
            "old_value": old_value,
            "new_value": new_value
        }
        if source is not None:
            event_data["source"] = source
        game_state.setdefault("stat_events", []).append(event_data.copy())
        game_event_data = event_data.copy()
        if isinstance(value, dict):
            game_event_data["old_value"] = {
                "current": old_value,
                "maximum": value["maximum"]
            }
            game_event_data["new_value"] = value.copy()
        game_state.setdefault("game_events", []).append({
            "type": "stat_change",
            **game_event_data
        })
    return new_value

def upgrade_stat(game_state, current_player, stat_name, multiplier=1):
    stats = players_stats(game_state, current_player)
    if stat_name not in stats:
        raise KeyError(f"{stat_name} has not been initialized.")
    point_value = stats[stat_name]["point_value"]
    amount = point_value * multiplier
    return change_stat(game_state, current_player, stat_name, amount)

def replenish_mana(game_state, current_player):
    stats = players_stats(game_state, current_player)
    player_name = game_state["players"][current_player]["name"]
    mana = stats["Mana"]["value"]
    replenishment = stats["Replenishment"]["value"]
    total_mana = mana["current"] + replenishment
    overflow = max(0, total_mana - mana["maximum"])
    change_stat(game_state, current_player, "Mana", replenishment, source="turn_replenishment")
    if overflow > 0:
        mana_pv = stats["Mana"]["point_value"]
        cash_pv = stats["Cash"]["point_value"]
        cash_gain = overflow * mana_pv / cash_pv
        change_stat(game_state, current_player, "Cash", cash_gain, source="turn_replenishment")
        system_message(
            f"{player_name} converted {overflow} excess Mana into {cash_gain} Cash.",
            "REPLENISHMENT"
        )
    system_message(
        f"{player_name} replenished Mana: "
        f"{mana['current']}/{mana['maximum']} MP.",
        "REPLENISHMENT"
    )

def spend_mana(game_state, current_player, amount, reserve=0):
    stats = players_stats(game_state, current_player)
    mana = stats["Mana"]["value"]
    if mana["current"] - amount < reserve:
        return False
    change_stat(game_state, current_player, "Mana", -amount)
    return True

def is_dead(game_state, current_player):
    player = game_state["players"][current_player]
    stats = player["stats"]
    health = stats["Health"]["value"]["current"]
    lives = stats["Lives"]["value"]
    return player.get("alive", True) is False or (health <= 0 and lives <= 0)

def apply_damage(game_state, current_player, amount, source=None):
    return take_damage(game_state, current_player, amount, source)

def take_damage(game_state, current_player, amount, source=None):
    player = game_state["players"][current_player]
    stats = player["stats"]
    if player.get("alive", True) is False:
        return {"dead": True, "life_lost": False, "backtrack_tiles": 0}
    health = stats["Health"]["value"]
    change_stat(game_state, current_player, "Backtrack", amount)
    change_stat(game_state, current_player, "Health", -amount)
    if health["current"] > 0:
        return {"dead": False, "life_lost": False, "backtrack_tiles": 0}
    if stats["Lives"]["value"] <= 0:
        player["alive"] = False
        return {"dead": True, "life_lost": False, "backtrack_tiles": 0}
    change_stat(game_state, current_player, "Lives", -1)
    change_stat(
        game_state,
        current_player,
        "Health",
        health["maximum"] - health["current"]
    )
    backtrack = stats["Backtrack"]["value"]
    available_tiles = max(0, player["position"] - 1)
    backtrack_tiles = min(int(backtrack // 10), available_tiles)
    change_stat(game_state, current_player, "Backtrack", -(backtrack_tiles * 10))
    return {
        "dead": False,
        "life_lost": True,
        "backtrack_tiles": backtrack_tiles
    }