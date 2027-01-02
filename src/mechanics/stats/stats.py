import random

from game.log import system_message
from utils.reader import load_stats, parse_stat_value

def players_stats(game_state, current_player):
    return game_state["players"][current_player]["stats"]

def clear_stat_events(game_state):
    game_state["stat_events"] = []

def get_stat_value(game_state, current_player, stat_name, neutral_value=0):
    stats = players_stats(game_state, current_player)
    return stats.get(stat_name, {}).get("value", neutral_value)

def get_critical_overflow_conversion(game_state, current_player):
    stats = players_stats(game_state, current_player)
    if "Critical Overflow Conversion" not in stats:
        initialize_stat(game_state, current_player, "Critical Overflow Conversion", "UNLISTED", unlock=False)
    return get_stat_value(game_state, current_player, "Critical Overflow Conversion")

def apply_stat_overflow(stat, new_value):
    maximum = stat.get("maximum_value")
    if maximum is None or new_value <= maximum:
        return new_value, 0
    overflow = new_value - maximum
    stat["overflow"] += overflow
    return maximum, overflow

def handle_critical_chance_overflow(game_state, current_player, overflow):
    if overflow <= 0:
        return
    stats = players_stats(game_state, current_player)
    if "Critical Multiplier" not in stats:
        initialize_stat(game_state, current_player, "Critical Multiplier", "PRIMARY")
    if "Converted Critical Multiplier" not in stats:
        initialize_stat(game_state, current_player, "Converted Critical Multiplier", "UNLISTED", unlock=False)
    conversion = get_critical_overflow_conversion(game_state, current_player)
    bonus = overflow * 100 * conversion
    change_stat(game_state, current_player, "Converted Critical Multiplier", bonus, source="critical_chance_overflow")
    change_stat(game_state, current_player, "Critical Multiplier", bonus, source="critical_chance_overflow")

def initialize_stat(game_state, current_player, stat_name, stat_type, unlock=True):
    stats = players_stats(game_state, current_player)
    unlocked_stats = game_state["players"][current_player]["unlocked_stats"]
    if stat_name in stats:
        if unlock and stat_name not in unlocked_stats:
            unlocked_stats.append(stat_name)
        return stats[stat_name]
    definition = load_stats(stat_type)[stat_name]
    initial_value = definition["initial_value"]
    default_value = definition["default_value"]
    maximum_value = definition["maximum_value"]
    value = (
        parse_stat_value(initial_value)
        if initial_value is not None
        else parse_stat_value(default_value)
        if default_value is not None
        else 0
    )
    stats[stat_name] = {
        "value": value,
        "point_value": parse_stat_value(definition["point_value"]),
        "default_value": (
            parse_stat_value(default_value)
            if default_value is not None else None
        ),
        "maximum_value": (
            parse_stat_value(maximum_value)
            if maximum_value is not None else None
        ),
        "overflow": 0
    }
    if not isinstance(value, dict):
        value, overflow = apply_stat_overflow(stats[stat_name], value)
        stats[stat_name]["value"] = value
        if stat_name == "Critical Chance":
            handle_critical_chance_overflow(game_state, current_player, overflow)
    if unlock:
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
    player["quick_access"] = random.sample(eligible_stats, min(4, len(eligible_stats)))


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
        new_value = round(old_value + amount, 10)
        overflow = 0
        if not bypass_limits:
            new_value, overflow = apply_stat_overflow(stat, new_value)
        new_value = round(new_value, 10)
        stat["value"] = new_value
        if stat_name == "Critical Chance":
            handle_critical_chance_overflow(game_state, current_player, overflow)
    if old_value != new_value:
        event_data = {
            "player": current_player,
            "stat": stat_name,
            "old_value": old_value,
            "new_value": new_value
        }
        if source is not None:
            event_data["source"] = source
        game_event_data = event_data.copy()
        if isinstance(value, dict):
            game_event_data["old_value"] = {
                "current": old_value,
                "maximum": value["maximum"]
            }
            game_event_data["new_value"] = value.copy()
        game_state.setdefault("stat_events", []).append(event_data.copy())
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

def heal_health(game_state, current_player, amount, source=None):
    from mechanics.stats.secondary_stats import get_potency_multiplier
    stats = players_stats(game_state, current_player)
    amount *= get_potency_multiplier(game_state, current_player)
    health = stats["Health"]["value"]
    overflow = max(0, health["current"] + amount - health["maximum"])
    change_stat(game_state, current_player, "Health", amount, source=source)
    if overflow > 0 and source == "rejuvenation":
        health_pv = stats["Health"]["point_value"]
        cash_pv = stats["Cash"]["point_value"]
        cash_gain = overflow * health_pv / cash_pv
        change_stat(game_state, current_player, "Cash", cash_gain, source=source)
    return amount

def replenish_mana(game_state, current_player, amount=None, source="replenishment"):
    from mechanics.stats.secondary_stats import get_potency_multiplier
    stats = players_stats(game_state, current_player)
    player_name = game_state["players"][current_player]["name"]
    if amount is None:
        amount = stats["Replenishment"]["value"]
    amount *= get_potency_multiplier(game_state, current_player)
    mana = stats["Mana"]["value"]
    overflow = max(0, mana["current"] + amount - mana["maximum"])
    change_stat(game_state, current_player, "Mana", amount, source=source)
    if overflow > 0:
        mana_pv = stats["Mana"]["point_value"]
        cash_pv = stats["Cash"]["point_value"]
        cash_gain = overflow * mana_pv / cash_pv
        change_stat(game_state, current_player, "Cash", cash_gain, source=source)
        system_message(f"{player_name} converted {overflow} excess Mana into {cash_gain} Cash.", "REPLENISHMENT")
    system_message(f"{player_name} replenished Mana: {mana['current']}/{mana['maximum']} MP.", "REPLENISHMENT")
    return amount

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
    return (player.get("alive", True) is False or (health <= 0 and lives <= 0))

def apply_damage(game_state, current_player, amount, source=None):
    return take_damage(game_state, current_player, amount, source)

def take_damage(game_state, current_player, amount, source=None):
    from mechanics.stats.secondary_stats import get_backtrack_generation
    player = game_state["players"][current_player]
    stats = player["stats"]
    if player.get("alive", True) is False:
        return {
            "dead": True,
            "life_lost": False,
            "backtrack_tiles": 0
        }
    health = stats["Health"]["value"]
    backtrack_multiplier = get_backtrack_generation(game_state, current_player)
    change_stat(game_state, current_player, "Backtrack", amount * backtrack_multiplier)
    change_stat(game_state, current_player, "Health", -amount)
    if health["current"] > 0:
        return {
            "dead": False,
            "life_lost": False,
            "backtrack_tiles": 0
        }
    if stats["Lives"]["value"] <= 0:
        player["alive"] = False
        return {
            "dead": True,
            "life_lost": False,
            "backtrack_tiles": 0
        }
    change_stat(game_state, current_player, "Lives", -1)
    change_stat(game_state, current_player, "Health", health["maximum"] - health["current"])
    backtrack = stats["Backtrack"]["value"]
    available_tiles = max(0, player["position"] - 1)
    backtrack_tiles = min(int(backtrack // 10), available_tiles)
    change_stat(game_state, current_player, "Backtrack", -(backtrack_tiles * 10))
    return {
        "dead": False,
        "life_lost": True,
        "backtrack_tiles": backtrack_tiles
    }