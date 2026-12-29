from game.assignments import create_game_state
from mechanics.stats.stats import (
    initialize_stat,
    get_stat_value,
    change_stat,
    upgrade_stat,
    spend_mana,
    replenish_mana,
)

game_state = create_game_state(2)

print("\n=== 1. MULTIPLAYER ISOLATION ===")

change_stat(game_state, "player-1", "Cash", -150)

assert get_stat_value(game_state, "player-1", "Cash") == -50
assert get_stat_value(game_state, "player-2", "Cash") == 100

print("Passed: Player stats remain independent.")


print("\n=== 2. LAZY INITIALIZATION ===")

assert get_stat_value(game_state, "player-1", "Hoppies") == 0

initialize_stat(game_state, "player-1", "Hoppies", "SECONDARY")

assert get_stat_value(game_state, "player-1", "Hoppies") == 0
assert "Hoppies" not in game_state["players"]["player-2"]["stats"]

print("Passed: Stats initialize independently per player.")


print("\n=== 3. STAT MODIFICATION ===")

change_stat(game_state, "player-1", "Power", -150)

assert get_stat_value(game_state, "player-1", "Power") == -50

print("Passed: Ordinary stats can become negative.")


print("\n=== 4. EXPERIENCE LIMITS ===")

change_stat(game_state, "player-1", "Experience", -50)

assert get_stat_value(game_state, "player-1", "Experience")["current"] == 0

change_stat(game_state, "player-1", "Experience", 150)

assert get_stat_value(game_state, "player-1", "Experience")["current"] == 100

change_stat(
    game_state, "player-1", "Experience", 10,
    bypass_limits=True
)

assert get_stat_value(game_state, "player-1", "Experience")["current"] == 110

print("Passed: Experience minimum, maximum, and bypass.")


print("\n=== 5. HEALTH AND MANA LIMITS ===")

change_stat(game_state, "player-1", "Health", -150)
assert get_stat_value(game_state, "player-1", "Health")["current"] == 0

change_stat(game_state, "player-1", "Health", 200)
assert get_stat_value(game_state, "player-1", "Health")["current"] == 100

change_stat(game_state, "player-1", "Mana", -150)
assert get_stat_value(game_state, "player-1", "Mana")["current"] == 0

change_stat(game_state, "player-1", "Mana", 200)
assert get_stat_value(game_state, "player-1", "Mana")["current"] == 100

print("Passed: Health and Mana boundaries.")


print("\n=== 6. STAT UPGRADES ===")

before = get_stat_value(game_state, "player-1", "Power")

upgrade_stat(game_state, "player-1", "Power")

assert get_stat_value(game_state, "player-1", "Power") == before + 10

print("Passed: Point-value upgrades.")


print("\n=== 7. DUPLICATE INITIALIZATION ===")

change_stat(game_state, "player-1", "Hoppies", 5)

initialize_stat(game_state, "player-1", "Hoppies", "SECONDARY")

assert get_stat_value(game_state, "player-1", "Hoppies") == 5

print("Passed: Existing values are preserved.")


print("\n=== 8. MANA SPENDING ===")

change_stat(game_state, "player-1", "Mana", -50)

assert spend_mana(game_state, "player-1", 30) is True
assert get_stat_value(game_state, "player-1", "Mana")["current"] == 20

assert spend_mana(game_state, "player-1", 30) is False
assert get_stat_value(game_state, "player-1", "Mana")["current"] == 20

assert spend_mana(game_state, "player-1", 10, reserve=15) is False
assert get_stat_value(game_state, "player-1", "Mana")["current"] == 20

print("Passed: Mana spending, affordability, and reserve.")


print("\n=== 9. MANA REPLENISHMENT ===")

# Reset Mana and Cash for a predictable test.
change_stat(game_state, "player-1", "Mana", 80)
change_stat(game_state, "player-1", "Cash", 150)

replenish_mana(game_state, "player-1")

assert get_stat_value(game_state, "player-1", "Mana")["current"] == 100
assert get_stat_value(game_state, "player-1", "Cash") == 200

print("Passed: Normal Mana overflow conversion.")


print("\n=== 10. FRACTIONAL OVERFLOW ===")

change_stat(game_state, "player-1", "Mana", -1.5)

# Temporarily adjust Replenishment.
change_stat(game_state, "player-1", "Replenishment", -97.5)

replenish_mana(game_state, "player-1")

assert get_stat_value(game_state, "player-1", "Mana")["current"] == 100
assert get_stat_value(game_state, "player-1", "Cash") == 201

print("Passed: Fractional Mana overflow conversion.")


print("\n=== ALL TESTS PASSED ===")