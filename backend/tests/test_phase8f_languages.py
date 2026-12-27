import pathlib
import re
import string

import pytest

from app.engine.messages import Message, render
from app.engine.translations import TEMPLATES, TERMS
from app.models.enums import Language
from tests.conftest import as_worker


def fields(template):
    return sorted((name, spec) for _, name, spec, _ in string.Formatter().parse(template) if name)


@pytest.mark.parametrize("language", ["hi", "mr"])
def test_every_message_exists_with_the_same_placeholders(language):
    assert set(TEMPLATES) == set(TERMS) == {x.value for x in Language}
    assert set(TEMPLATES[language]) == set(TEMPLATES["en"]) and set(TERMS[language]) == set(TERMS["en"])
    for code, text in TEMPLATES["en"].items():
        assert fields(TEMPLATES[language][code]) == fields(text), code
        assert re.search(r"[\u0900-\u097F]", TEMPLATES[language][code]), code


def test_every_code_used_by_the_engine_has_wording():
    source = "".join(p.read_text(encoding="utf-8") for p in pathlib.Path("app/engine").glob("*.py"))
    used = set(re.findall(r'"((?:alert|rec|risk|scenario)_[a-z_]+)"', source)) - {"rec_"}
    assert len(used) > 20 and used <= set(TEMPLATES["en"])


def test_rendering():
    m = Message("maximum_emi", {"amount": "4500.00"})
    assert "₹4,500" in render(m, "hi") and "किस्त" in render(m, "hi")
    assert "₹4,500" in render(m, "mr") and "हप्त्यासाठी" in render(m, "mr")


@pytest.mark.parametrize("worker", ["ravi", "meena", "arjun", "fatima", "suresh", "kavita", "imran"])
def test_language_never_changes_a_number(api, worker):
    a = api.post("/api/v1/assessments", json={"worker_id": worker}).json()["data"]["id"]

    def numbers(language):
        d = api.get(f"/api/v1/assessments/{a}/explanation", params={"language": language}).json()["data"]
        items = d["explanation"] + d["risks"] + d["recommendations"]
        return [(m["code"], m["params"], sorted(re.findall(r"\d[\d,.]*\d|\d", m["text"]))) for m in items]

    en = numbers("en")
    # Every rupee and percentage shown in English is shown unchanged in the other languages
    for other in ("hi", "mr"):
        assert numbers(other) == en


def test_worker_language_is_the_default(api):
    ravi = as_worker("ravi")
    api.post("/api/v1/assessments", json={"worker_id": "ravi"})
    recs = api.get("/api/v1/recommendations/ravi", headers=ravi).json()["data"]["recommendations"]
    assert any("रखें" in m["text"] for m in recs)
    alerts = api.get("/api/v1/alerts/ravi", headers=ravi)
    assert alerts.status_code == 200 and "बचत" in alerts.json()["data"]["alerts"][0]["message"]["text"]
    assert api.get("/api/v1/alerts/ravi?language=fr").status_code == 422
