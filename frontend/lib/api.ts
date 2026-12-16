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
  policy: Policy;
  headline: string;
  cta_note: string;
  ai_summary: string;
  used_llm: boolean;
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
}

export interface CopilotResponse {
  answer: string;
  citations: PolicyClause[];
  policy_name: string;
  used_llm: boolean;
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
  used_llm: boolean;
}

export async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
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
