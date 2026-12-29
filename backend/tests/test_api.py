from fastapi.testclient import TestClient

from app.config import config
from app.database import SessionLocal
from app.main import app
from app.models import Message


def test_content_crud_and_search(client):
    for path, body, term in [
        ("knowledge", {"category": "pricing", "title": "Plans", "content": "Basic is $10"}, "basic"),
        ("faqs", {"question": "Refunds?", "answer": "30 days"}, "refund"),
    ]:
        url = f"/api/admin/{path}"
        item = client.post(url, json=body).json()
        assert client.get(url, params={"q": term}).json()[0]["id"] == item["id"]
        assert client.get(url, params={"q": "%zz"}).json() == []
        assert client.put(f"{url}/{item['id']}", json=body).status_code == 200
        assert client.delete(f"{url}/{item['id']}").status_code == 204
        assert client.get(url).json() == []


def test_settings_persist_and_validate(client):
    data = client.get("/api/admin/settings").json()
    data["bot_name"] = "Ava"
    assert client.put("/api/admin/settings", json=data).status_code == 200
    assert client.get("/api/widget/config").json()["bot_name"] == "Ava"
    assert "system_instructions" not in client.get("/api/widget/config").json()
    data["primary_color"] = "red;}"
    assert client.put("/api/admin/settings", json=data).status_code == 422


def test_escalation_reply_feedback_analytics(client):
    cid = client.post("/api/conversations").json()["id"]
    with SessionLocal() as db:
        db.add_all([
            Message(conversation_id=cid, role="customer", content="Where is my order?"),
            Message(conversation_id=cid, role="assistant", content="Unsure", answered=False),
        ])
        db.commit()
    body = {"conversation_id": cid, "name": "Sam", "email": "sam@example.com", "issue": "Late"}
    first = client.post("/api/escalations", json=body).json()["id"]
    assert client.post("/api/escalations", json=body).json()["id"] == first
    client.post(f"/api/admin/conversations/{cid}/reply", json={"content": "Checking now"})
    messages = client.get(f"/api/conversations/{cid}/messages").json()
    assert [m["role"] for m in messages] == ["customer", "assistant", "agent"]
    feedback = {"conversation_id": cid, "message_id": messages[1]["id"], "rating": 2}
    assert client.post("/api/feedback", json=feedback).status_code == 204
    assert client.post("/api/feedback", json={**feedback, "conversation_id": "x"}).status_code == 404
    client.patch(f"/api/admin/escalations/{first}", json={"status": "resolved"})
    stats = client.get("/api/admin/analytics").json()
    assert (stats["total_conversations"], stats["total_messages"]) == (1, 3)
    assert (stats["escalated"], stats["ai_resolved"], stats["unanswered_questions"]) == (1, 0, 1)
    assert stats["satisfaction"] == 2
    assert client.get("/api/admin/conversations", params={"q": "order"}).json()[0]["id"] == cid
    assert client.delete(f"/api/admin/conversations/{cid}").status_code == 204
    assert client.get("/api/admin/escalations").json() == []


def test_admin_protection(client, monkeypatch):
    url = "/api/admin/faqs"
    assert client.get(url, headers={"origin": "https://evil.example"}).status_code == 403
    assert client.get(url, headers={"x-forwarded-for": "1.2.3.4"}).status_code == 403
    assert client.get(url, headers={"host": "evil.example"}).status_code == 403
    remote = TestClient(app, base_url="http://localhost", client=("10.0.0.9", 5000))
    assert remote.get(url).status_code == 403
    monkeypatch.setattr(config, "admin_api_key", "k" * 32)
    assert client.get(url).status_code == 403
    assert remote.get(url, headers={"x-admin-key": "k" * 32}).status_code == 200


def test_rate_limit(client, monkeypatch):
    monkeypatch.setattr(config, "rate_limit_per_minute", 2)
    codes = [client.post("/api/conversations").status_code for _ in range(3)]
    assert codes == [201, 201, 429]


def test_widget_site_origin_gets_no_admin_access(client, monkeypatch):
    site = "https://shop.example.com"
    monkeypatch.setattr(config, "cors_origins", [*config.cors_origins, site])
    assert client.get("/api/admin/settings", headers={"Origin": site}).status_code == 403
    local = {"Origin": "http://localhost:5173"}
    assert client.get("/api/admin/settings", headers=local).status_code == 200


def test_widget_files_are_served(client):
    script = client.get("/widget.js")
    assert script.status_code == 200
    assert script.headers["content-type"].startswith("text/javascript")
    assert "/widget.js" in client.get("/demo").text


def test_backup_replies_without_a_key(client, monkeypatch):
    monkeypatch.setattr(config, "groq_api_key", "")
    client.post("/api/admin/faqs", json={"question": "Opening hours?", "answer": "Weekdays, 9 to 5."})
    chat = client.post("/api/conversations").json()["id"]
    url = f"/api/conversations/{chat}/chat"
    assert "Weekdays, 9 to 5." in client.post(url, json={"content": "When are you open?"}).text
    assert '"answered": false' in client.post(url, json={"content": "Do you sell cars?"}).text
    assert client.get("/api/admin/analytics").json()["unanswered_questions"] == 1
    assert client.get(f"/api/conversations/{chat}/messages").json()[1]["backup"]
    client.post("/api/admin/faqs", json={"question": "What do you sell?", "answer": "Chargers."})
    both = client.post(url, json={"content": "what do you sell and what are your timings?"}).text
    assert "Chargers." in both and "Weekdays, 9 to 5." in both
    assert client.get("/api/ai/status").json() == {"status": "no key"}
