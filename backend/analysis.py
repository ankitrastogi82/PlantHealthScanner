"""Turns a plant photo into a health report using OpenAI."""
import json
import os
from typing import List, Literal

from openai import AsyncOpenAI
from pydantic import BaseModel, ValidationError

HealthStatus = Literal[
    "Healthy", "Minor Issues", "Moderate Issues", "Severe Issues", "Critical"
]

SYSTEM_PROMPT = (
    "You are an expert botanist and plant pathologist. Analyze plant images and "
    "provide health assessments with specific remedies a home gardener can follow."
)

USER_PROMPT = """Look at this photo and reply with only a JSON object in this shape:
{
  "is_plant": true,
  "plant_name": "common name, or an empty string if you are not sure",
  "health_status": "Healthy | Minor Issues | Moderate Issues | Severe Issues | Critical",
  "issues": ["short description of each visible problem"],
  "remedies": ["one practical step each, most important first"],
  "detailed_analysis": "two or three short paragraphs, with care tips and prevention"
}
Set is_plant to false if the photo does not clearly show a plant or part of one.
Use an empty issues list for a healthy plant. Say so when the photo is not clear
enough to be certain. Do not use Markdown."""


class Report(BaseModel):
    is_plant: bool = True
    plant_name: str = ""
    health_status: HealthStatus
    issues: List[str] = []
    remedies: List[str] = []
    detailed_analysis: str = ""


class NotAPlantError(Exception):
    pass


class AnalysisError(Exception):
    pass


SAMPLE_REPORT = Report(
    plant_name="Sample plant",
    health_status="Moderate Issues",
    issues=[
        "Yellowing between the veins on older leaves",
        "Dry brown tips on several leaves",
    ],
    remedies=[
        "Check the soil 3 cm down and water only when it feels dry",
        "Feed with a balanced fertiliser every two weeks while it is growing",
        "Trim the brown tips with clean scissors",
    ],
    detailed_analysis=(
        "This is a sample report, not an analysis of your photo. The server has no "
        "AI key yet, so every photo gets this same text."
    ),
)


def is_sample_mode() -> bool:
    return not os.getenv("OPENAI_API_KEY")


def parse_report(text: str) -> Report:
    start, end = text.find("{"), text.rfind("}")
    try:
        data = json.loads(text[start : end + 1])
        if data.get("is_plant") is False:
            raise NotAPlantError()
        return Report(**data)
    except (ValueError, TypeError, AttributeError, ValidationError) as exc:
        raise AnalysisError("The AI reply was not in the expected format") from exc


async def _ask_openai(image_base64: str) -> str:
    async with AsyncOpenAI(timeout=90, max_retries=1) as client:
        reply = await client.chat.completions.create(
            model=os.getenv("OPENAI_MODEL") or "gpt-5.2",
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": USER_PROMPT},
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:image/jpeg;base64,{image_base64}"},
                        },
                    ],
                },
            ],
        )
    return reply.choices[0].message.content or ""


async def analyze(image_base64: str) -> Report:
    if is_sample_mode():
        return SAMPLE_REPORT
    try:
        text = await _ask_openai(image_base64)
    except Exception as exc:
        raise AnalysisError(f"The AI request failed: {exc}") from exc
    return parse_report(text)
