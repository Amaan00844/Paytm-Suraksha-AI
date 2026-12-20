const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001").replace(/\/+$/, "");

export interface PolicyClause {
  clause_id: string;
  title: string;
  page: number;
  text: string;
}

export interface Policy {
  policy_id: string;
  name: string;
  premium_display: string;
  sum_insured: string;
  target_segment: string;
  clauses: PolicyClause[];
}

export interface RecommendResponse {
  should_offer: boolean;
  route_type?: "sachet" | "specialist_partner" | "low_risk_skip";
  partner_category?: string;
  policy: Policy | null;
  detected_intent: string;
  detected_merchant: string;
  detected_amount_inr: number;
  confidence: number;
  risk_reason: string;
  headline: string;
  cta_note: string;
  ai_summary: string;
  citations: PolicyClause[];
  used_llm: boolean;
  latency_ms?: number;
  model?: string;
}

export interface MerchantAutoFlexDay {
  day: string;
  upi_volume_inr: number;
  fee_deducted_inr: number;
  stock_cover_inr: number;
  tier: string;
  status: "ZERO_CHARGE_ACTIVE" | "AUTO_UPGRADED" | "CAPPED_ACTIVE" | "UNDERINSURED" | "ACTIVE";
}

export interface MerchantAutoFlexResponse {
  auto_flex_enabled: boolean;
  max_daily_cap_inr: number;
  days: MerchantAutoFlexDay[];
  summary: {
    total_upi_inr: number;
    total_fee_inr: number;
    effective_fee_pct: number;
    upgraded_days: number;
    zero_days: number;
    capped_days: number;
    policy_continuity: string;
  };
  soundbox_flex_alert: string;
}

export interface MerchantUnderwriteResponse {
  policy_id: string;
  tier_name: string;
  shop_type: string;
  daily_premium_inr: number;
  effective_upi_fee_pct: number;
  deduction_model: string;
  coverage_breakdown: {
    stock_fire_flood_burglary_inr: number;
    soundbox_pos_replacement: string;
    staff_accident_cover_inr: number;
  };
  top_risks: string[];
  soundbox_script: string;
  used_llm: boolean;
  latency_ms?: number;
  model?: string;
}

export interface CopilotResponse {
  answer: string;
  citations: PolicyClause[];
  policy_name: string;
  used_llm: boolean;
  latency_ms?: number;
  model?: string;
}

export interface AttachedEvidenceItem {
  filename: string;
  category: string;
  kind: "pdf" | "image" | "text";
  extracted_chars: number;
  ocr_status: string;
}

export interface ClaimPrecheckResponse {
  readiness_score: number;
  status: "READY" | "ACTION_NEEDED" | "LIKELY_EXCLUDED";
  summary: string;
  extracted_fields: {
    vendor_or_hospital: string;
    amount_inr: string;
    date: string;
    items_or_diagnosis: string;
  };
  missing_items: string[];
  exclusion_flags: string[];
  cited_clauses: PolicyClause[];
  credential_checks?: {
    gstin_format_ok: boolean;
    gstin_note: string;
    nmc_format_ok: boolean | null;
    nmc_note: string;
    live_registry_queried: boolean;
    disclaimer: string;
  };
  extracted_text_preview?: string;
  source_filename?: string | null;
  attached_evidence?: AttachedEvidenceItem[];
  used_llm: boolean;
  latency_ms?: number;
  model?: string;
}

export interface LedgerPolicy {
  cert_id: string;
  policy_id: string;
  policy_name: string;
  holder_type: string;
  merchant_or_context: string;
  premium_display: string;
  sum_insured: string;
  consent_ref: string;
  status: "ACTIVE" | "CANCELLED";
  created_at: string;
}

export interface LedgerClaim {
  claim_id: string;
  policy_id: string;
  policy_name: string;
  vendor_or_hospital: string;
  amount_inr: string;
  readiness_score: number;
  status: string;
  created_at: string;
}

export const API_BASE_URL = API_BASE;

export interface AuditLogEntry {
  id: number;
  event_type: string;
  ref_id: string;
  detail: string;
  created_at: string;
}

export interface LedgerResponse {
  policies: LedgerPolicy[];
  claims: LedgerClaim[];
  audit_logs?: AuditLogEntry[];
}

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Request failed (${res.status})`);
  }
  return res.json();
}

export async function postJson<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Request failed (${res.status})`);
  }
  return res.json();
}

export async function postFormData<T>(path: string, formData: FormData): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Upload failed (${res.status})`);
  }
  return res.json();
}
