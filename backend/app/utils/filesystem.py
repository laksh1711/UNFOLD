from __future__ import annotations

import shutil
from pathlib import Path


def remove_tree(path: Path) -> None:
    try:
        shutil.rmtree(path)
    except FileNotFoundError:
        pass
