"""Load configuration once, whenever anything imports the backend package.

Precedence (highest first):
  1. variables set in the real environment (e.g. `$env:DEMO_MODE=1` before starting the
     server: an emergency switch to the offline demo without editing any file)
  2. backend/keys.py (gitignored)
  3. .env (gitignored)
Keys are never committed.
"""
import os
from pathlib import Path

from dotenv import load_dotenv

_ROOT = Path(__file__).resolve().parents[1]
_FROM_ENVIRONMENT = set(os.environ)  # snapshot before .env / keys.py add anything
load_dotenv(_ROOT / ".env")

try:
    from . import keys as _keys  # backend/keys.py: copy keys.example.py and fill it in
except ImportError:
    _keys = None

if _keys is not None:
    for _name in dir(_keys):
        if _name.isupper() and _name not in _FROM_ENVIRONMENT:
            _value = getattr(_keys, _name)
            if _value not in (None, ""):
                os.environ[_name] = str(_value)
