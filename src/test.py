
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT_ROOT))

import app as app_module


def test_critical_api():
    print("\n=== CRITICAL API TEST ===")

    app_module.reset_game_state()
    client = app_module.app.test_client()

    player = app_module.game_state["players"][
        app_module.game_state["active_player"]
    ]

    # Force a guaranteed critical hit.
    player["stats"]["Critical Chance"]["value"] = 1.0
    player["stats"]["Critical Multiplier"]["value"] = 1.5

    # Make the die deterministic.
    dice = player["dice"]
    dice["weights"] = {4: 1}
    dice["faces"] = [4]
    dice["base_weights"] = {4: 1}
    dice["shake_bonuses"] = {4: 0}

    response = client.post("/api/dice", json={"action": "roll"})
    data = response.get_json()

    print("API response:", data)

    assert response.status_code == 200
    assert data["result"] == 4
    assert data["last_roll"] == 6
    assert data["original_roll"] == 4
    assert data["critical"] is True
    assert data["critical_multiplier"] == 1.5

    print("ALL TESTS PASSED!")


def test_critical_go():
    print("\n=== CRITICAL GO TEST ===")

    app_module.reset_game_state()
    client = app_module.app.test_client()

    player_id = app_module.game_state["active_player"]
    player = app_module.game_state["players"][player_id]

    # Configure deterministic critical roll.
    player["stats"]["Critical Chance"]["value"] = 1.0
    player["stats"]["Critical Multiplier"]["value"] = 1.5
    player["stats"]["Moves Multiplier"]["value"] = 1.0
    player["position"] = 1

    dice = player["dice"]
    dice["weights"] = {4: 1}
    dice["faces"] = [4]
    dice["base_weights"] = {4: 1}
    dice["shake_bonuses"] = {4: 0}

    # Roll the die.
    roll_response = client.post("/api/dice", json={"action": "roll"})
    roll_data = roll_response.get_json()

    print("Roll response:", roll_data)

    assert roll_response.status_code == 200
    assert roll_data["critical"] is True
    assert roll_data["last_roll"] == 6

    # Consume the critical result through Go.
    go_response = client.post("/api/go", json={})
    go_data = go_response.get_json()

    print("Go response:", go_data)

    assert go_response.status_code == 200
    assert go_data["move_counter"] == 6
    assert len(go_data["steps"]) == 6

    print("ALL TESTS PASSED!")


import random
from mechanics.dice.dice import apply_critical


def test_critical_chance_edges():
    print("\n=== CRITICAL CHANCE EDGE TESTS ===")

    game_state = {
        "players": {
            "player-1": {
                "stats": {
                    "Critical Chance": {"value": 0},
                    "Critical Multiplier": {"value": 1.5}
                }
            }
        }
    }

    # 0% chance
    result = apply_critical(game_state, "player-1", 4)
    assert result["critical"] is False
    assert result["result"] == 4
    print("0% chance: PASSED")

    # 100% chance
    game_state["players"]["player-1"]["stats"]["Critical Chance"]["value"] = 1
    result = apply_critical(game_state, "player-1", 4)
    assert result["critical"] is True
    assert result["result"] == 6
    print("100% chance: PASSED")

    # 50% chance, statistical check
    game_state["players"]["player-1"]["stats"]["Critical Chance"]["value"] = 0.5

    random.seed(42)
    critical_count = sum(
        apply_critical(game_state, "player-1", 4)["critical"]
        for _ in range(10000)
    )

    print(f"50% chance: {critical_count}/10000 criticals")

    assert 4500 <= critical_count <= 5500
    print("50% chance: PASSED")

    print("ALL EDGE TESTS PASSED!")


def test_critical_multiplier_edges():
    print("\n=== CRITICAL MULTIPLIER EDGE TESTS ===")

    game_state = {
        "players": {
            "player-1": {
                "stats": {
                    "Critical Chance": {"value": 1.0},
                    "Critical Multiplier": {"value": 1.0}
                }
            }
        }
    }

    test_cases = [
        (1.5, 2.5, 3.75),
        (1.25, 4, 5),
        (2.0, 1.5, 3)
    ]

    for multiplier, original, expected in test_cases:
        game_state["players"]["player-1"]["stats"][
            "Critical Multiplier"
        ]["value"] = multiplier

        result = apply_critical(
            game_state,
            "player-1",
            original
        )

        print(
            f"{multiplier}x: {original} -> {result['result']}"
        )

        assert result["critical"] is True
        assert result["result"] == expected

    print("ALL MULTIPLIER TESTS PASSED!")



def test_critical_state_reset():
    print("\n=== CRITICAL STATE RESET TEST ===")

    app_module.reset_game_state()
    client = app_module.app.test_client()

    player_id = app_module.game_state["active_player"]
    player = app_module.game_state["players"][player_id]
    dice = player["dice"]

    # Force a critical roll.
    player["stats"]["Critical Chance"]["value"] = 1.0
    dice["weights"] = {4: 1}
    dice["faces"] = [4]
    dice["base_weights"] = {4: 1}
    dice["shake_bonuses"] = {4: 0}

    response = client.post("/api/dice", json={"action": "roll"})
    assert response.status_code == 200
    assert dice["critical"] is True

    # Consume the roll.
    response = client.post("/api/go", json={})
    assert response.status_code == 200

    assert dice["last_roll"] is None
    assert dice["original_roll"] is None
    assert dice["critical"] is False
    assert dice["critical_multiplier"] == 1

    print("Critical metadata reset: PASSED")

    print("ALL RESET TESTS PASSED!")



if __name__ == "__main__":
    test_critical_state_reset()