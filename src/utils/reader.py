from pathlib import Path
import ast
import operator
import re

import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../..", "src")))

PROJECT_ROOT = Path(__file__).resolve().parents[2]

def load_txt(relative_path):
    file_path = PROJECT_ROOT / relative_path
    return file_path.read_text(encoding="utf-8").splitlines()

def rand_name():
    pass

def load_stats(stat_type=None):
    lines = load_txt("data/features/stats.txt")
    stats = {}
    current_section = None
    for line in lines:
        line = line.strip()
        if not line:
            continue
        if line.startswith("[") and line.endswith("]"):
            current_section = line[1:-1]
            continue
        if stat_type is not None and current_section != stat_type:
            continue
        name = line.split("<", 1)[0].split("{", 1)[0].strip()
        initial_value = None
        point_value = None
        default_value = None
        metadata_line = line.split('"', 1)[0]
        abbreviation_match = re.search(r'#([^\s]+)', metadata_line)
        abbreviation = abbreviation_match.group(1) if abbreviation_match else None
        description_match = re.search(r'"(.*?)"', line)
        description = description_match.group(1) if description_match else ""
        if "<" in line and ">" in line:
            initial_value = line.split("<", 1)[1].split(">", 1)[0].strip()
        if "{" in line and "}" in line:
            values = line.split("{", 1)[1].split("}", 1)[0].split("|")
            point_value = values[0].strip()
            if len(values) > 1:
                default_value = values[1].strip()
        stats[name] = {
            "category": current_section,
            "initial_value": initial_value,
            "point_value": point_value,
            "default_value": default_value,
            "abbreviation": abbreviation,
            "description": description,
        }
    return stats

def calculate_expression(expression, variables):
    variable_names = {}
    for index, (name, value) in enumerate(variables.items()):
        placeholder = f"variable_{index}"
        expression = re.sub(rf"\b{re.escape(name)}\b", placeholder, expression)
        variable_names[placeholder] = value
    operators = {
        ast.Add: operator.add,
        ast.Sub: operator.sub,
        ast.Mult: operator.mul,
        ast.Div: operator.truediv,
        ast.FloorDiv: operator.floordiv,
        ast.Mod: operator.mod,
    }
    def evaluate(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            return node.value
        if isinstance(node, ast.Name) and node.id in variable_names:
            return variable_names[node.id]
        if isinstance(node, ast.BinOp) and type(node.op) in operators:
            return operators[type(node.op)](evaluate(node.left), evaluate(node.right))
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            value = evaluate(node.operand)
            return value if isinstance(node.op, ast.UAdd) else -value
        raise ValueError(f"Unsupported expression: {ast.dump(node)}")
    tree = ast.parse(expression, mode="eval")
    result = evaluate(tree.body)
    if not isinstance(result, (int, float)) or isinstance(result, bool):
        raise ValueError("Expression must produce a number.")
    return int(result) if isinstance(result, float) and result.is_integer() else result

def parse_stat_value(value, variables=None):
    if "/" in value:
        current, maximum = value.split("/", 1)
        return {
            "current": parse_stat_value(current.strip(), variables),
            "maximum": parse_stat_value(maximum.strip(), variables)
        }
    if "`" in value and variables is not None:
        expression = value.replace("`", "")
        return calculate_expression(expression, variables)
    match = re.fullmatch(r"\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*([xX%]?)\s*", value)
    if match:
        number = float(match.group(1))
        suffix = match.group(2)
        if suffix == "%":
            number /= 100
        if suffix.lower() == "x":
            return number
        return int(number) if number.is_integer() else number
    return value

def load_dice_definitions():
    lines = load_txt("data/features/dice.txt")
    dice_definitions = {}
    current_tier = None
    for line in lines:
        line = line.strip()
        if not line:
            continue
        if line.startswith("[") and line.endswith("]"):
            current_tier = line[1:-1]
            continue
        if current_tier is None:
            continue
        match = re.fullmatch(
            r'(.+?)\s*\(F:\s*(.*?)\s*\|\s*'
            r'S:\s*(\d+(?:\.\d+)?)\s*MP\s*\|\s*'
            r'R:\s*(\d+(?:\.\d+)?)\s*MP\)\s*"(.+)"',
            line
        )
        if not match:
            raise ValueError(f"Invalid dice definition: {line}")
        name, face_mapping, shake_cost, roll_cost, descriptions = match.groups()
        face_images = {}
        face_weights = {}
        for entry in face_mapping.split(","):
            face, properties = entry.strip().split("=", 1)
            image, weight = properties.strip().split("-", 1)
            face = int(face.strip())
            face_images[face] = int(image.strip())
            face_weights[face] = int(weight.strip())
        if not face_images:
            raise ValueError(f"No faces defined for dice: {name}")
        faces = sorted(face_images)
        if faces != list(range(faces[0], faces[-1] + 1)):
            raise ValueError(f"Dice faces must be continuous: {name}")
        min_face = faces[0]
        max_face = faces[-1]
        shake_description, roll_description = descriptions.split("||", 1)
        def parse_description(description):
            extra = None
            match = re.search(r'\?\?(.*?)\?\?', description)
            if match:
                extra = match.group(1).strip()
                description = re.sub(r'\?\?.*?\?\?', '', description).strip()
            return {
                "default": description.strip(),
                "extra": extra
            }
        shake_description = parse_description(shake_description)
        roll_description = parse_description(roll_description)
        face_range = f"{min_face}~{max_face}"
        for description in (shake_description, roll_description):
            description["default"] = description["default"].replace("`faces`", face_range)
            if description["extra"]:
                description["extra"] = description["extra"].replace("`faces`", face_range)
        dice_definitions[name.strip()] = {
            "name": name.strip(),
            "tier": current_tier,
            "faces": {"min": min_face, "max": max_face},
            "face_images": face_images,
            "shake_cost": float(shake_cost),
            "roll_cost": float(roll_cost),
            "descriptions": {"shake": shake_description,"roll": roll_description}
        }
    return dice_definitions

if __name__ == "__main__":
    dice = load_dice_definitions()
    for name, definition in dice.items():
        print(f"\n{name}")
        print(f"Tier: {definition['tier']}")
        print(f"Faces: {definition['faces']['min']}~{definition['faces']['max']}")
        print(f"Roll Cost: {definition['roll_cost']} MP")
        print(f"Shake Cost: {definition['shake_cost']} MP")
        print(f"Roll: {definition['descriptions']['roll']}")
        print(f"Shake: {definition['descriptions']['shake']}")