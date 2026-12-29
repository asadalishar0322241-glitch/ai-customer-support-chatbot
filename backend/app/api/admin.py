from fastapi import APIRouter, Depends, Form, HTTPException, Query, UploadFile
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .. import analytics, documents
from .. import schemas as s
from ..database import get_db
from ..models import FAQ, Conversation, Escalation, KnowledgeEntry, Message, Setting, now
from ..security import require_admin

router = APIRouter(prefix="/api/admin", dependencies=[Depends(require_admin)])


def get_or_404(db: Session, model, id):
    row = db.get(model, id)
    if row is None:
        raise HTTPException(404, f"{model.__name__} not found")
    return row


def load_settings(db: Session) -> s.SettingsData:
    row = db.get(Setting, 1)
    return s.SettingsData(**(row.data if row else {}))


def crud(path: str, model, In, Out, search_fields):
    """List/search, create, update, delete for simple content tables."""

    def list_items(
        q: str = Query("", max_length=200),
        category: str = Query("", max_length=100),
        limit: int = Query(100, ge=1, le=500),
        offset: int = Query(0, ge=0),
        db: Session = Depends(get_db),
    ):
        stmt = select(model).order_by(model.updated_at.desc())
        if q:
            stmt = stmt.where(or_(*(f.icontains(q, autoescape=True) for f in search_fields)))
        if category:
            stmt = stmt.where(model.category == category)
        return db.scalars(stmt.limit(limit).offset(offset)).all()

    def create(data: In, db: Session = Depends(get_db)):
        row = model(**data.model_dump())
        db.add(row)
        db.commit()
        return row

    def update(item_id: int, data: In, db: Session = Depends(get_db)):
        row = get_or_404(db, model, item_id)
        for key, value in data.model_dump().items():
            setattr(row, key, value)
        db.commit()
        return row

    def delete(item_id: int, db: Session = Depends(get_db)):
        db.delete(get_or_404(db, model, item_id))
        db.commit()

    router.add_api_route(path, list_items, methods=["GET"], response_model=list[Out])
    router.add_api_route(path, create, methods=["POST"], response_model=Out, status_code=201)
    router.add_api_route(path + "/{item_id}", update, methods=["PUT"], response_model=Out)
    router.add_api_route(path + "/{item_id}", delete, methods=["DELETE"], status_code=204)


crud("/knowledge", KnowledgeEntry, s.KnowledgeIn, s.KnowledgeOut,
     [KnowledgeEntry.title, KnowledgeEntry.content])
crud("/faqs", FAQ, s.FAQIn, s.FAQOut, [FAQ.question, FAQ.answer])


@router.post("/knowledge/upload", response_model=list[s.KnowledgeOut], status_code=201)
def upload(
    file: UploadFile,
    category: s.Category = Form("general"),
    db: Session = Depends(get_db),
):
    data = file.file.read(documents.MAX_BYTES + 1)
    if len(data) > documents.MAX_BYTES:
        raise HTTPException(413, "File is larger than 5 MB")
    name = (file.filename or "").replace("\\", "/").rsplit("/", 1)[-1][:150]
    try:
        parts = documents.chunks(documents.extract(name, data))
    except ValueError as e:
        raise HTTPException(422, str(e))
    rows = [
        KnowledgeEntry(category=category, title=f"{name} ({i}/{len(parts)})", content=part)
        for i, part in enumerate(parts, 1)
    ]
    db.add_all(rows)
    db.commit()
    return rows


@router.get("/settings", response_model=s.SettingsData)
def get_settings(db: Session = Depends(get_db)):
    return load_settings(db)


@router.put("/settings", response_model=s.SettingsData)
def put_settings(data: s.SettingsData, db: Session = Depends(get_db)):
    row = db.get(Setting, 1) or Setting(id=1)
    row.data = data.model_dump()
    db.add(row)
    db.commit()
    return data


@router.get("/conversations", response_model=list[s.ConversationOut])
def conversations(
    q: str = Query("", max_length=200),
    status: s.ConversationStatus | None = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    stmt = select(Conversation).order_by(Conversation.updated_at.desc())
    if status:
        stmt = stmt.where(Conversation.status == status)
    if q:
        stmt = stmt.where(
            or_(
                Conversation.customer_name.icontains(q, autoescape=True),
                Conversation.customer_email.icontains(q, autoescape=True),
                Conversation.messages.any(Message.content.icontains(q, autoescape=True)),
            )
        )
    return db.scalars(stmt.limit(limit).offset(offset)).all()


@router.get("/conversations/{conversation_id}", response_model=s.ConversationDetail)
def conversation(conversation_id: str, db: Session = Depends(get_db)):
    return get_or_404(db, Conversation, conversation_id)


@router.patch("/conversations/{conversation_id}", response_model=s.ConversationOut)
def set_conversation_status(conversation_id: str, data: s.StatusIn, db: Session = Depends(get_db)):
    row = get_or_404(db, Conversation, conversation_id)
    row.status = data.status
    db.commit()
    return row


@router.delete("/conversations/{conversation_id}", status_code=204)
def delete_conversation(conversation_id: str, db: Session = Depends(get_db)):
    db.delete(get_or_404(db, Conversation, conversation_id))
    db.commit()


@router.post("/conversations/{conversation_id}/reply", response_model=s.MessageOut, status_code=201)
def reply(conversation_id: str, data: s.ReplyIn, db: Session = Depends(get_db)):
    row = get_or_404(db, Conversation, conversation_id)
    message = Message(conversation_id=row.id, role="agent", content=data.content)
    row.updated_at = now()
    db.add(message)
    db.commit()
    return message


@router.get("/escalations", response_model=list[s.EscalationOut])
def escalations(status: s.EscalationStatus | None = None, db: Session = Depends(get_db)):
    stmt = select(Escalation).order_by(Escalation.created_at.desc())
    if status:
        stmt = stmt.where(Escalation.status == status)
    return db.scalars(stmt.limit(500)).all()


@router.patch("/escalations/{escalation_id}", response_model=s.EscalationOut)
def set_escalation_status(
    escalation_id: int, data: s.EscalationStatusIn, db: Session = Depends(get_db)
):
    row = get_or_404(db, Escalation, escalation_id)
    row.status = data.status
    if data.status == "resolved":
        get_or_404(db, Conversation, row.conversation_id).status = "resolved"
    db.commit()
    return row


@router.get("/analytics")
def get_analytics(days: int = Query(14, ge=1, le=90), db: Session = Depends(get_db)):
    return analytics.summary(db, days)
