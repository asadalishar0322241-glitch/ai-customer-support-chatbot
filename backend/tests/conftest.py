import os

# Must run before the app is imported.
os.environ.update(
    DATABASE_URL="sqlite:///./test.db",
    ADMIN_API_KEY="",
    GROQ_API_KEY="test-key-not-real",
    RATE_LIMIT_PER_MINUTE="100",
    DEMO_MODE="false",
)

import pytest
from fastapi.testclient import TestClient

from app import security
from app.database import Base, engine
from app.main import app


@pytest.fixture
def client():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    security._hits.clear()
    return TestClient(app, base_url="http://localhost", client=("127.0.0.1", 5000))
