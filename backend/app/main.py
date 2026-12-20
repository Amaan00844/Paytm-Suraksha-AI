import json
import re
from typing import List, Optional
import httpx
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.config import settings
from app.ledger import (
    activate_policy,
    cancel_policy,
    clear_all_ledger,
    get_policy_record,
    list_audit_logs,
    list_claims_ledger,
    list_policies_ledger,
    log_audit,
    submit_claim,
    trigger_parametric_travel_payout,
)
from app.pdf_gen import (
    generate_policy_certificate_pdf,
    generate_sample_bill_pdf,
    generate_sample_receipt_png,
)
from app.policy_engine import (
    answer_policy_question,
    extract_text_from_upload,
    get_policy_map,
    load_policies,
    precheck_claim_document,
    recommend_moment_of_need,
    simulate_merchant_autoflex,
    underwrite_merchant_sachet_ai,
)

app = FastAPI(
    title="Paytm Suraksha AI — Contextual Micro-Insurance API",
    description="AI-native embedded insurance prototype for Paytm Build for India AI Hackathon (Insurance: from afterthought to default)",
    version="2.1.0",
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
    scenario: str = Field("pharmacy", description="pharmacy | travel | electronics | life")
    merchant_name: str = "Apollo Pharmacy"
    amount: float = Field(4200, gt=0)
    city_tier: str = "Tier 2"
    language: str = "en"
    raw_text: Optional[str] = None


class MerchantUnderwriteRequest(BaseModel):
    shop_type: str = "Kirana & General Store"
    daily_upi_volume: float = Field(4500, ge=100)
    staff_count: int = Field(2, ge=1, le=20)
    has_soundbox: bool = True
    city_tier: str = "Tier 2"
    language: str = "en"


class MerchantAutoFlexRequest(BaseModel):
    daily_settlements: List[float] = Field(
        default=[3200, 4500, 0, 8500, 18500, 22000, 4200],
        min_length=1,
        max_length=7,
    )
    max_daily_cap_inr: int = Field(12, ge=5, le=12)
    auto_flex_enabled: bool = True
    base_tier_premium: int = Field(5, ge=5, le=12)
    language: str = "en"


class CopilotRequest(BaseModel):
    policy_id: str
    question: str = Field(..., min_length=2)
    language: str = "en"


class ClaimTextRequest(BaseModel):
    policy_id: str
    document_text: str = Field(..., min_length=10)


class ActivatePolicyRequest(BaseModel):
    policy_id: str
    holder_type: str = "consumer"
    merchant_or_context: str
    premium_display: Optional[str] = None
    sum_insured: Optional[str] = None


class SubmitClaimRequest(BaseModel):
    policy_id: str
    vendor_or_hospital: str
    amount_inr: str
    readiness_score: int = Field(..., ge=0, le=100)


class ConsentAuditRequest(BaseModel):
    granted: bool


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "service": "paytm-suraksha-ai",
        "version": "2.1.0",
        "llm_model": settings.NVIDIA_LLM_MODEL,
        "nvidia_configured": bool(
            settings.NVIDIA_API_KEY
            and settings.NVIDIA_API_KEY != "your_nvidia_api_key_here"
        ),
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
        raw_text=req.raw_text,
    )


@app.post("/api/merchant/underwrite")
async def api_merchant_underwrite(req: MerchantUnderwriteRequest):
    return await underwrite_merchant_sachet_ai(
        shop_type=req.shop_type,
        daily_upi_volume=req.daily_upi_volume,
        staff_count=req.staff_count,
        has_soundbox=req.has_soundbox,
        city_tier=req.city_tier,
        language=req.language,
    )


@app.post("/api/merchant/simulate-autoflex")
async def api_merchant_autoflex(req: MerchantAutoFlexRequest):
    return simulate_merchant_autoflex(
        daily_settlements=req.daily_settlements,
        max_daily_cap_inr=req.max_daily_cap_inr,
        auto_flex_enabled=req.auto_flex_enabled,
        base_tier_premium=req.base_tier_premium,
        language=req.language,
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
    try:
        text = extract_text_from_upload(file.filename or "document.txt", raw)
    except RuntimeError as exc:
        raise HTTPException(status_code=501, detail=str(exc))
    if not text:
        raise HTTPException(
            status_code=400,
            detail="Could not extract readable text from this file. Please upload a clearer JPG/PNG receipt photo, PDF, or TXT bill.",
        )
    return await precheck_claim_document(
        policy_id,
        text,
        source_filename=file.filename or "uploaded-bill",
    )


@app.post("/api/claims/precheck-bundle")
async def api_claims_precheck_bundle(
    policy_id: str = Form(...),
    notes: str = Form(""),
    categories: str = Form("[]"),
    files: List[UploadFile] = File(default=[]),
):
    """Audit multiple attached documents, receipts, PDFs, and accident photos together."""
    try:
        cat_list = json.loads(categories) if categories else []
    except Exception:
        cat_list = []

    evidence_items = []
    combined_sections = []

    if notes and notes.strip():
        combined_sections.append(f"=== USER CLAIM / ACCIDENT DESCRIPTION ===\n{notes.strip()[:2500]}")
        evidence_items.append({
            "filename": "Typed description / notes",
            "category": "Claim / Accident Notes",
            "kind": "text",
            "extracted_chars": len(notes.strip()),
            "ocr_status": "included",
        })

    for idx, f in enumerate(files[:8]):
        raw = await f.read()
        if len(raw) > 10 * 1024 * 1024:
            raise HTTPException(status_code=413, detail=f"{f.filename} exceeds 10 MB limit.")
        fname = f.filename or f"document-{idx + 1}"
        category = str(cat_list[idx]) if idx < len(cat_list) else "Supporting Document"
        lower = fname.lower()
        is_image = lower.endswith((".png", ".jpg", ".jpeg", ".webp", ".heic", ".bmp", ".tif", ".tiff"))
        is_pdf = lower.endswith(".pdf")
        kind = "image" if is_image else "pdf" if is_pdf else "text"

        extracted = ""
        ocr_status = "ok"
        try:
            extracted = extract_text_from_upload(fname, raw)
        except RuntimeError:
            ocr_status = "ocr_unavailable"

        if extracted:
            combined_sections.append(f"=== ATTACHED [{category}] FILE: {fname} ===\n{extracted[:2500]}")
            evidence_items.append({
                "filename": fname,
                "category": category,
                "kind": kind,
                "extracted_chars": len(extracted),
                "ocr_status": "text_extracted",
            })
        elif is_image:
            # Visual photo (e.g., cracked screen, shop fire, accident scene) with little/no printed text
            size_kb = max(1, round(len(raw) / 1024))
            combined_sections.append(
                f"=== ATTACHED [{category}] PHOTO EVIDENCE: {fname} ({size_kb} KB image uploaded; visual scene/damage photo) ==="
            )
            evidence_items.append({
                "filename": fname,
                "category": category,
                "kind": "image",
                "extracted_chars": 0,
                "ocr_status": "photo_evidence_attached" if ocr_status == "ok" else "ocr_unavailable_photo_attached",
            })
        else:
            evidence_items.append({
                "filename": fname,
                "category": category,
                "kind": kind,
                "extracted_chars": 0,
                "ocr_status": "no_text_found",
            })

    combined_text = "\n\n".join(combined_sections).strip()
    if len(combined_text) < 10:
        raise HTTPException(
            status_code=400,
            detail="Please add at least one readable bill/PDF/photo or describe the claim/accident in the text box.",
        )

    result = await precheck_claim_document(
        policy_id,
        combined_text,
        source_filename=f"{len(files)} file(s) bundle" if files else None,
    )
    result["attached_evidence"] = evidence_items
    return result


@app.get("/api/tts")
async def api_tts(
    text: str = Query(..., min_length=1, max_length=600),
    lang: str = Query("en", pattern="^(en|hi|mr)$"),
):
    """Stream real natural MP3 audio for English, Hindi, and native Marathi Soundbox playback."""
    cleaned = re.sub(r"\[[A-Z]{3}-\d+\.\d+\]", "", text).strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Empty text")

    # Split into <=180-char chunks at punctuation/spaces so Google TTS never truncates
    words = cleaned.split()
    chunks = []
    cur = ""
    for w in words:
        if len(cur) + len(w) + 1 <= 175:
            cur = f"{cur} {w}".strip()
        else:
            if cur:
                chunks.append(cur)
            cur = w[:175]
    if cur:
        chunks.append(cur)

    mp3_parts = []
    async with httpx.AsyncClient(timeout=12.0) as client:
        for chunk in chunks[:5]:
            resp = await client.get(
                "https://translate.googleapis.com/translate_tts",
                params={"ie": "UTF-8", "client": "tw-ob", "tl": lang, "q": chunk},
                headers={"User-Agent": "Mozilla/5.0"},
            )
            if resp.status_code != 200 or not resp.content:
                raise HTTPException(status_code=502, detail=f"TTS upstream failed ({resp.status_code})")
            mp3_parts.append(resp.content)

    return Response(
        content=b"".join(mp3_parts),
        media_type="audio/mpeg",
        headers={"Cache-Control": "no-store"},
    )


@app.get("/api/claims/sample-bill.pdf")
async def api_sample_bill_pdf():
    pdf_bytes = generate_sample_bill_pdf()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="apollo-sample-gst-invoice.pdf"'},
    )


@app.get("/api/claims/sample-receipt.png")
async def api_sample_receipt_png():
    png_bytes = generate_sample_receipt_png()
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"Content-Disposition": 'attachment; filename="apollo-sample-receipt.png"'},
    )


@app.get("/api/ledger")
async def api_get_ledger():
    return {
        "policies": list_policies_ledger(),
        "claims": list_claims_ledger(),
        "audit_logs": list_audit_logs(),
    }


@app.post("/api/audit/consent")
async def api_audit_consent(req: ConsentAuditRequest):
    entry = log_audit(
        "CONSENT_GRANTED" if req.granted else "CONSENT_REVOKED",
        "DPDP-SESSION",
        "Explicit user opt-in granted for AI context check"
        if req.granted
        else "User revoked session DPDP consent",
    )
    return {"audit": entry}


@app.post("/api/policies/activate")
async def api_activate_policy(req: ActivatePolicyRequest):
    policy = get_policy_map().get(req.policy_id)
    if not policy:
        raise HTTPException(status_code=400, detail="Unknown policy_id")
    record = activate_policy(
        policy_id=req.policy_id,
        policy_name=policy["name"],
        holder_type=req.holder_type,
        merchant_or_context=req.merchant_or_context,
        premium_display=req.premium_display or policy["premium_display"],
        sum_insured=req.sum_insured or policy["sum_insured"],
    )
    return {"policy": record}


@app.get("/api/policies/{cert_id}/certificate.pdf")
async def api_policy_certificate_pdf(cert_id: str):
    record = get_policy_record(cert_id)
    if not record:
        raise HTTPException(status_code=404, detail="Policy certificate not found")
    policy_meta = get_policy_map().get(record["policy_id"], {})
    pdf_bytes = generate_policy_certificate_pdf(record, policy_meta)
    log_audit("CERT_DOWNLOADED", cert_id, f"Downloaded PDF certificate for {record['policy_name']}")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{cert_id}.pdf"'},
    )


@app.post("/api/policies/{cert_id}/trigger-parametric")
async def api_trigger_parametric(cert_id: str):
    claim = trigger_parametric_travel_payout(cert_id)
    if not claim:
        raise HTTPException(
            status_code=400,
            detail="Parametric delay payout is only eligible on an ACTIVE travel_shield policy.",
        )
    return {"claim": claim}


@app.post("/api/policies/{cert_id}/cancel")
async def api_cancel_policy(cert_id: str):
    updated = cancel_policy(cert_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Policy certificate not found")
    return {"policy": updated}


@app.post("/api/claims/submit")
async def api_submit_claim(req: SubmitClaimRequest):
    policy = get_policy_map().get(req.policy_id)
    if not policy:
        raise HTTPException(status_code=400, detail="Unknown policy_id")
    record = submit_claim(
        policy_id=req.policy_id,
        policy_name=policy["name"],
        vendor_or_hospital=req.vendor_or_hospital,
        amount_inr=req.amount_inr,
        readiness_score=req.readiness_score,
    )
    return {"claim": record}


@app.post("/api/ledger/reset")
async def api_reset_ledger():
    clear_all_ledger()
    return {"status": "cleared"}
