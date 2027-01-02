import base64
import io
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

import analysis
import server


@pytest.fixture(scope="module")
def client():
    with TestClient(server.app) as test_client:
        yield test_client


def register(client):
    token = client.post("/api/devices").json()["token"]
    return {"Authorization": f"Bearer {token}"}


def photo(size=(1600, 1200), exif=None):
    buffer = io.BytesIO()
    Image.new("RGB", size, (40, 160, 60)).save(buffer, "JPEG", **({"exif": exif} if exif else {}))
    return base64.b64encode(buffer.getvalue()).decode()


def scan(client, headers, image=None):
    return client.post(
        "/api/analyze-plant", json={"image_base64": image or photo()}, headers=headers
    )


def test_scans_need_a_token(client):
    assert client.get("/api/scans").status_code == 401
    assert client.get("/api/scans", headers={"Authorization": "Bearer nope"}).status_code == 401
    assert scan(client, {}).status_code == 401
    assert client.get("/api/scan-history").status_code == 404


def test_one_device_cannot_reach_another_devices_scan(client):
    mine, theirs = register(client), register(client)
    scan_id = scan(client, mine).json()["id"]

    assert client.get("/api/scans", headers=theirs).json() == []
    assert client.get(f"/api/scans/{scan_id}", headers=theirs).status_code == 404
    assert client.delete(f"/api/scans/{scan_id}", headers=theirs).status_code == 404
    client.delete("/api/scans", headers=theirs)

    assert client.get(f"/api/scans/{scan_id}", headers=mine).status_code == 200


def test_history_and_delete(client):
    me = register(client)
    first, second = scan(client, me).json(), scan(client, me).json()
    listed = client.get("/api/scans", headers=me).json()
    assert [s["id"] for s in listed] == [second["id"], first["id"]]
    assert "image_base64" not in listed[0]
    assert listed[0]["timestamp"].endswith("Z")

    assert client.delete(f"/api/scans/{first['id']}", headers=me).status_code == 204
    assert len(client.get("/api/scans", headers=me).json()) == 1
    assert client.delete("/api/scans", headers=me).status_code == 204
    assert client.get("/api/scans", headers=me).json() == []


def saved_device(client, headers):
    token_hash = server.hash_token(headers["Authorization"].removeprefix("Bearer "))
    return client.portal.call(server.db.devices.find_one, {"token_hash": token_hash})


def test_name_and_ip_are_saved_until_the_history_is_deleted(client):
    me, other = register(client), register(client)
    assert client.put("/api/profile", json={"name": "Asha"}).status_code == 401
    for headers, name in ((me, "  Asha  "), (other, "Ravi")):
        assert client.put("/api/profile", json={"name": name}, headers=headers).status_code == 204
    saved = saved_device(client, me)
    assert (saved["name"], saved["client_ip"]) == ("Asha", "testclient")

    # Deleting a single scan keeps the name, even when it is the last one.
    scan_id = scan(client, me).json()["id"]
    client.delete(f"/api/scans/{scan_id}", headers=me)
    assert saved_device(client, me)["name"] == "Asha"

    client.delete("/api/scans", headers=me)
    assert not {"name", "client_ip"} & saved_device(client, me).keys()
    assert saved_device(client, other)["name"] == "Ravi"


def test_a_name_can_be_sent_when_registering(client):
    token = client.post("/api/devices", json={"name": "Asha"}).json()["token"]
    saved = saved_device(client, {"Authorization": f"Bearer {token}"})
    assert (saved["name"], saved["client_ip"]) == ("Asha", "testclient")


@pytest.mark.parametrize("name", ["", "   ", "x" * 81, None])
def test_bad_names_are_refused(client, name):
    me = register(client)
    assert client.put("/api/profile", json={"name": name}, headers=me).status_code == 422


@pytest.mark.parametrize(
    "on_render, headers, expected",
    [
        (True, {"CF-Connecting-IP": "203.0.113.7", "X-Forwarded-For": "1.1.1.1"}, "203.0.113.7"),
        (True, {"X-Forwarded-For": "2001:db8::1, 10.0.0.1"}, "2001:db8::1"),
        (True, {"X-Forwarded-For": "made up"}, "testclient"),
        (False, {"CF-Connecting-IP": "203.0.113.7", "X-Forwarded-For": "1.1.1.1"}, "testclient"),
    ],
)
def test_client_ip(client, monkeypatch, on_render, headers, expected):
    if on_render:
        monkeypatch.setenv("RENDER", "true")
    else:
        monkeypatch.delenv("RENDER", raising=False)
    me = register(client)
    client.put("/api/profile", json={"name": "Asha"}, headers={**me, **headers})
    assert saved_device(client, me)["client_ip"] == expected


def test_sample_report_is_labelled(client):
    result = scan(client, register(client)).json()
    assert result["is_sample"] is True
    assert "sample report" in result["detailed_analysis"]


def test_stored_photo_is_smaller_and_has_no_location(client):
    exif = Image.Exif()
    exif.get_ifd(0x8825)[1] = "N"
    exif[0x010F] = "SecretCamera"
    source = photo((3000, 2000), exif)
    assert b"SecretCamera" in base64.b64decode(source)
    result = scan(client, register(client), source).json()
    raw = base64.b64decode(result["image_base64"].partition("base64,")[2])
    stored = Image.open(io.BytesIO(raw))
    assert max(stored.size) == 1280
    assert not stored.getexif()
    assert b"SecretCamera" not in raw


def test_unreadable_photos_are_refused(client):
    me = register(client)
    assert scan(client, me, "not a photo!").status_code == 400
    assert scan(client, me, base64.b64encode(b"plain text").decode()).status_code == 400
    assert scan(client, me, photo((9000, 6000))).status_code == 413


def test_daily_limits(client, monkeypatch):
    me = register(client)
    monkeypatch.setattr(server, "DAILY_SCANS_PER_DEVICE", 1)
    assert scan(client, me).status_code == 200
    assert scan(client, me).status_code == 429
    monkeypatch.setattr(server, "DAILY_SCANS_PER_DEVICE", 20)
    monkeypatch.setattr(server, "DAILY_SCANS_TOTAL", 0)
    assert scan(client, register(client)).status_code == 429


def test_scans_saved_before_the_new_sections_still_open(client):
    me = register(client)
    scan_id = scan(client, me).json()["id"]
    old = {"$unset": {"home_remedies": "", "medicine_fixes": ""}}
    client.portal.call(server.db.plant_scans.update_one, {"id": scan_id}, old)
    opened = client.get(f"/api/scans/{scan_id}", headers=me).json()
    assert opened["home_remedies"] == opened["medicine_fixes"] == []


def test_medicine_links_are_built_by_the_server(client, monkeypatch):
    medicine = {"name": "Neem oil & soap", "amazon_url": "https://example.com/made-up"}

    async def fake_ask(_):
        return json.dumps({**GOOD, "home_remedies": ["Wipe"], "medicine_fixes": [medicine]})

    monkeypatch.setenv("OPENAI_API_KEY", "test")
    monkeypatch.setattr(analysis, "_ask_openai", fake_ask)
    me = register(client)
    result = scan(client, me).json()
    assert result["home_remedies"] == ["Wipe"]
    url = "https://www.amazon.in/s?k=Neem+oil+%26+soap+for+plants&s=review-rank"
    assert result["medicine_fixes"] == [
        {"name": "Neem oil & soap", "how_to_use": "", "amazon_url": url}
    ]
    opened = client.get(f"/api/scans/{result['id']}", headers=me).json()
    assert opened["medicine_fixes"] == result["medicine_fixes"]


GOOD = {
    "is_plant": True,
    "plant_name": "Tomato",
    "health_status": "Healthy",
    "issues": [],
    "remedies": ["Keep going"],
    "detailed_analysis": "Looks good.",
}


@pytest.mark.parametrize(
    "reply, status",
    [
        (json.dumps(GOOD), 200),
        (f"```json\n{json.dumps(GOOD)}\n```", 200),
        (json.dumps({"is_plant": False}), 422),
        (json.dumps({**GOOD, "health_status": "Great"}), 502),
        ("Sorry, I can't help with that.", 502),
        (RuntimeError("key sk-secret rejected"), 502),
    ],
)
def test_ai_replies(client, monkeypatch, reply, status):
    async def fake_ask(_):
        if isinstance(reply, Exception):
            raise reply
        return reply

    monkeypatch.setenv("OPENAI_API_KEY", "test")
    monkeypatch.setattr(analysis, "_ask_openai", fake_ask)
    me = register(client)
    response = scan(client, me)
    assert response.status_code == status
    assert "sk-secret" not in response.text
    if status == 200:
        assert response.json()["plant_name"] == "Tomato"
        assert response.json()["is_sample"] is False
    else:
        assert client.get("/api/scans", headers=me).json() == []


def test_openai_request(client, monkeypatch):
    sent = {}

    def openai(request):
        sent["url"], sent["key"] = str(request.url), request.headers["Authorization"]
        sent["body"] = json.loads(request.content)
        if sent["key"] != "Bearer test":
            return httpx.Response(401, json={"error": {"message": "Bad key sk-secret"}})
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(GOOD)}}]})

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        analysis.httpx,
        "AsyncClient",
        lambda **options: real_client(transport=httpx.MockTransport(openai), **options),
    )
    monkeypatch.delenv("OPENAI_BASE_URL", raising=False)

    monkeypatch.setenv("OPENAI_API_KEY", " test\n")
    assert scan(client, register(client)).json()["plant_name"] == "Tomato"
    assert sent["url"] == "https://openrouter.ai/api/v1/chat/completions"
    image = sent["body"]["messages"][1]["content"][1]["image_url"]["url"]
    assert image.startswith("data:image/jpeg;base64,")

    monkeypatch.setenv("OPENAI_API_KEY", "wrong")
    refused = scan(client, register(client))
    assert refused.status_code == 502
    assert "sk-secret" not in refused.text
