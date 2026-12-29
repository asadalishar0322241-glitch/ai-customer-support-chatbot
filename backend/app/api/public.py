"""Endpoints used by the customer widget."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import schemas as s
from ..database import get_db
from ..models import Conversation, Escalation, Feedback, Message
from ..security import rate_limit
from .admin import get_or_404, load_settings

router = APIRouter(prefix="/api")
limited = [Depends(rate_limit)]


@router.get("/widget/config", response_model=s.WidgetConfig)
def widget_config(db: Session = Depends(get_db)):
    return load_settings(db).model_dump()


@router.post("/conversations", status_code=201, dependencies=limited,
             response_model=s.ConversationOut)
def start_conversation(db: Session = Depends(get_db)):
    row = Conversation()
    db.add(row)
    db.commit()
    return row


@router.get("/conversations/{conversation_id}/messages", response_model=list[s.MessageOut])
def history(conversation_id: str, db: Session = Depends(get_db)):
    return get_or_404(db, Conversation, conversation_id).messages


def open_escalation(db: Session, conversation_id: str) -> Escalation | None:
    return db.scalar(
        select(Escalation).where(
            Escalation.conversation_id == conversation_id, Escalation.status != "resolved"
        )
    )


@router.post("/escalations", status_code=201, dependencies=limited)
def escalate(data: s.EscalationIn, db: Session = Depends(get_db)):
    conversation = get_or_404(db, Conversation, data.conversation_id)
    existing = open_escalation(db, conversation.id)
    if existing is None:
        existing = Escalation(**data.model_dump())
        db.add(existing)
    else:  # created by the chatbot: fill in the details the customer just gave
        for key, value in data.model_dump(exclude={"conversation_id"}).items():
            if value:
                setattr(existing, key, value)
    conversation.status = "escalated"
    conversation.customer_name = data.name
    conversation.customer_email = data.email
    db.commit()
    # No notification integration yet, so only promise what really happened.
    return {
        "id": existing.id,
        "message": "Your request has been saved for our support team to review.",
    }


@router.post("/feedback", status_code=204, dependencies=limited)
def feedback(data: s.FeedbackIn, db: Session = Depends(get_db)):
    message = db.get(Message, data.message_id)
    if (
        message is None
        or message.conversation_id != data.conversation_id
        or message.role == "customer"
    ):
        raise HTTPException(404, "Message not found")
    row = db.scalar(select(Feedback).where(Feedback.message_id == message.id)) or Feedback(
        message_id=message.id
    )
    row.rating, row.comment, row.reported = data.rating, data.comment, data.reported
    db.add(row)
    db.commit()
