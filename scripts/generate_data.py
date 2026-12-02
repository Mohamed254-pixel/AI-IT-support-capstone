"""Run from the repo root: python -m scripts.generate_data."""

import argparse
import json
from pathlib import Path

from backend.data_engineering.generate import SEED, write_dataset


def main():
    parser = argparse.ArgumentParser(description="Generate original synthetic Resolve datasets")
    parser.add_argument("--output", type=Path, default=Path("data/raw/synthetic"))
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()
    print(json.dumps(write_dataset(args.output, args.seed), indent=2))


if __name__ == "__main__":
    main()
