"""Load configuration once, whenever anything imports the backend package.

Order: .env first, then backend/keys.py (gitignored) overrides any value it sets to a
non-empty string. Both files stay out of git, so keys are never committed.
"""
import os
from pathlib import Path

from dotenv import load_dotenv

_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(_ROOT / ".env")

try:
    from . import keys as _keys  # backend/keys.py — copy keys.example.py and fill it in
except ImportError:
    _keys = None

if _keys is not None:
    for _name in dir(_keys):
        if _name.isupper():
            _value = getattr(_keys, _name)
            if _value not in (None, ""):
                os.environ[_name] = str(_value)
