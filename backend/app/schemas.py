from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import field_validator, model_validator
from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, StringConstraints


def Text(max_length: int, min_length: int = 1):
    return Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length),
    ]


UTC = Annotated[datetime, PlainSerializer(lambda d: d.replace(tzinfo=timezone.utc).isoformat())]
Email = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
]
Color = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]

ConversationStatus = Literal["open", "resolved", "escalated", "closed"]
EscalationStatus = Literal["pending", "in_progress", "resolved"]
Category = Literal["business", "product", "pricing", "policy", "general"]


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class KnowledgeIn(BaseModel):
    category: Category = "general"
    title: Text(200)
    content: Text(20_000)


class KnowledgeOut(Out, KnowledgeIn):
    id: int
    created_at: UTC
    updated_at: UTC


class FAQIn(BaseModel):
    question: Text(500)
    answer: Text(5000)
    category: Text(100, 0) = ""


class FAQOut(Out, FAQIn):
    id: int
    created_at: UTC
    updated_at: UTC


RULES = """Follow these rules strictly:
- Answer ONLY from the business information, Knowledge Base and FAQs provided. Never invent prices, timings, delivery areas, offers or policies.
- If the answer is not there, say "I'm not sure about that. Would you like to talk to our team?" Never guess.
- Keep replies short: 1-3 sentences, friendly and professional.
- Reply in the customer's language: English, Urdu or Roman Urdu.
- Answer every part of the question. If the customer asks two things, answer both.
- Only talk about this business. Politely decline politics, religion, other companies and general knowledge.
- Never ask for passwords, card numbers or bank details.
- Never promise refunds, discounts or exceptions; pass these to the team.
- If the customer is angry or upset, apologise once, stay calm and offer human support.
- For orders and bookings, collect name, phone number, item or service, and address or time, then confirm all details before finishing."""

ESCALATION = """Hand over to a human when the customer asks for a person, manager or call back; is angry, complains, or asks for a refund or discount; has a problem with an order, payment or delivery; confirms an order or booking; or asks the same question twice without a good answer.
When handing over, say "I'm connecting you with our team. They will reply as soon as possible." and ask for name and phone number if missing."""


class SettingsData(BaseModel):
    bot_name: Text(60) = "Support Assistant"
    welcome_message: Text(500) = "Hi! How can I help you today?"
    primary_color: Color = "#4f46e5"
    widget_position: Literal["right", "left"] = "right"
    tone: Literal["professional", "friendly", "concise"] = "professional"
    business_name: Text(120, 0) = ""
    business_info: Text(5000, 0) = ""
    support_email: Text(200, 0) = ""
    support_phone: Text(40, 0) = ""
    business_hours: Text(300, 0) = ""
    escalation_instructions: Text(2000, 0) = ESCALATION
    system_instructions: Text(4000, 0) = RULES
    ai_model: Literal["openai/gpt-oss-120b", "openai/gpt-oss-20b"] = "openai/gpt-oss-20b"

    @field_validator("ai_model", mode="before")
    @classmethod
    def replace_claude_model(cls, value):  # settings saved before the switch to Groq
        return "openai/gpt-oss-20b" if str(value).startswith("claude-") else value


class WidgetConfig(BaseModel):
    bot_name: str
    welcome_message: str
    primary_color: str
    widget_position: str
    business_name: str
    support_email: str
    support_phone: str
    business_hours: str


class MessageOut(Out):
    id: int
    role: str
    content: str
    backup: bool
    created_at: UTC


class ConversationOut(Out):
    id: str
    status: str
    customer_name: str
    customer_email: str
    created_at: UTC
    updated_at: UTC


class ConversationDetail(ConversationOut):
    messages: list[MessageOut]


class StatusIn(BaseModel):
    status: ConversationStatus


class EscalationIn(BaseModel):
    conversation_id: Text(36)
    name: Text(100)
    email: Email | Literal[""] = ""
    phone: Text(40, 0) = ""
    issue: Text(5000)

    @model_validator(mode="after")
    def reachable(self):
        if not (self.email or self.phone):
            raise ValueError("Enter a phone number or an email")
        return self


class EscalationOut(Out):
    id: int
    conversation_id: str
    name: str
    email: str
    phone: str
    issue: str
    status: str
    created_at: UTC
    updated_at: UTC


class EscalationStatusIn(BaseModel):
    status: EscalationStatus


class ReplyIn(BaseModel):
    content: Text(5000)


class ChatIn(BaseModel):
    content: Text(2000)


class FeedbackIn(BaseModel):
    conversation_id: Text(36)
    message_id: int
    rating: int = Field(ge=1, le=5)
    comment: Text(2000, 0) = ""
    reported: bool = False
