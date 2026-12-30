from utils.reader import load_dice_definitions
from pprint import pprint

dice = load_dice_definitions()
pprint(dice["Classic Die"]["descriptions"]["shake"])