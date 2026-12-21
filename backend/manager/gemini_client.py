# manager/gemini_client.py
"""Client Gemini centralisé (SDK officiel `google-genai`)."""
import os
from typing import Any, Optional

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

api_key = os.getenv("GOOGLE_API_KEY")
if not api_key:
    raise ValueError("❌ GOOGLE_API_KEY manquante dans le fichier .env")

MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")

client = genai.Client(api_key=api_key)


class GeminiModel:
    """Petit wrapper : même interface pour tous les assistants.

    `contents` accepte un str ou une liste (str, types.Part...).
    Les réponses exposent `.text`.
    """

    def __init__(self, config: Optional[types.GenerateContentConfig] = None):
        self.config = config

    def generate_content(self, contents: Any, **config_overrides):
        return client.models.generate_content(
            model=MODEL_NAME, contents=contents, config=self._config(config_overrides)
        )

    async def generate_content_async(self, contents: Any, **config_overrides):
        return await client.aio.models.generate_content(
            model=MODEL_NAME, contents=contents, config=self._config(config_overrides)
        )

    def _config(self, overrides: dict) -> Optional[types.GenerateContentConfig]:
        if not overrides:
            return self.config
        base = self.config.model_dump(exclude_none=True) if self.config else {}
        return types.GenerateContentConfig(**{**base, **overrides})


# Modèle texte partagé par tous les assistants
model = GeminiModel()

# Modèle JSON pour l'extraction d'exercices (réponse structurée)
model_json = GeminiModel(types.GenerateContentConfig(response_mime_type="application/json"))

print("✅ Modèle Gemini configuré (manager/gemini_client.py)")
