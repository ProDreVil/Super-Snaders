from utils.reader import process_description


def test_calculation_dependencies():
    description = {
        "default_segments": [
            {
                "text": "round(backtrack / 10, 2)",
                "formatting": ["UNDERLINED"]
            }
        ],
        "extra_segments": []
    }

    player_stats = {
        "Backtrack": {"value": 32},
        "Health": {"value": {"current": 100, "maximum": 100}}
    }

    result = process_description(description, player_stats)

    calculations = result["calculations"]

    assert len(calculations) == 1
    assert calculations[0]["result"] == 3.2
    assert calculations[0]["dependencies"] == ["Backtrack"]

    print("[PASS] Calculation dependency tracking")


if __name__ == "__main__":
    test_calculation_dependencies()