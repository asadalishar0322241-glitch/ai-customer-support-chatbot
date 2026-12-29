"""Streaming customer chat (server-sent events)."""
import json
import logging
import re

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import ai, rag
from .. import schemas as s
from ..database import SessionLocal, get_db
from ..models import Conversation, Escalation, Message, now
from ..security import rate_limit
from .admin import get_or_404, load_settings
from .public import open_escalation

router = APIRouter(prefix="/api")
log = logging.getLogger("support")
MAX_CUSTOMER_MESSAGES = 100  # per conversation: limits spam and API cost
HISTORY = 6
PHONE = re.compile(r"\+?\d[\d\s-]{8,}\d")


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@router.post("/conversations/{conversation_id}/chat", dependencies=[Depends(rate_limit)])
def chat(conversation_id: str, data: s.ChatIn, db: Session = Depends(get_db)):
    conversation = get_or_404(db, Conversation, conversation_id)
    if conversation.status == "closed":
        raise HTTPException(409, "This conversation is closed")
    asked = db.scalar(
        select(func.count(Message.id)).where(
            Message.conversation_id == conversation_id, Message.role == "customer"
        )
    )
    if asked >= MAX_CUSTOMER_MESSAGES:
        raise HTTPException(429, "Conversation limit reached. Please start a new chat.")

    question = Message(conversation_id=conversation_id, role="customer", content=data.content)
    db.add(question)
    if conversation.status == "resolved":
        conversation.status = "open"
    conversation.updated_at = now()
    # A phone number typed in chat goes onto the waiting support request.
    request, phone = open_escalation(db, conversation_id), PHONE.search(data.content)
    if request and phone and not request.phone:
        request.phone = phone.group()[:40]
    db.commit()

    def events():
        with SessionLocal() as session:
            try:
                settings = load_settings(session)
                recent = session.scalars(
                    select(Message)
                    .where(Message.conversation_id == conversation_id)
                    .order_by(Message.id.desc())
                    .limit(HISTORY)
                ).all()[::-1]
                while recent[0].role != "customer":
                    recent.pop(0)
                history = [
                    {"role": "user" if m.role == "customer" else "assistant", "content": m.content}
                    for m in recent
                ]
                matches = rag.answers(session, data.content, settings.business_hours)
                asked_back = any(m.role != "customer" and "?" in m.content for m in recent[-2:])
                events_ = ai.small_talk(data.content, matches, asked_back)
                if events_ is None:
                    # Include the previous question so follow-ups like "how much is it?" retrieve well.
                    query = "\n".join([m.content for m in recent if m.role == "customer"][-2:])
                    system = ai.system_prompt(settings, rag.search(session, query, pad=True))
                    events_ = ai.reply(settings.ai_model, system, history, matches)
                for kind, value in events_:
                    if kind == "delta":
                        yield sse("delta", {"text": value})
                        continue
                    escalate = value.pop("escalate")
                    markers = value.pop("markers", ())
                    message = Message(conversation_id=conversation_id, role="assistant", **value)
                    session.add(message)
                    # The bot handed over (only Groq replies can): make the request staff will see.
                    handover = escalate and not value["backup"] and ai.ESCALATE in markers
                    if handover and not open_escalation(session, conversation_id):
                        chat_row = session.get(Conversation, conversation_id)
                        found = PHONE.search("\n".join(m.content for m in recent if m.role == "customer"))
                        session.add(Escalation(
                            conversation_id=conversation_id,
                            name=chat_row.customer_name or "Chat visitor",
                            email=chat_row.customer_email,
                            phone=found.group()[:40] if found else "",
                            issue=data.content,
                        ))
                        chat_row.status = "escalated"
                    session.commit()
                    yield sse("done", {
                        "message_id": message.id,
                        "content": message.content,
                        "answered": message.answered,
                        "backup": message.backup,
                        "escalate": escalate,
                    })
            except Exception as e:
                if not isinstance(e, ai.AIError):  # AI errors are logged where they happen
                    log.exception("Chat failed")
                log.error("No AI reply for conversation %s", conversation_id)
                session.rollback()
                session.get(Message, question.id).answered = False  # counts as unanswered
                session.commit()
                yield sse("error", {"message": ai.ERROR_TEXT})

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
