from collections import Counter
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import Conversation, Escalation, Feedback, Message, now


def summary(db: Session, days: int) -> dict:
    count = lambda stmt: db.scalar(stmt) or 0
    conversations = count(select(func.count(Conversation.id)))
    messages = count(select(func.count(Message.id)))
    escalated_ids = select(Escalation.conversation_id)
    # AI-resolved: marked resolved, never escalated, and no human reply was needed.
    ai_resolved = count(
        select(func.count(Conversation.id)).where(
            Conversation.status == "resolved",
            Conversation.id.not_in(escalated_ids),
            Conversation.id.not_in(select(Message.conversation_id).where(Message.role == "agent")),
        )
    )
    rating = db.scalar(select(func.avg(Feedback.rating)))
    tokens_in, tokens_out = db.execute(
        select(func.sum(Message.input_tokens), func.sum(Message.output_tokens))
    ).one()

    since = (now() - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    per_day = Counter(
        d.date().isoformat()
        for d in db.scalars(select(Conversation.created_at).where(Conversation.created_at >= since))
    )
    asked = Counter(
        " ".join(text.lower().split()).rstrip("?!. ")
        for text in db.scalars(
            select(Message.content).where(Message.role == "customer", Message.created_at >= since)
        )
    )
    return {
        "total_conversations": conversations,
        "total_messages": messages,
        "ai_resolved": ai_resolved,
        "escalated": count(select(func.count(func.distinct(Escalation.conversation_id)))),
        "pending_escalations": count(
            select(func.count(Escalation.id)).where(Escalation.status == "pending")
        ),
        "unanswered_questions": count(
            select(func.count(Message.id)).where(Message.answered.is_(False))
        ),
        "avg_messages": round(messages / conversations, 1) if conversations else 0,
        "satisfaction": round(float(rating), 2) if rating is not None else None,
        "reported_answers": count(select(func.count(Feedback.id)).where(Feedback.reported)),
        "input_tokens": tokens_in or 0,
        "output_tokens": tokens_out or 0,
        "frequent_questions": [{"question": q, "count": c} for q, c in asked.most_common(10)],
        "trend": [
            {"date": day, "conversations": per_day.get(day, 0)}
            for day in ((since + timedelta(days=i)).date().isoformat() for i in range(days))
        ],
    }
