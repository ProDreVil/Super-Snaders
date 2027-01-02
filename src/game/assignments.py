import random

from game.log import system_message
from mechanics.dice.common_dice import create_dice_state
from mechanics.stats.stats import apply_stat_overflow, handle_critical_chance_overflow
from utils.reader import load_dice_definitions, load_stats, parse_stat_value

def assign_players(player_list, player_stats):
    dice_definitions = load_dice_definitions()
    dice_definition = dice_definitions["Classic Die"]
    players = {}
    for player in player_list:
        players[player] = {
            "name": f"Player {player.split('-')[1]}",
            "stats": player_stats[player],
            "unlocked_stats": list(load_stats("PRIMARY").keys()),
            "quick_access": random.sample(
                [
                    name for name in load_stats("PRIMARY")
                    if name not in ("Health", "Mana", "Experience")
                ],
                min(4, len([
                    name for name in load_stats("PRIMARY")
                    if name not in ("Health", "Mana", "Experience")
                ]))
            ),
            "dice": create_dice_state(dice_definition, len(player_list)),
            "position": 1,
            "stored_dice_results": [],
            "move_counter": 0
        }
    return players

def assign_name():
    # names = load_txt("./data/names.txt")
    pass

def assign_turn_order(player_count):
    player_list = [f"player-{i}" for i in range(1, player_count + 1)]
    random.shuffle(player_list)
    turn_order = {}
    for turn, name in enumerate(player_list, start=1):
        turn_order[turn] = name
    system_message("Turn order: " + " -> ".join(turn_order.values()), "INFO")
    return turn_order, player_list


def define_stats(player_list):
    primary_stats = load_stats("PRIMARY")
    secondary_stats = load_stats("SECONDARY")
    all_stats = {
        **primary_stats,
        **{
            name: stat
            for name, stat in secondary_stats.items()
            if stat["default_value"] is not None
        }
    }
    variables = {"player_count": len(player_list)}
    player_stats = {}
    for player in player_list:
        player_stats[player] = {}
        for name, stat in all_stats.items():
            initial_value = stat["initial_value"]
            if initial_value is None:
                initial_value = stat["default_value"]
            player_stats[player][name] = {
                "value": parse_stat_value(initial_value, variables),
                "point_value": parse_stat_value(stat["point_value"]),
                "default_value": (
                    parse_stat_value(stat["default_value"])
                    if stat["default_value"] is not None
                    else None
                ),
                "maximum_value": (
                    parse_stat_value(stat["maximum_value"])
                    if stat["maximum_value"] is not None
                    else None
                ),
                "overflow": 0
            }
    for player in player_list:
        initialization_state = {
            "players": {
                player: {
                    "stats": player_stats[player],
                    "unlocked_stats": []
                }
            },
            "stat_events": [],
            "game_events": []
        }
        for name, stat in list(player_stats[player].items()):
            if isinstance(stat["value"], dict):
                continue
            new_value, overflow = apply_stat_overflow(stat, stat["value"])
            stat["value"] = new_value
            if name == "Critical Chance":
                handle_critical_chance_overflow(initialization_state, player, overflow)
    return player_stats

def create_game_state(player_count):
    turn_order, player_list = assign_turn_order(player_count)
    player_stats = define_stats(player_list)
    players = assign_players(player_list, player_stats)
    return {
        "player_count": player_count,
        "turn_order": turn_order,
        "player_list": player_list,
        "players": players,
        "current_round": 0,
        "current_turn": 0,
        "turn_tracker": 0
    }