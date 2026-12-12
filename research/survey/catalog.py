"""Build the first-visit catalog from the unrounded survey on stdin."""
import json
import sys


def compact(value):
    if isinstance(value, dict):
        return {key: compact(item) for key, item in value.items()}
    if isinstance(value, list):
        return [compact(item) for item in value]
    if isinstance(value, float):
        return round(value, 7)
    return value


if __name__ == '__main__':
    print(json.dumps(compact(json.load(sys.stdin)), allow_nan=False, separators=(',', ':')))
