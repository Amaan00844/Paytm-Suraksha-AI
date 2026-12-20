import json
import re
from typing import Any, Dict, List, Optional
import httpx

from app.config import settings


class LLMClient:
    """Thin async client for NVIDIA NIM OpenAI-compatible Chat Completions."""

    def __init__(self) -> None:
        self._client: Optional[httpx.AsyncClient] = None

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                base_url=settings.NVIDIA_BASE_URL.rstrip("/"),
                timeout=httpx.Timeout(20.0, connect=8.0),
                headers={
                    "Authorization": f"Bearer {settings.NVIDIA_API_KEY}",
                    "Content-Type": "application/json",
                },
            )
        return self._client

    async def chat(
        self,
        messages: List[Dict[str, str]],
        max_tokens: int = 600,
        temperature: Optional[float] = None,
    ) -> str:
        if not settings.NVIDIA_API_KEY or settings.NVIDIA_API_KEY == "your_nvidia_api_key_here":
            raise RuntimeError("NVIDIA_API_KEY is not configured in .env")

        payload: Dict[str, Any] = {
            "model": settings.NVIDIA_LLM_MODEL,
            "messages": messages,
            "temperature": settings.LLM_TEMPERATURE if temperature is None else temperature,
            "max_tokens": max_tokens,
            "stream": False,
        }
        if "nemotron" in settings.NVIDIA_LLM_MODEL.lower():
            payload["chat_template_kwargs"] = {"enable_thinking": False}
        client = self._get_client()
        resp = await client.post("/chat/completions", json=payload)
        resp.raise_for_status()
        data = resp.json()
        return (data["choices"][0]["message"]["content"] or "").strip()

    async def chat_json(
        self,
        messages: List[Dict[str, str]],
        max_tokens: int = 700,
    ) -> Dict[str, Any]:
        raw = await self.chat(messages=messages, max_tokens=max_tokens, temperature=0.05)
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if not match:
            raise ValueError(f"Model did not return JSON: {raw[:200]}")
        return json.loads(match.group(0))


llm_client = LLMClient()
