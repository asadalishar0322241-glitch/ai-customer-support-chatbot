"""Pick the knowledge entries and FAQs that fit a question, by simple keyword match."""
import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import FAQ, KnowledgeEntry

IGNORE = set(
    "a an and are be can do does for how i in is it long me my of on or our the to we what when "
    "where which who will with you your "
    "aap ap apka apki bhi hai hain he hn hota hoti hy ka kab ke ki kitna kitne kitni ko kya main "
    "mein mera meri se".split()
)
# English and Roman Urdu words that mean the same thing.
SAME = {
    word: group.split()[0]
    for group in (
        "hour time open opening close closing closed timing khulta khulti khulte khula band",
        "return refund exchange wapis wapas wapsi",
        "deliver delivery shipping ship pohanch pohanchta pohanchti",
        "price cost rate qeemat qimat",
        "contact phone email number rabta",
        "payment pay paisay paise",
    )
    for word in group.split()
}


def keywords(text: str) -> set[str]:
    found = set()
    # "kitne ki" and "how much" ask for a price ("kitne din" does not).
    text = re.sub(r"\b(how much|kitn[aei](?! (din|der|time|baje))( (ka|ki|ke))?)\b", " price ", text.lower())
    for word in re.findall(r"\w+", text):
        if word in IGNORE:
            continue
        if word not in SAME and len(word) > 3 and word.endswith("s"):
            word = word[:-1]
        found.add(SAME.get(word, word))
    return found


def _documents(db: Session) -> list[tuple[str, str]]:
    docs = [(f.question, f"Q: {f.question}\nA: {f.answer}") for f in db.scalars(select(FAQ))]
    return docs + [(e.title, f"{e.title} ({e.category})\n{e.content}") for e in db.scalars(select(KnowledgeEntry))]


def _score(wanted: set[str], title: str, text: str) -> int:
    # A match in the question or title counts double.
    return len(wanted & keywords(title)) + len(wanted & keywords(text))


def answers(db: Session, question: str, hours: str = "") -> list[str]:
    """For backup replies: the best entries for every part of a question ("X and Y?")."""
    docs = _documents(db)
    if hours:
        docs.append(("business hours", f"Q: business hours\nA: Our business hours: {hours}"))
    found = []
    for part in re.split(r"[?.!;,&]|\b(?:and|aur)\b", question.lower()):
        scores = [(_score(keywords(part), title, text), text) for title, text in docs]
        best = max((score for score, _ in scores), default=0)
        found += [text for score, text in scores if best and score == best and text not in found]
    return found[:4]


def search(db: Session, query: str, limit: int = 3, pad: bool = False) -> list[str]:
    """Best matches first. pad=True fills up to the limit, for wording the keywords miss."""
    wanted = keywords(query)
    scored = [(_score(wanted, title, text), text) for title, text in _documents(db)]
    scored.sort(key=lambda item: item[0], reverse=True)
    return [text for score, text in scored if score or pad][:limit]
