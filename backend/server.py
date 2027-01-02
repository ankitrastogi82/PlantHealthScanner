import base64
import binascii
import hashlib
import io
import ipaddress
import logging
import os
import secrets
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, List

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from PIL import Image, ImageOps
from pydantic import BaseModel, Field, StringConstraints
from pymongo import ReturnDocument
from starlette.middleware.cors import CORSMiddleware

load_dotenv(Path(__file__).parent / ".env")

import analysis  # noqa: E402  (reads the environment loaded above)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("plant-health")

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 50_000_000
DAILY_SCANS_PER_DEVICE = int(os.getenv("DAILY_SCANS_PER_DEVICE") or 20)
DAILY_SCANS_TOTAL = int(os.getenv("DAILY_SCANS_TOTAL") or 200)


def connect():
    url = os.getenv("MONGO_URL")
    if url:
        from motor.motor_asyncio import AsyncIOMotorClient

        return AsyncIOMotorClient(url)
    from mongomock_motor import AsyncMongoMockClient

    logger.warning("MONGO_URL is not set: scans are lost when the server stops")
    return AsyncMongoMockClient()


client = connect()
db = client[os.getenv("DB_NAME") or "plant_health"]


@asynccontextmanager
async def lifespan(_: FastAPI):
    await db.devices.create_index("token_hash", unique=True)
    await db.plant_scans.create_index([("device_id", 1), ("timestamp", -1)])
    if analysis.is_sample_mode():
        logger.warning("No AI key is set: every photo gets the same sample report")
    yield
    client.close()


app = FastAPI(title="Plant Health Scanner API", lifespan=lifespan)
api = APIRouter(prefix="/api")


# ---------- Who is asking ----------
# Each installed app gets its own random token. Only a hash is stored, and every
# scan query below is filtered by the device that the token belongs to.

bearer = HTTPBearer(auto_error=False)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def current_device(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> str:
    device = credentials and await db.devices.find_one(
        {"token_hash": hash_token(credentials.credentials)}
    )
    if not device:
        raise HTTPException(401, "This app is not registered with the server")
    return device["id"]


def client_ip(request: Request) -> str | None:
    """The public address of the person's network, as seen by the server.

    On Render the direct connection comes from Render's proxy, which passes the real
    address on in a header. Anywhere else those headers could be made up by the
    caller, so they are ignored.
    """
    if os.getenv("RENDER"):
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0]
        for value in (request.headers.get("cf-connecting-ip", ""), forwarded):
            try:
                return str(ipaddress.ip_address(value.strip()))
            except ValueError:
                continue
    return request.client.host if request.client else None


class Profile(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


def profile_fields(profile: Profile, request: Request) -> dict:
    return {"name": profile.name, "client_ip": client_ip(request)}


class DeviceToken(BaseModel):
    token: str


@api.post("/devices", response_model=DeviceToken, status_code=201)
async def register_device(request: Request, profile: Profile | None = None):
    token = secrets.token_urlsafe(32)
    await db.devices.insert_one(
        {
            "id": str(uuid.uuid4()),
            "token_hash": hash_token(token),
            "created_at": datetime.now(timezone.utc),
            **(profile_fields(profile, request) if profile else {}),
        }
    )
    return DeviceToken(token=token)


@api.put("/profile", status_code=204)
async def save_profile(
    profile: Profile, request: Request, device_id: str = Depends(current_device)
):
    await db.devices.update_one({"id": device_id}, {"$set": profile_fields(profile, request)})
    return Response(status_code=204)


# ---------- Scans ----------


class AnalyzeRequest(BaseModel):
    image_base64: str = Field(min_length=1, max_length=MAX_IMAGE_BYTES * 4 // 3 + 100)


class ScanSummary(BaseModel):
    id: str
    plant_name: str
    health_status: str
    thumbnail: str
    is_sample: bool
    timestamp: datetime


class Scan(ScanSummary):
    issues: List[str]
    remedies: List[str]
    # Scans saved before these were added do not have them.
    home_remedies: List[str] = []
    medicine_fixes: List[analysis.MedicineFix] = []
    detailed_analysis: str
    image_base64: str


def to_jpeg_base64(image: Image.Image, max_side: int, quality: int) -> str:
    image = image.copy()
    image.thumbnail((max_side, max_side))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=quality)
    return base64.b64encode(buffer.getvalue()).decode()


def prepare_image(data: str) -> tuple[str, str]:
    """Returns (photo, thumbnail). Re-encoding drops location and camera details."""
    if data.startswith("data:"):
        data = data.partition("base64,")[2]
    try:
        raw = base64.b64decode(data, validate=True)
        image = Image.open(io.BytesIO(raw))
        if image.width * image.height > MAX_IMAGE_PIXELS:
            raise HTTPException(413, "That photo is too large. Please use a smaller one.")
        # Build a fresh image so that no metadata is carried over.
        image = ImageOps.exif_transpose(image).convert("RGB")
        image.info.clear()
        return to_jpeg_base64(image, 1280, 80), to_jpeg_base64(image, 240, 70)
    except (binascii.Error, ValueError, OSError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(400, "That file could not be read as a photo.")


async def count_scan(key: str) -> int:
    day = datetime.now(timezone.utc).date().isoformat()
    usage = await db.usage.find_one_and_update(
        {"_id": f"{day}:{key}"},
        {"$inc": {"count": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return usage["count"]


async def check_limits(device_id: str) -> None:
    if await count_scan(device_id) > DAILY_SCANS_PER_DEVICE:
        raise HTTPException(429, "You have reached today's scan limit. Try again tomorrow.")
    if await count_scan("total") > DAILY_SCANS_TOTAL:
        raise HTTPException(429, "The app is busy today. Please try again tomorrow.")


def as_data_uri(jpeg: str) -> str:
    return f"data:image/jpeg;base64,{jpeg}"


@api.get("/")
async def status():
    return {
        "message": "Plant Health Scanner API",
        "sample_mode": analysis.is_sample_mode(),
    }


@api.post("/analyze-plant", response_model=Scan)
async def analyze_plant(request: AnalyzeRequest, device_id: str = Depends(current_device)):
    photo, thumbnail = await run_in_threadpool(prepare_image, request.image_base64)
    await check_limits(device_id)
    try:
        report = await analysis.analyze(photo)
    except analysis.NotAPlantError:
        raise HTTPException(
            422, "I couldn't see a plant in that photo. Try a closer, brighter one."
        )
    except analysis.AnalysisError as exc:
        # The details stay in the server log. They can include account information.
        logger.error("Analysis failed: %s", exc)
        raise HTTPException(502, "The plant analysis did not work. Please try again.")

    scan = Scan(
        id=str(uuid.uuid4()),
        plant_name=report.plant_name,
        health_status=report.health_status,
        issues=report.issues,
        remedies=report.remedies,
        home_remedies=report.home_remedies,
        medicine_fixes=report.medicine_fixes,
        detailed_analysis=report.detailed_analysis,
        image_base64=as_data_uri(photo),
        thumbnail=as_data_uri(thumbnail),
        is_sample=analysis.is_sample_mode(),
        timestamp=datetime.now(timezone.utc),
    )
    await db.plant_scans.insert_one({**scan.model_dump(), "device_id": device_id})
    return scan


def with_timezone(doc: dict) -> dict:
    # MongoDB returns UTC times without a time zone, which phones read as local time.
    return {**doc, "timestamp": doc["timestamp"].replace(tzinfo=timezone.utc)}


@api.get("/scans", response_model=List[ScanSummary])
async def list_scans(device_id: str = Depends(current_device)):
    cursor = (
        db.plant_scans.find({"device_id": device_id}, {"image_base64": 0})
        .sort("timestamp", -1)
        .limit(50)
    )
    return [with_timezone(doc) for doc in await cursor.to_list(50)]


@api.get("/scans/{scan_id}", response_model=Scan)
async def get_scan(scan_id: str, device_id: str = Depends(current_device)):
    doc = await db.plant_scans.find_one({"id": scan_id, "device_id": device_id})
    if not doc:
        raise HTTPException(404, "That scan was not found.")
    return with_timezone(doc)


@api.delete("/scans/{scan_id}", status_code=204)
async def delete_scan(scan_id: str, device_id: str = Depends(current_device)):
    deleted = await db.plant_scans.delete_one({"id": scan_id, "device_id": device_id})
    if not deleted.deleted_count:
        raise HTTPException(404, "That scan was not found.")
    return Response(status_code=204)


@api.delete("/scans", status_code=204)
async def delete_all_scans(device_id: str = Depends(current_device)):
    await db.plant_scans.delete_many({"device_id": device_id})
    # Clearing the history also forgets who the person is. The app then asks again.
    await db.devices.update_one({"id": device_id}, {"$unset": {"name": "", "client_ip": ""}})
    return Response(status_code=204)


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Safe here: access needs the token, and no cookies are used.
    allow_methods=["*"],
    allow_headers=["*"],
)
