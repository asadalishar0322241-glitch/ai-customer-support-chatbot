"""Chat, retrieval and upload. Groq is faked."""
import json

import httpx

from app import ai, rag


def fake_groq(monkeypatch, pieces=(), finish="stop", error=None, status=200):
    calls = []

    def handler(request):
        if error:
            raise error
        calls.append(json.loads(request.content))
        chunks = [{"choices": [{"delta": {"content": p}, "finish_reason": None}]} for p in pieces]
        chunks.append({"choices": [{"delta": {}, "finish_reason": finish}]})
        chunks.append({"choices": [], "usage": {"prompt_tokens": 50, "completion_tokens": 7}})
        body = "".join(f"data: {json.dumps(c)}\n\n" for c in chunks) + "data: [DONE]\n\n"
        return httpx.Response(status, text=body)

    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(ai, "_client", lambda: httpx.Client(transport=transport))
    return calls


def ask(client, cid, text):
    body = client.post(f"/api/conversations/{cid}/chat", json={"content": text}).text
    return [
        (block.split("\n")[0][7:], json.loads(block.split("\n")[1][6:]))
        for block in body.strip().split("\n\n")
    ]


def add_faq(client, question, answer):
    return client.post("/api/admin/faqs", json={"question": question, "answer": answer}).json()


def test_grounded_reply_and_history(client, monkeypatch):
    add_faq(client, "What is your refund policy?", "Refunds within 30 days.")
    calls = fake_groq(monkeypatch, ["Refunds are ", "within 30 days."])
    cid = client.post("/api/conversations").json()["id"]
    events = ask(client, cid, "Can I get my money back?")
    assert [e for e, _ in events] == ["delta", "delta", "done"]
    assert events[-1][1]["answered"] and not events[-1][1]["escalate"]
    ask(client, cid, "How long do I have?")
    request = calls[-1]
    assert "Refunds within 30 days." in request["messages"][0]["content"]
    assert [m["role"] for m in request["messages"]] == ["system", "user", "assistant", "user"]
    assert request["model"] == "openai/gpt-oss-20b"
    stats = client.get("/api/admin/analytics").json()
    assert (stats["input_tokens"], stats["output_tokens"]) == (100, 14)


def test_markers_are_hidden_and_recorded(client, monkeypatch):
    fake_groq(monkeypatch, ["[UNVER", "IFIED] [ESC", "ALATE]", " I don't ", "know."])
    cid = client.post("/api/conversations").json()["id"]
    events = ask(client, cid, "Do you ship to Mars?")
    assert "".join(d["text"] for e, d in events if e == "delta") == "I don't know."
    done = events[-1][1]
    assert (done["content"], done["answered"], done["escalate"]) == ("I don't know.", False, True)
    assert client.get("/api/admin/analytics").json()["unanswered_questions"] == 1


def test_refusal_and_api_errors(client, monkeypatch):
    cid = client.post("/api/conversations").json()["id"]
    fake_groq(monkeypatch, ["Partial"], finish="content_filter")
    assert ask(client, cid, "bad words")[-1][1]["content"] == ai.REFUSAL_TEXT
    add_faq(client, "Delivery time?", "Three days.")
    for failure in ({"status": 429}, {"status": 401}, {"status": 500},
                    {"error": httpx.ReadTimeout("slow")}, {"error": httpx.ConnectError("offline")}):
        fake_groq(monkeypatch, **failure)
        done = ask(client, cid, "delivery kitne din")[-1][1]
        assert (done["content"], done["backup"], done["answered"]) == ("Three days.", True, True)


def test_small_talk_skips_the_api(client, monkeypatch):
    calls = fake_groq(monkeypatch, ["unused"])
    cid = client.post("/api/conversations").json()["id"]
    for text in ("ok", "thank you", "hello"):
        assert not ask(client, cid, text)[-1][1]["backup"]
    assert calls == []


def test_search_follows_edits(client):
    from app.database import SessionLocal

    refund = add_faq(client, "Refund policy?", "Money back within 30 days.")
    add_faq(client, "Opening hours?", "Nine to five on weekdays.")
    with SessionLocal() as db:
        assert "30 days" in rag.search(db, "can I return this and get my cash?", 1)[0]
    body = {"question": "Refund policy?", "answer": "Money back within 14 days."}
    client.put(f"/api/admin/faqs/{refund['id']}", json=body)
    with SessionLocal() as db:
        assert "14 days" in rag.search(db, "refund", 1)[0]
    client.delete(f"/api/admin/faqs/{refund['id']}")
    with SessionLocal() as db:
        assert rag.search(db, "refund") == []


def test_upload(client):
    url = "/api/admin/knowledge/upload"
    text = ("Our warranty lasts two years.\n\n" * 100).encode()
    created = client.post(url, files={"file": ("../warranty.txt", text)}, data={"category": "policy"})
    assert created.status_code == 201
    rows = created.json()
    assert len(rows) > 1 and rows[0]["title"] == f"warranty.txt (1/{len(rows)})"
    assert all(len(r["content"]) <= 1200 for r in rows)
    for name, data in [("a.exe", b"x"), ("a.pdf", b"not a pdf"), ("a.pdf", b"%PDF-broken")]:
        assert client.post(url, files={"file": (name, data)}).status_code == 422
    assert client.post(url, files={"file": ("big.txt", b"a" * 5_000_001)}).status_code == 413


def test_old_claude_setting_is_replaced():
    from app.schemas import SettingsData

    assert SettingsData(ai_model="claude-opus-5-6").ai_model == "openai/gpt-oss-20b"


def test_handover_creates_one_request(client, monkeypatch):
    calls = fake_groq(monkeypatch, ["[ESCALATE] I'm connecting you with our team."])
    cid = client.post("/api/conversations").json()["id"]
    ask(client, cid, "I want a manager")
    ask(client, cid, "my number is 0300 1234567")
    requests = client.get("/api/admin/escalations").json()
    assert [(r["phone"], r["name"]) for r in requests] == [("0300 1234567", "Chat visitor")]
    body = {"conversation_id": cid, "name": "Ali", "phone": "0300 1234567", "issue": "Call me"}
    client.post("/api/escalations", json=body)
    assert [r["name"] for r in client.get("/api/admin/escalations").json()] == ["Ali"]
    assert "Never invent prices" in calls[0]["messages"][0]["content"]
    assert calls[0]["messages"][0]["content"].count("Never invent prices") == 1
