from mechanics.dice.common_dice import create_dice_state
from utils.reader import load_dice_definitions

definitions = load_dice_definitions()

dice_state = create_dice_state(
    definitions["Classic Die"],
    player_count=1
)

print("\n=== DICE STATE TEST ===")
print("Name:", dice_state["name"])
print("Faces:", dice_state["faces"])
print("Face images:", dice_state["face_images"])
print("Top face:", dice_state["top_face"])
print("Odds:", dice_state["odds"])
print("Last roll:", dice_state["last_roll"])