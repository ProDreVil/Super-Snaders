import random

def create_dice_state(dice_definition, player_count):
    faces = list(range(
        dice_definition["faces"]["min"],
        dice_definition["faces"]["max"] + 1
    ))
    dice_state = {
        "name": dice_definition["name"],
        "top_face": random.choice(faces),
        "faces": faces,
        "face_images": dice_definition["face_images"],
        "base_weights": {face: 1 for face in faces},
        "shake_bonuses": {face: 0 for face in faces},
        "weights": {face: 1 for face in faces},
        "odds": {},
        "shake_cost": dice_definition["shake_cost"],
        "roll_cost": dice_definition["roll_cost"],
        "descriptions": dice_definition["descriptions"],
        "last_roll": None,
    }
    update_dice_weights(dice_state, update_top_face=False)
    return dice_state

def update_dice_weights(dice_state, update_top_face=True):
    dice_state["weights"] = {
        face: dice_state["base_weights"][face] + dice_state["shake_bonuses"][face]
        for face in dice_state["faces"]
    }
    total_weight = sum(dice_state["weights"].values())
    dice_state["odds"] = {
        face: round(weight / total_weight * 100, 2)
        for face, weight in dice_state["weights"].items()
    }
    if update_top_face:
        dice_state["top_face"] = max(dice_state["weights"], key=dice_state["weights"].get)

def classic_dice_shake(dice_state):
    faces = dice_state["faces"]
    bonuses = [0, 1, 2, 4, 8, 16]
    shuffled_bonuses = random.sample(bonuses, len(bonuses))
    dice_state["shake_bonuses"] = dict(zip(faces, shuffled_bonuses))
    update_dice_weights(dice_state)
    return dice_state["top_face"]

def classic_dice_roll(dice_state):
    weights = dice_state["weights"]
    faces = list(weights.keys())
    probabilities = list(weights.values())
    result = random.choices(faces, weights=probabilities, k=1)[0]
    dice_state["last_roll"] = result
    dice_state["shake_bonuses"] = {
        face: 0 for face in dice_state["faces"]
    }
    update_dice_weights(dice_state, update_top_face=False)
    return result