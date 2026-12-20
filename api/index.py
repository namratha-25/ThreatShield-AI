"""Vercel entrypoint: the whole FastAPI backend as one Python function.

vercel.json sends /api/* here. The frontend is built to frontend/dist and served as static files.
"""
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from backend.app.main import app  # noqa: E402,F401  (Vercel looks for the name `app`)
