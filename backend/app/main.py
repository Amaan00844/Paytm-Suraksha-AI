from typing import Optional
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.config import settings
from app.policy_engine import (
    answer_policy_question,
    extract_text_from_upload,
    load_policies,
    precheck_claim_document,
    recommend_moment_of_need,
    underwrite_merchant_sachet,
)

app = FastAPI(
    title="Paytm Suraksha AI — Contextual Micro-Insurance API",
    description="AI-native embedded insurance prototype for Paytm Build for India AI Hackathon (Insurance: from afterthought to default)",
    version="1.0.0",
)

origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RecommendRequest(BaseModel):
    scenario: str = Field(..., description="pharmacy | travel | electronics")
    merchant_name: str
    amount: float = Field(..., gt=0)
    city_tier: str = "Tier 2"
    language: str = "en"


class MerchantUnderwriteRequest(BaseModel):
    shop_type: str = "Kirana & General Store"
    daily_upi_volume: float = Field(4500, ge=100)
    staff_count: int = Field(2, ge=1, le=20)
    has_soundbox: bool = True


class CopilotRequest(BaseModel):
    policy_id: str
    question: str = Field(..., min_length=2)
    language: str = "en"


class ClaimTextRequest(BaseModel):
    policy_id: str
    document_text: str = Field(..., min_length=10)


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "service": "paytm-suraksha-ai",
        "llm_model": settings.NVIDIA_LLM_MODEL,
        "nvidia_configured": bool(settings.NVIDIA_API_KEY and settings.NVIDIA_API_KEY != "your_nvidia_api_key_here"),
    }


@app.get("/api/policies")
async def list_policies():
    return {"policies": load_policies()}


@app.post("/api/recommend")
async def api_recommend(req: RecommendRequest):
    return await recommend_moment_of_need(
        scenario=req.scenario,
        merchant_name=req.merchant_name,
        amount=req.amount,
        city_tier=req.city_tier,
        language=req.language,
    )


@app.post("/api/merchant/underwrite")
async def api_merchant_underwrite(req: MerchantUnderwriteRequest):
    return underwrite_merchant_sachet(
        shop_type=req.shop_type,
        daily_upi_volume=req.daily_upi_volume,
        staff_count=req.staff_count,
        has_soundbox=req.has_soundbox,
    )


@app.post("/api/copilot/ask")
async def api_copilot_ask(req: CopilotRequest):
    return await answer_policy_question(
        policy_id=req.policy_id,
        question=req.question,
        language=req.language,
    )


@app.post("/api/claims/precheck-text")
async def api_claims_precheck_text(req: ClaimTextRequest):
    try:
        return await precheck_claim_document(req.policy_id, req.document_text)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/claims/precheck-file")
async def api_claims_precheck_file(
    policy_id: str = Form(...),
    file: UploadFile = File(...),
):
    raw = await file.read()
    if len(raw) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File exceeds 10 MB limit.")
    text = extract_text_from_upload(file.filename or "document.txt", raw)
    if not text:
        raise HTTPException(
            status_code=400,
            detail="Could not extract readable text from this file. Please upload a text-based PDF or TXT bill.",
        )
    return await precheck_claim_document(policy_id, text)
