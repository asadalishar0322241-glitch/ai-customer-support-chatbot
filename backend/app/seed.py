"""Keeps a SQLite demo working on hosts whose disk is wiped on restart (Render free plan)."""
import json
from pathlib import Path

from alembic import command
from alembic.config import Config as AlembicConfig
from sqlalchemy import select

from .database import SessionLocal
from .models import FAQ, KnowledgeEntry, Setting

HERE = Path(__file__).parent


def prepare_database():
    """Create or update the tables, then add the demo data if there is no content at all."""
    command.upgrade(AlembicConfig(str(HERE.parent / "alembic.ini")), "head")
    with SessionLocal() as db:
        if any(db.scalar(select(model).limit(1)) for model in (Setting, FAQ, KnowledgeEntry)):
            return
        data = json.loads((HERE / "seed.json").read_text(encoding="utf-8"))
        db.add(Setting(id=1, data=data["settings"]))
        db.add_all(FAQ(**row) for row in data["faqs"])
        db.add_all(KnowledgeEntry(**row) for row in data["knowledge"])
        db.commit()
