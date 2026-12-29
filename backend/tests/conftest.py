import os
import sys
from pathlib import Path

# Tests never touch a real database or a real AI account unless TEST_MONGO_URL is set.
# Empty values also stop a local .env file from filling these in.
os.environ["MONGO_URL"] = os.getenv("TEST_MONGO_URL", "")
os.environ["DB_NAME"] = "plant_health_test"
os.environ["OPENAI_API_KEY"] = ""
os.environ["EMERGENT_LLM_KEY"] = ""

sys.path.insert(0, str(Path(__file__).parent.parent))
