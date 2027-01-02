from pathlib import Path
import ast
import math
import operator
import os
import sys
import re

from utils import config

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../..", "src")))

PROJECT_ROOT = Path(__file__).resolve().parents[2]

def load_txt(relative_path):
    file_path = PROJECT_ROOT / relative_path
    return file_path.read_text(encoding="utf-8").splitlines()

def rand_name():
    pass

def format_description(text, keywords, extra=False):
    segments = []
    plain_text = ""
    index = 0
    keyword_names = sorted(keywords, key=len, reverse=True)
    while index < len(text):
        if text[index] == "`":
            end = text.find("`", index + 1)
            if end == -1:
                plain_text += text[index:]
                break
            if plain_text:
                segments.append({"text": plain_text, "formatting": []})
                plain_text = ""
            segments.append({"text": text[index + 1:end], "formatting": ["UNDERLINED"]})
            index = end + 1
            continue
        matches = []
        for keyword in keyword_names:
            end = index + len(keyword)
            if text[index:end].casefold() != keyword.casefold():
                continue
            before = text[index - 1] if index > 0 else ""
            after = text[end] if end < len(text) else ""
            if before.isalnum() or after.isalnum():
                continue
            matches.append(keyword)
        if matches:
            keyword = matches[0]
            keyword_data = keywords[keyword]
            if extra and "COLORED" in keyword_data["formatting"]:
                plain_text += text[index:index + len(keyword)]
                index += len(keyword)
                continue
            if plain_text:
                segments.append({"text": plain_text, "formatting": []})
                plain_text = ""
            segments.append({
                "text": text[index:index + len(keyword)],
                "formatting": keyword_data["formatting"],
                "canonical": keyword_data["canonical"],
                "definition": keyword_data["definition"]
            })
            index += len(keyword)
        else:
            plain_text += text[index]
            index += 1
    if plain_text:
        segments.append({"text": plain_text, "formatting": []})
    return segments

def parse_description(description):
    extra = None
    match = re.search(r'\?\?(.*?)\?\?', description)
    if match:
        extra = match.group(1).strip()
        description = re.sub(r'\?\?.*?\?\?', '', description).strip()
    description = description.replace(r"\n", "\n")
    if extra is not None:
        extra = extra.replace(r"\n", "\n")
    keywords = load_keywords()
    return {
        "default": description,
        "extra": extra,
        "default_segments": format_description(description, keywords),
        "extra_segments": format_description(extra, keywords, extra=True)
            if extra else []
    }

def load_keywords():
    lines = load_txt("data/system/keywords.txt")
    keywords = {}
    current_section = None
    def register(names, section, definition=None):
        canonical = names[0]
        for name in names:
            if name not in keywords:
                keywords[name] = {
                    "formatting": [],
                    "canonical": canonical,
                    "definition": None
                }
            entry = keywords[name]
            if section not in entry["formatting"]:
                entry["formatting"].append(section)
            if definition:
                entry["definition"] = definition
    for line in lines:
        line = line.strip()
        if not line:
            continue
        if line.startswith("[") and line.endswith("]"):
            current_section = line[1:-1]
            continue
        if line == "{stats}" and current_section == "COLORED":
            current_stat_section = None
            for stat_line in load_txt("data/features/stats.txt"):
                stat_line = stat_line.strip()
                if not stat_line:
                    continue
                if stat_line.startswith("[") and stat_line.endswith("]"):
                    current_stat_section = stat_line[1:-1]
                    continue
                if current_stat_section in ("UNLISTED", "FRAGMENTS"):
                    continue
                stat_name = stat_line.split("<", 1)[0].split("{", 1)[0].strip()
                register([stat_name], "COLORED")
            continue
        if current_section == "BOLDED":
            keyword_part, _, definition_part = line.partition('"')
            definition = definition_part.rsplit('"', 1)[0]
        else:
            keyword_part = line
            definition = None
        names = [name.strip() for name in keyword_part.split("|")]
        register(names, current_section, definition)
    return keywords

UNLISTED_STAT_DEFINITIONS = None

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
        maximum_value = None
        metadata_line = line.split('"', 1)[0]
        abbreviation_match = re.search(r'#([^\s]+)', metadata_line)
        abbreviation = abbreviation_match.group(1) if abbreviation_match else None
        description_match = re.search(r'"(.*?)"', line)
        description = description_match.group(1) if description_match else ""
        description_data = parse_description(description)
        if "<" in line and ">" in line:
            initial_value = line.split("<", 1)[1].split(">", 1)[0].strip()
        if "{" in line and "}" in line:
            values = line.split("{", 1)[1].split("}", 1)[0].split("|")
            point_value = values[0].strip()
            if "/" in point_value:
                point_value, maximum_value = point_value.split("/", 1)
                point_value = point_value.strip()
                maximum_value = maximum_value.strip()
            if len(values) > 1:
                default_value = values[1].strip()
        stats[name] = {
            "category": current_section,
            "initial_value": initial_value,
            "point_value": point_value,
            "default_value": default_value,
            "maximum_value": maximum_value,
            "abbreviation": abbreviation,
            "description": description,
            "description_data": description_data,
        }
    return stats

def substitute_expression(expression, variables):
    for name, value in variables.items():
        expression = re.sub(rf"\b{re.escape(name)}\b", lambda _: str(value), expression)
    return expression

def calculate_expression(expression, variables, return_dependencies=False):
    variable_names = {}
    dependencies = []
    for index, (name, value) in enumerate(variables.items()):
        placeholder = f"variable_{index}"
        pattern = rf"\b{re.escape(name)}\b"
        if re.search(pattern, expression):
            dependencies.append(name)
        expression = re.sub(pattern, placeholder, expression)
        variable_names[placeholder] = value
    operators = {
        ast.Add: operator.add,
        ast.Sub: operator.sub,
        ast.Mult: operator.mul,
        ast.Div: operator.truediv,
        ast.FloorDiv: operator.floordiv,
        ast.Mod: operator.mod,
    }
    functions = {
        "round": round,
        "floor": math.floor,
        "ceil": math.ceil,
        "trunc": math.trunc,
        "abs": abs,
        "min": min,
        "max": max
    }
    def evaluate(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            return node.value
        if isinstance(node, ast.Name) and node.id in variable_names:
            return variable_names[node.id]
        if isinstance(node, ast.BinOp) and type(node.op) in operators:
            return operators[type(node.op)](evaluate(node.left), evaluate(node.right))
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name):
                raise ValueError("Unsupported function call.")
            function = functions.get(node.func.id)
            if function is None or node.keywords:
                raise ValueError("Unsupported function.")
            arguments = [evaluate(arg) for arg in node.args]
            return function(*arguments)
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            value = evaluate(node.operand)
            return value if isinstance(node.op, ast.UAdd) else -value
        raise ValueError(f"Unsupported expression: {ast.dump(node)}")
    tree = ast.parse(expression, mode="eval")
    result = evaluate(tree.body)
    if not isinstance(result, (int, float)) or isinstance(result, bool):
        raise ValueError("Expression must produce a number.")
    result = int(result) if isinstance(result, float) and result.is_integer() else result
    if return_dependencies:
        return result, dependencies
    return result

def process_description(description_data, player_stats):
    import copy
    result = copy.deepcopy(description_data)
    variables = {}
    for name, stat in player_stats.items():
        value = stat["value"]
        if isinstance(value, dict):
            value = value["current"]
        if isinstance(value, float):
            value = round(value, 10)
        variable_name = name.casefold().replace(" ", "_")
        variables[variable_name] = value
        variables[f"{variable_name}_overflow"] = round(stat.get("overflow", 0), 10)
    global UNLISTED_STAT_DEFINITIONS
    if UNLISTED_STAT_DEFINITIONS is None:
        UNLISTED_STAT_DEFINITIONS = load_stats("UNLISTED")
    for name, stat in UNLISTED_STAT_DEFINITIONS.items():
        if name not in player_stats:
            value = stat["initial_value"]
            if value is None:
                value = stat["default_value"]
            if value is not None:
                variables[name.casefold().replace(" ", "_")] = parse_stat_value(value)
    for name, value in vars(config).items():
        if name.isupper() and isinstance(value, (int, float)) and not isinstance(value, bool):
            variables[name.casefold().replace(" ", "_")] = value
    calculations = []
    keyword_definitions = {}
    for segment_type in ("default_segments", "extra_segments"):
        for segment in result[segment_type]:
            if "BOLDED" in segment["formatting"]:
                definition = segment.get("definition")
                if definition:
                    keyword_definitions[segment["canonical"]] = definition
            if "UNDERLINED" not in segment["formatting"]:
                continue
            expression = segment["text"]
            if not re.search(r"[a-zA-Z]", expression):
                continue
            try:
                substituted = substitute_expression(expression.casefold(), variables)
                calculated, dependencies = calculate_expression(expression.casefold(), variables, return_dependencies=True)
                if isinstance(calculated, float):
                    calculated = round(calculated, 10)
                stat_dependencies = [
                    name for name in player_stats
                    if (
                        name.casefold().replace(" ", "_") in dependencies
                        or f"{name.casefold().replace(' ', '_')}_overflow" in dependencies
                    )
                ]
                calculations.append({
                    "expression": expression,
                    "substituted": substituted,
                    "result": calculated,
                    "dependencies": stat_dependencies
                })
                segment["text"] = str(calculated)
            except (ValueError, SyntaxError, ZeroDivisionError):
                continue
    result["calculations"] = calculations
    result["keywords"] = [
        {"name": name, "definition": definition}
        for name, definition in keyword_definitions.items()
    ]
    return result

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
        shake_description = parse_description(shake_description)
        roll_description = parse_description(roll_description)
        face_range = f"{min_face}~{max_face}"
        for description in (shake_description, roll_description):
            description["default"] = description["default"].replace("`faces`", face_range)
            if description["extra"]:
                description["extra"] = description["extra"].replace("`faces`", face_range)
            for segment in description["default_segments"]:
                segment["text"] = segment["text"].replace("faces", face_range)
            for segment in description["extra_segments"]:
                segment["text"] = segment["text"].replace("faces", face_range)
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
    stats = load_stats()
    for name, definition in stats.items():
        print(f"\n{name}")
        print(definition["description_data"])