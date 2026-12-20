"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  FiShield,
  FiSmartphone,
  FiBriefcase,
  FiFileText,
  FiCheckCircle,
  FiAlertTriangle,
  FiXCircle,
  FiSend,
  FiUploadCloud,
  FiX,
  FiBookOpen,
  FiLock,
  FiGlobe,
  FiZap,
  FiCpu,
  FiTrendingUp,
  FiArrowDown,
  FiActivity,
  FiVolume2,
  FiLayers,
  FiRefreshCw,
  FiDownload,
  FiMic,
  FiMicOff,
  FiImage,
} from "react-icons/fi";
import {
  API_BASE_URL,
  ClaimPrecheckResponse,
  CopilotResponse,
  getJson,
  LedgerResponse,
  MerchantAutoFlexResponse,
  MerchantUnderwriteResponse,
  PolicyClause,
  postFormData,
  postJson,
  RecommendResponse,
} from "@/lib/api";

type Tab = "consumer" | "merchant" | "claims";

const SCENARIOS = [
  {
    id: "pharmacy",
    label: "Apollo Pharmacy (UPI Scan)",
    merchant: "Apollo Pharmacy",
    amount: 4200,
    policyId: "opd_health",
    rawText: "Paid Rs. 4,200 to Apollo Pharmacy via Paytm UPI for prescribed medicines and blood tests.",
    quickQuestions: [
      "Are protein powders or dental scaling covered?",
      "What documents do I need for an OPD claim?",
      "Is there any waiting period for accidents?",
    ],
  },
  {
    id: "travel",
    label: "IndiGo Flight Booking",
    merchant: "IndiGo Airlines",
    amount: 3850,
    policyId: "travel_shield",
    rawText: "Paid Rs. 3,850 to IndiGo Airlines (PNR: 6E4K9M) for Mumbai to Delhi flight via Paytm.",
    quickQuestions: [
      "How does the instant delay payout work?",
      "What if my flight is delayed by 45 minutes?",
      "What do I need if my checked bag is lost?",
    ],
  },
  {
    id: "electronics",
    label: "Smartphone Purchase",
    merchant: "Croma Retail",
    amount: 24999,
    policyId: "device_protect",
    rawText: "Paid Rs. 24,999 to Croma Retail via Paytm UPI for a new 5G smartphone.",
    quickQuestions: [
      "When does screen crack coverage start?",
      "Can I get it repaired at any local shop?",
      "Is phone theft covered?",
    ],
  },
  {
    id: "life",
    label: "Family Remittance (Micro-Life)",
    merchant: "Send Money Home",
    amount: 8000,
    policyId: "life_sachet",
    rawText: "Sent Rs. 8,000 monthly family support remittance to parents via Paytm UPI.",
    quickQuestions: [
      "Is natural death covered from Day 1?",
      "What documents does my nominee need?",
      "Is any medical test required?",
    ],
  },
  {
    id: "low_risk",
    label: "Swiggy Order (No-Pitch Test)",
    merchant: "Swiggy",
    amount: 450,
    policyId: "opd_health",
    rawText: "Paid Rs. 450 to Swiggy Instamart for pizza and cold coffee via Paytm UPI.",
    quickQuestions: [
      "Why didn't Paytm pitch insurance here?",
      "What documents do I need for an OPD claim?",
    ],
  },
];

const SAMPLE_CLAIMS = [
  {
    label: "Valid Pharmacy + Rx",
    policyId: "opd_health",
    text: "Apollo Pharmacy Tax Invoice #INV-2026-8841 | GSTIN: 27AABCA1234F1Z5 | Date: 14-Dec-2026 | Patient: Rajesh Sharma | Items: Augmentin 625mg, CBC Blood Test | Total Paid via Paytm UPI Ref 6349102938: Rs. 1,450 | Attached: Signed Prescription by Dr. A. Kulkarni (MBBS, MD, NMC Reg #MH-44912).",
  },
  {
    label: "Missing Rx & GSTIN",
    policyId: "opd_health",
    text: "Local Medical Store Rough Slip | Date: 14-Dec-2026 | Cash paid Rs. 850 for fever tablets and blood test. No GST number on slip. Doctor prescription not attached.",
  },
  {
    label: "Excluded Cosmetic Bill",
    policyId: "opd_health",
    text: "BrightSmile Dental Studio Tax Invoice #BS-901 | GSTIN: 27AADCB9876K1Z2 | Date: 14-Dec-2026 | Procedure: Cosmetic Teeth Whitening & Scaling + Whey Protein Supplement | Paid via UPI: Rs. 4,500.",
  },
  {
    label: "Flight Delay > 90m (Auto)",
    policyId: "travel_shield",
    text: "IndiGo Airlines Verified PNR Feed | Flight 6E-512 BOM-DEL | PNR: 6E99XQ | Date: 19-Dec-2026 | Actual departure delayed by 115 minutes (airline feed verified). Paid via Paytm: Rs. 3,850.",
  },
  {
    label: "Flight Delay 45m (Excluded)",
    policyId: "travel_shield",
    text: "IndiGo Airlines PNR Feed | Flight 6E-204 | Date: 19-Dec-2026 | Departure delayed by 45 minutes only. Ticket amount Rs. 3,200.",
  },
  {
    label: "Merchant Fire (Missing FIR)",
    policyId: "merchant_shield",
    text: "Shree Ganesh Kirana Store | Date: 18-Dec-2026 | Short-circuit fire damaged grocery stock worth Rs. 32,000. Paytm Soundbox intact. No police FIR or Fire Brigade report attached yet; no geo-tagged photos submitted.",
  },
  {
    label: "Life Claim (Missing Docs)",
    policyId: "life_sachet",
    text: "Nominee request for accidental demise benefit of Rs. 3,00,000. Insured KYC attached. Municipal Death Certificate and nominee bank/UPI details not attached yet.",
  },
];

const EVIDENCE_CATEGORIES = [
  "Valid Receipt / GST Invoice",
  "Doctor Prescription (NMC/MCI)",
  "Accident / Damage Photo",
  "Police FIR / Fire Report",
  "PIR / PNR Travel Proof",
  "Death Certificate",
  "KYC (Aadhaar / PAN)",
  "Payment / UPI Proof",
];

const POLICY_DOC_SLOTS: Record<
  string,
  Array<{ category: string; hint: string; accept: string; required?: boolean }>
> = {
  opd_health: [
    { category: "Valid Receipt / GST Invoice", hint: "PDF / PNG / JPG pharmacy or lab bill", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic", required: true },
    { category: "Doctor Prescription (NMC/MCI)", hint: "Signed Rx photo or PDF", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic", required: true },
    { category: "Payment / UPI Proof", hint: "Paytm UPI ref screenshot or text", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic", required: true },
  ],
  travel_shield: [
    { category: "PIR / PNR Travel Proof", hint: "Ticket / PNR delay feed (PDF/Image)", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic", required: true },
    { category: "Payment / UPI Proof", hint: "Booking payment proof", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic" },
  ],
  device_protect: [
    { category: "Valid Receipt / GST Invoice", hint: "Device invoice with IMEI (PDF/Image)", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic", required: true },
    { category: "Accident / Damage Photo", hint: "Cracked screen or liquid spill photo", accept: ".png,.jpg,.jpeg,.webp,.heic", required: true },
    { category: "Police FIR / Fire Report", hint: "Required only for theft or loss", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic" },
  ],
  merchant_shield: [
    { category: "Accident / Damage Photo", hint: "Shop fire / flood / burglary photo", accept: ".png,.jpg,.jpeg,.webp,.heic", required: true },
    { category: "Police FIR / Fire Report", hint: "FIR or Fire Brigade report (PDF/Image)", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic", required: true },
    { category: "Valid Receipt / GST Invoice", hint: "Damaged stock/Soundbox estimate", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic" },
  ],
  life_sachet: [
    { category: "Death Certificate", hint: "Municipal/Govt certificate (PDF/Image)", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic", required: true },
    { category: "KYC (Aadhaar / PAN)", hint: "Insured & nominee KYC", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic", required: true },
    { category: "Payment / UPI Proof", hint: "Nominee bank / UPI proof", accept: ".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic", required: true },
  ],
};

function ScrollReveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
      }`}
    >
      {children}
    </div>
  );
}

function LiveAiPill({ usedLlm, latencyMs }: { usedLlm?: boolean; latencyMs?: number }) {
  if (usedLlm === undefined) return null;
  if (usedLlm) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        Live AI {latencyMs ? `· ${(latencyMs / 1000).toFixed(1)}s` : ""}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
      Offline Fallback
    </span>
  );
}

let activeAudioEl: HTMLAudioElement | null = null;

function speakWithIndianVoice(
  text: string,
  language: "en" | "hi" | "mr",
  onStart?: () => void,
  onEnd?: () => void,
  onError?: (msg: string) => void
) {
  const cleaned = text.replace(/\[[A-Z]{3}-\d+\.\d+\]/g, "").trim();
  if (!cleaned) return;

  // Stop any previous playback cleanly
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.src = "";
    activeAudioEl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  // Primary: Real backend MP3 TTS (genuine native Marathi, Hindi & English — works even when OS voices are missing!)
  const url = `${API_BASE_URL}/api/tts?lang=${encodeURIComponent(language)}&text=${encodeURIComponent(cleaned.slice(0, 580))}`;
  const audio = new Audio(url);
  activeAudioEl = audio;
  onStart?.();

  const fallbackBrowserSpeak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onEnd?.();
      onError?.("Audio playback failed. Check network or browser sound.");
      return;
    }
    const synth = window.speechSynthesis;
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = language === "hi" ? "hi-IN" : language === "mr" ? "mr-IN" : "en-IN";
    utter.rate = 0.95;
    utter.onend = () => onEnd?.();
    utter.onerror = () => {
      onEnd?.();
      onError?.("Voice playback unavailable offline on this Mac.");
    };
    synth.resume();
    synth.speak(utter);
  };

  audio.onended = () => {
    if (activeAudioEl === audio) activeAudioEl = null;
    onEnd?.();
  };
  audio.onerror = () => {
    if (activeAudioEl === audio) activeAudioEl = null;
    fallbackBrowserSpeak();
  };
  audio.play().catch(() => {
    if (activeAudioEl === audio) activeAudioEl = null;
    fallbackBrowserSpeak();
  });
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("consumer");
  const [language, setLanguage] = useState<"en" | "hi" | "mr">("en");
  // DPDP Act 2023 compliant: NEVER pre-checked!
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Pipeline state
  const [genStage, setGenStage] = useState<0 | 1 | 2 | 3>(0);
  const [generatedPolicyCode, setGeneratedPolicyCode] = useState<string | null>(null);

  // Consumer state
  const [selectedScenario, setSelectedScenario] = useState(SCENARIOS[0]);
  const [usingCustomText, setUsingCustomText] = useState(false);
  const [customUpiText, setCustomUpiText] = useState(SCENARIOS[0].rawText);
  const [cityTier, setCityTier] = useState("Tier 2");
  const [recLoading, setRecLoading] = useState(false);
  const [recommendation, setRecommendation] = useState<RecommendResponse | null>(null);
  const [consumerActivatedCert, setConsumerActivatedCert] = useState<string | null>(null);

  // Copilot state
  const [copilotPolicyOverride, setCopilotPolicyOverride] = useState<string | null>(null);
  const [copilotQuery, setCopilotQuery] = useState("");
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotAnswer, setCopilotAnswer] = useState<CopilotResponse | null>(null);

  // Drawers
  const [drawerClause, setDrawerClause] = useState<PolicyClause | null>(null);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [ledger, setLedger] = useState<LedgerResponse>({ policies: [], claims: [], audit_logs: [] });

  // Merchant state
  const [shopType, setShopType] = useState("Kirana & General Store");
  const [dailyVolume, setDailyVolume] = useState(4500);
  const [staffCount, setStaffCount] = useState(2);
  const [hasSoundbox, setHasSoundbox] = useState(true);
  const [merchantLoading, setMerchantLoading] = useState(false);
  const [merchantQuote, setMerchantQuote] = useState<MerchantUnderwriteResponse | null>(null);
  const [merchantActivatedCert, setMerchantActivatedCert] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  // Merchant Auto-Flex dynamic daily tier state
  const [autoFlexEnabled, setAutoFlexEnabled] = useState(true);
  const [autoFlexMaxCap, setAutoFlexMaxCap] = useState<5 | 8 | 12>(12);
  const [autoFlexDays, setAutoFlexDays] = useState<number[]>([3200, 4500, 0, 8500, 18500, 22000, 4200]);
  const [autoFlexData, setAutoFlexData] = useState<MerchantAutoFlexResponse | null>(null);

  // Claims state
  const [claimPolicyId, setClaimPolicyId] = useState("opd_health");
  const [claimText, setClaimText] = useState(SAMPLE_CLAIMS[0].text);
  const [claimAttachments, setClaimAttachments] = useState<
    Array<{ id: string; file: File; category: string }>
  >([]);
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimResult, setClaimResult] = useState<ClaimPrecheckResponse | null>(null);
  const [submittedClaimId, setSubmittedClaimId] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const workspaceRef = useRef<HTMLDivElement>(null);
  const latestRecReqRef = useRef(0);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3500);
  };

  const refreshLedger = async () => {
    try {
      const data = await getJson<LedgerResponse>("/api/ledger");
      setLedger(data);
    } catch {
      // ignore initial offline failure
    }
  };

  useEffect(() => {
    refreshLedger();
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (total > 0) {
        setScrollProgress(Math.min(100, Math.round((window.scrollY / total) * 100)));
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const runMomentTrigger = async (
    sc = selectedScenario,
    lang = language,
    tier = cityTier,
    rawText = customUpiText,
    consentOverride = dpdpConsent
  ) => {
    if (!consentOverride) {
      setErrorMsg("Explicit DPDP Act consent is required before AI analyzes this payment context.");
      return;
    }
    const reqId = ++latestRecReqRef.current;
    setErrorMsg(null);
    setRecLoading(true);
    setConsumerActivatedCert(null);
    try {
      const data = await postJson<RecommendResponse>("/api/recommend", {
        scenario: sc.id,
        merchant_name: sc.merchant,
        amount: sc.amount,
        city_tier: tier,
        language: lang,
        raw_text: rawText.trim() || undefined,
      });
      if (reqId !== latestRecReqRef.current) return;
      setRecommendation(data);
      if (data.policy) {
        setCopilotPolicyOverride(data.policy.policy_id);
        setCopilotAnswer(null);
      } else {
        setCopilotAnswer(null);
      }
      if (data.detected_intent && data.detected_intent !== "none") {
        setGeneratedPolicyCode(
          `SURAKSHA-${data.detected_intent.slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
        );
      } else {
        setGeneratedPolicyCode("NO-PITCH-GUARD");
      }
    } catch (e: unknown) {
      if (reqId !== latestRecReqRef.current) return;
      setErrorMsg(e instanceof Error ? e.message : "Failed to generate recommendation");
    } finally {
      if (reqId === latestRecReqRef.current) {
        setRecLoading(false);
      }
    }
  };

  const handleTriggerParametric = async (certId: string) => {
    try {
      const res = await postJson<{ claim: { claim_id: string } }>(`/api/policies/${certId}/trigger-parametric`);
      await refreshLedger();
      showToast(`Auto-payout ${res.claim.claim_id}: ₹1,000 credited (zero paperwork)!`);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Parametric trigger failed");
    }
  };

  const handleGrantAndAnalyze = async () => {
    setDpdpConsent(true);
    postJson("/api/audit/consent", { granted: true }).then(refreshLedger).catch(() => {});
    setErrorMsg(null);
    setActiveTab("consumer");
    setGenStage(1);
    setTimeout(() => setGenStage(2), 350);
    await runMomentTrigger(selectedScenario, language, cityTier, customUpiText, true);
    setGenStage(3);
  };

  const handleGenerateSuraksha = async () => {
    if (!dpdpConsent) {
      setActiveTab("consumer");
      workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      setErrorMsg("Please tick DPDP Act consent (never pre-checked) or click 'Allow & Analyze' below.");
      return;
    }
    setGenStage(1);
    setTimeout(() => setGenStage(2), 350);
    await runMomentTrigger(selectedScenario, language, cityTier, customUpiText, true);
    setGenStage(3);
    workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleActivateConsumerPolicy = async () => {
    if (!recommendation?.policy) return;
    setErrorMsg(null);
    try {
      const res = await postJson<{ policy: { cert_id: string } }>("/api/policies/activate", {
        policy_id: recommendation.policy.policy_id,
        holder_type: "consumer",
        merchant_or_context: `${recommendation.detected_merchant} (₹${Math.round(
          recommendation.detected_amount_inr
        ).toLocaleString("en-IN")})`,
        premium_display: recommendation.policy.premium_display,
        sum_insured: recommendation.policy.sum_insured,
      });
      setConsumerActivatedCert(res.policy.cert_id);
      await refreshLedger();
      showToast(`Policy ${res.policy.cert_id} activated & saved to ledger!`);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Policy activation failed");
    }
  };

  const askCopilot = async (policyId: string, q: string) => {
    if (!q.trim()) return;
    setErrorMsg(null);
    setCopilotLoading(true);
    try {
      const data = await postJson<CopilotResponse>("/api/copilot/ask", {
        policy_id: policyId,
        question: q.trim(),
        language,
      });
      setCopilotAnswer(data);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Copilot query failed");
    } finally {
      setCopilotLoading(false);
    }
  };

  const runMerchantUnderwrite = async (lang = language) => {
    setErrorMsg(null);
    setMerchantLoading(true);
    setMerchantActivatedCert(null);
    try {
      const data = await postJson<MerchantUnderwriteResponse>("/api/merchant/underwrite", {
        shop_type: shopType,
        daily_upi_volume: dailyVolume,
        staff_count: staffCount,
        has_soundbox: hasSoundbox,
        city_tier: cityTier,
        language: lang,
      });
      setMerchantQuote(data);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Underwriting failed");
    } finally {
      setMerchantLoading(false);
    }
  };

  const getActiveSoundboxScript = (premium: number, tierName: string) => {
    if (language === "hi") {
      return `पेटीएम साउंडबॉक्स: आपका ${tierName} अब चालू है — केवल ₹${premium} प्रति सक्रिय दिन, दुकान बंद रहने पर शून्य शुल्क।`;
    }
    if (language === "mr") {
      return `पेटीएम साउंडबॉक्स: तुमचे ${tierName} आता सुरू झाले आहे — फक्त ₹${premium} प्रति सुरू दिवस, दुकान बंद असल्यास शून्य शुल्क.`;
    }
    return `Paytm Soundbox: Your ${tierName} is now active at rupees ${premium} per active UPI day, zero charge on closed days.`;
  };

  const handleActivateMerchantPolicy = async () => {
    if (!merchantQuote) return;
    setErrorMsg(null);
    try {
      const res = await postJson<{ policy: { cert_id: string } }>("/api/policies/activate", {
        policy_id: "merchant_shield",
        holder_type: "merchant",
        merchant_or_context: `${shopType} (${merchantQuote.tier_name})`,
        premium_display: `Rs. ${merchantQuote.daily_premium_inr} / active day`,
        sum_insured: `Rs. ${merchantQuote.coverage_breakdown.stock_fire_flood_burglary_inr.toLocaleString(
          "en-IN"
        )} Stock + Staff + Soundbox`,
      });
      setMerchantActivatedCert(res.policy.cert_id);
      await refreshLedger();
      showToast(`Vyapar Shield ${res.policy.cert_id} activated!`);
      playSoundboxAudio(
        getActiveSoundboxScript(merchantQuote.daily_premium_inr, merchantQuote.tier_name)
      );
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Merchant activation failed");
    }
  };

  const playSoundboxAudio = (script: string) => {
    speakWithIndianVoice(
      script,
      language,
      () => setSpeaking(true),
      () => setSpeaking(false),
      (msg) => showToast(msg)
    );
  };

  const addClaimFiles = (fileList: FileList | null, category: string) => {
    if (!fileList || fileList.length === 0) return;
    const additions = Array.from(fileList).map((f) => ({
      id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 7)}`,
      file: f,
      category,
    }));
    setClaimAttachments((prev) => [...prev, ...additions].slice(0, 8));
    setClaimResult(null);
    setSubmittedClaimId(null);
  };

  const runClaimPrecheck = async () => {
    setErrorMsg(null);
    setClaimLoading(true);
    setSubmittedClaimId(null);
    try {
      let data: ClaimPrecheckResponse;
      if (claimAttachments.length > 0) {
        const fd = new FormData();
        fd.append("policy_id", claimPolicyId);
        fd.append("notes", claimText);
        fd.append(
          "categories",
          JSON.stringify(claimAttachments.map((item) => item.category))
        );
        claimAttachments.forEach((item) => fd.append("files", item.file));
        data = await postFormData<ClaimPrecheckResponse>("/api/claims/precheck-bundle", fd);
      } else {
        data = await postJson<ClaimPrecheckResponse>("/api/claims/precheck-text", {
          policy_id: claimPolicyId,
          document_text: claimText,
        });
      }
      setClaimResult(data);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Claim pre-check failed");
    } finally {
      setClaimLoading(false);
    }
  };

  const handleSubmitClaim = async () => {
    if (!claimResult) return;
    setErrorMsg(null);
    try {
      const res = await postJson<{ claim: { claim_id: string } }>("/api/claims/submit", {
        policy_id: claimPolicyId,
        vendor_or_hospital: claimResult.extracted_fields.vendor_or_hospital,
        amount_inr: claimResult.extracted_fields.amount_inr,
        readiness_score: claimResult.readiness_score,
      });
      setSubmittedClaimId(res.claim.claim_id);
      await refreshLedger();
      showToast(`Claim ${res.claim.claim_id} submitted on fast-track!`);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Claim submission failed");
    }
  };

  const handleCancelPolicy = async (certId: string) => {
    try {
      await postJson(`/api/policies/${certId}/cancel`);
      await refreshLedger();
      showToast(`Policy ${certId} cancelled.`);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Cancel failed");
    }
  };

  const handleResetDemo = async () => {
    try {
      await postJson("/api/ledger/reset");
      await refreshLedger();
      setConsumerActivatedCert(null);
      setMerchantActivatedCert(null);
      setSubmittedClaimId(null);
      setDpdpConsent(false);
      setRecommendation(null);
      setCopilotAnswer(null);
      setClaimResult(null);
      setGenStage(0);
      setGeneratedPolicyCode(null);
      showToast("Demo ledger reset cleanly.");
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Reset failed");
    }
  };

  const runAutoFlexSim = async (
    days = autoFlexDays,
    cap = autoFlexMaxCap,
    enabled = autoFlexEnabled,
    lang = language
  ) => {
    try {
      const data = await postJson<MerchantAutoFlexResponse>("/api/merchant/simulate-autoflex", {
        daily_settlements: days,
        max_daily_cap_inr: cap,
        auto_flex_enabled: enabled,
        base_tier_premium: 5,
        language: lang,
      });
      setAutoFlexData(data);
    } catch {
      // silent during slider drags
    }
  };

  useEffect(() => {
    if (activeTab === "merchant") {
      if (!merchantQuote) runMerchantUnderwrite(language);
      runAutoFlexSim(autoFlexDays, autoFlexMaxCap, autoFlexEnabled, language);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, autoFlexEnabled, autoFlexMaxCap, language]);

  const activePolicyId =
    activeTab === "merchant"
      ? "merchant_shield"
      : copilotPolicyOverride || recommendation?.policy?.policy_id || selectedScenario.policyId;

  const activeQuickQuestions =
    activePolicyId === "opd_health"
      ? SCENARIOS[0].quickQuestions
      : activePolicyId === "travel_shield"
      ? SCENARIOS[1].quickQuestions
      : activePolicyId === "device_protect"
      ? SCENARIOS[2].quickQuestions
      : activePolicyId === "life_sachet"
      ? SCENARIOS[3].quickQuestions
      : [
          "Is shop theft without forced entry covered?",
          "What happens on days when my shop is closed?",
          "How fast is Soundbox replacement?",
        ];

  const activeCount =
    ledger.policies.filter((p) => p.status === "ACTIVE").length + ledger.claims.length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Scroll Progress Indicator */}
      <div className="fixed top-0 left-0 right-0 h-1 z-50 bg-transparent pointer-events-none">
        <div
          className="h-full bg-gradient-to-r from-[#00BAF2] to-emerald-400 transition-all duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#002970] text-white text-xs font-semibold shadow-xl border border-[#00BAF2]/50 flex items-center gap-2 animate-fade-in-up">
          <FiCheckCircle className="w-4 h-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Navbar */}
      <header className="bg-[#002970] text-white border-b border-blue-900 sticky top-0 z-30 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="Paytm Suraksha AI Logo"
              className="w-9 h-9 rounded-xl shadow animate-pulse-ring object-cover"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-tight text-base">Paytm Suraksha AI</span>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-white/10 text-cyan-200 border border-white/20">
                  Live v2
                </span>
              </div>
              <p className="text-[11px] text-blue-200">
                Insurance: from afterthought to default
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                refreshLedger();
                setVaultOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold transition-all"
            >
              <FiLayers className="w-3.5 h-3.5 text-emerald-300" />
              <span>Vault</span>
              <span className="px-1.5 py-0.2 rounded-full bg-[#00BAF2] text-[#002970] text-[10px] font-bold">
                {activeCount}
              </span>
            </button>

            <div className="flex items-center gap-0.5 bg-white/10 p-0.5 rounded-lg" title="Switch Language (English / Hindi / Marathi)">
              <FiGlobe className="w-3.5 h-3.5 text-[#00BAF2] ml-1.5 mr-1 shrink-0" />
              {(
                [
                  { code: "en", label: "EN" },
                  { code: "hi", label: "हि" },
                  { code: "mr", label: "मरा" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.code}
                  onClick={() => {
                    if (opt.code === language) return;
                    setLanguage(opt.code);
                    if (activeTab === "consumer" && dpdpConsent) {
                      runMomentTrigger(selectedScenario, opt.code, cityTier, customUpiText, true);
                    }
                    if (activeTab === "merchant") {
                      runMerchantUnderwrite(opt.code);
                    }
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all ${
                    language === opt.code
                      ? "bg-[#00BAF2] text-[#002970]"
                      : "text-blue-100 hover:bg-white/10"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="bg-gradient-to-br from-[#002970] via-[#003694] to-[#001d52] text-white border-b border-blue-900/50">
        <div className="max-w-6xl mx-auto px-4 py-7 md:py-9 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3 animate-fade-in-up">
            <div className="flex items-center gap-3">
              <img
                src="/logo.png"
                alt="Paytm Suraksha AI Shield"
                className="w-11 h-11 rounded-2xl shadow-lg border border-white/20 animate-float object-cover"
              />
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00BAF2]/15 border border-[#00BAF2]/40 text-cyan-200 text-[11px] font-semibold">
                <FiActivity className="w-3.5 h-3.5 text-[#00BAF2]" />
                <span>AI-Native Protection · Simulated Paytm Events + Live LLM</span>
              </div>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight leading-tight">
              Contextual Protection in 1 Tap —{" "}
              <span className="text-[#00BAF2]">Zero Jargon, Zero Dark Patterns</span>
            </h1>
            <p className="text-xs md:text-sm text-blue-100/90 max-w-xl leading-relaxed">
              Type any UPI payment to test live intent classification (including skipping low-risk Swiggy spends), ask the clause-cited Hindi/English copilot, hear a Soundbox merchant pitch, and pre-audit claims before rejection.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                onClick={handleGrantAndAnalyze}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00BAF2] hover:bg-cyan-400 text-[#002970] font-extrabold text-xs shadow-lg shadow-cyan-500/25 transition-all hover:-translate-y-0.5 active:translate-y-0"
              >
                <FiZap className="w-4 h-4" />
                <span>Consent &amp; Run Live AI</span>
              </button>
              <a
                href="#architecture"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
              >
                <span>Architecture &amp; Pilot</span>
                <FiArrowDown className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/20 p-4 space-y-2.5 animate-fade-in-up">
              <div className="flex items-center justify-between text-xs font-semibold text-cyan-200">
                <span className="flex items-center gap-1.5">
                  <FiCpu className="w-4 h-4 text-[#00BAF2]" />
                  Live Suraksha AI Pipeline
                </span>
                {generatedPolicyCode && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-mono text-[10px]">
                    {generatedPolicyCode}
                  </span>
                )}
              </div>
              <div className="space-y-2 text-xs">
                {[
                  { step: 1, label: "1. Classify Any UPI Receipt (Skips Low-Risk)" },
                  { step: 2, label: "2. Ground Terms & Exclusions via Clause RAG" },
                  { step: 3, label: "3. Persist Certificate in SQLite Ledger" },
                ].map((item) => {
                  const active = genStage >= item.step;
                  const running = genStage === item.step && recLoading;
                  return (
                    <div
                      key={item.step}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border transition-all duration-300 ${
                        active
                          ? "bg-[#00BAF2]/20 border-[#00BAF2]/60 text-white"
                          : "bg-white/5 border-white/10 text-blue-200/70"
                      } ${running ? "animate-shimmer" : ""}`}
                    >
                      <span>{item.label}</span>
                      {active ? (
                        <FiCheckCircle className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-white/30" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sub-header Navigation + Unbundled DPDP Consent Bar */}
      <div ref={workspaceRef} className="bg-white border-b border-slate-200 sticky top-16 z-20">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
            <button
              onClick={() => {
                setActiveTab("consumer");
                setCopilotAnswer(null);
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "consumer"
                  ? "bg-white text-[#002970] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FiSmartphone className="w-3.5 h-3.5" />
              <span>1. Consumer Moment</span>
            </button>
            <button
              onClick={() => {
                setActiveTab("merchant");
                setCopilotAnswer(null);
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "merchant"
                  ? "bg-white text-[#002970] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FiBriefcase className="w-3.5 h-3.5" />
              <span>2. Merchant Soundbox</span>
            </button>
            <button
              onClick={() => setActiveTab("claims")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "claims"
                  ? "bg-white text-[#002970] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FiFileText className="w-3.5 h-3.5" />
              <span>3. Claim Pre-Check</span>
            </button>
          </div>

          <label
            className={`flex items-center gap-2 text-xs px-3 py-1.5 rounded-xl border cursor-pointer select-none transition-colors ${
              dpdpConsent
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-amber-50 border-amber-200 text-amber-900"
            }`}
          >
            <input
              type="checkbox"
              checked={dpdpConsent}
              onChange={(e) => {
                const checked = e.target.checked;
                setDpdpConsent(checked);
                postJson("/api/audit/consent", { granted: checked }).then(refreshLedger).catch(() => {});
                if (!checked) {
                  setRecommendation(null);
                  setGenStage(0);
                } else {
                  setErrorMsg(null);
                }
              }}
              className="rounded border-slate-300 text-[#002970] focus:ring-[#00BAF2]"
            />
            <FiLock className={`w-3.5 h-3.5 ${dpdpConsent ? "text-emerald-600" : "text-amber-600"}`} />
            <span className="font-medium">
              {dpdpConsent ? "DPDP Consent Active (revoke anytime)" : "DPDP Act Opt-In (unchecked by default)"}
            </span>
          </label>
        </div>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="max-w-6xl mx-auto w-full px-4 mt-4 animate-fade-in-up">
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="p-1 hover:bg-rose-100 rounded">
              <FiX className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Interactive Workspace */}
      <main className="max-w-6xl mx-auto w-full p-4 md:p-6">
        {activeTab === "consumer" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in-up">
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#002970] uppercase tracking-wider">
                    Live UPI Moment Classifier
                  </h2>
                  <select
                    value={cityTier}
                    onChange={(e) => {
                      setCityTier(e.target.value);
                      if (dpdpConsent) {
                        runMomentTrigger(selectedScenario, language, e.target.value, customUpiText, true);
                      }
                    }}
                    className="text-xs border border-slate-300 rounded-lg px-2.5 py-1 bg-slate-50 font-medium"
                  >
                    <option value="Tier 1">Tier 1 City</option>
                    <option value="Tier 2">Tier 2 (Nashik/Indore)</option>
                    <option value="Tier 3">Tier 3 (Satara)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      onClick={() => {
                        setSelectedScenario(sc);
                        setUsingCustomText(false);
                        setCustomUpiText(sc.rawText);
                        setRecommendation(null);
                        setConsumerActivatedCert(null);
                        setCopilotPolicyOverride(sc.id === "low_risk" ? null : sc.policyId);
                        setCopilotAnswer(null);
                        if (dpdpConsent) {
                          runMomentTrigger(sc, language, cityTier, sc.rawText, true);
                        }
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        sc.id === "low_risk" ? "col-span-2" : ""
                      } ${
                        !usingCustomText && selectedScenario.id === sc.id
                          ? "border-[#00BAF2] bg-[#E6F7FD] text-[#002970]"
                          : "border-slate-200 hover:border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      <div className="text-xs font-bold flex items-center justify-between">
                        <span>{sc.merchant}</span>
                        {sc.id === "low_risk" && (
                          <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                            Skip Test
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Rs. {sc.amount.toLocaleString("en-IN")}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Free-text custom UPI receipt box */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Or type ANY simulated Paytm UPI receipt:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customUpiText}
                      onChange={(e) => {
                        setUsingCustomText(true);
                        setCustomUpiText(e.target.value);
                      }}
                      placeholder="e.g. Paid Rs. 10 lakh for a car, or Dr. Lal PathLabs Rs. 2,850"
                      className="flex-1 text-xs border border-slate-300 rounded-xl px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#00BAF2]"
                    />
                    <button
                      onClick={() => handleGenerateSuraksha()}
                      disabled={recLoading}
                      className="px-3.5 py-2 rounded-xl bg-[#002970] hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap"
                    >
                      {recLoading ? "..." : "Analyze"}
                    </button>
                  </div>
                </div>

                {/* Inline Unbundled DPDP Opt-In Gate */}
                {!dpdpConsent ? (
                  <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/70 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <FiLock className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900">
                          DPDP Act 2023 Explicit Consent Required
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          Nothing is analyzed or pre-checked by default. Allow Paytm Suraksha AI to read this single payment text transiently to check whether contextual cover helps?
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleGrantAndAnalyze}
                      className="w-full py-2.5 rounded-xl bg-[#002970] hover:bg-blue-900 text-white text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <FiCheckCircle className="w-4 h-4 text-[#00BAF2]" />
                      <span>Allow Once &amp; Analyze Payment with Live AI</span>
                    </button>
                  </div>
                ) : recommendation && !recommendation.should_offer && recommendation.route_type === "specialist_partner" ? (
                  /* High-Risk Purchase Outside Sachet Scope -> Partner Broking Route */
                  <div className="rounded-2xl border-2 border-indigo-300 bg-gradient-to-br from-indigo-50 to-white p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-lg bg-indigo-700 text-white shrink-0">
                          <FiAlertTriangle className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                            High-Risk · Full Policy Needed (Not a Sachet)
                          </div>
                          <div className="text-xs font-bold text-slate-900">
                            {recommendation.headline}
                          </div>
                        </div>
                      </div>
                      <LiveAiPill
                        usedLlm={recommendation.used_llm}
                        latencyMs={recommendation.latency_ms}
                      />
                    </div>
                    <div className="text-[11px] text-indigo-900 bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5">
                      <strong>Detected:</strong>{" "}
                      {recommendation.detected_amount_inr >= 100
                        ? `₹${Math.round(recommendation.detected_amount_inr).toLocaleString("en-IN")} · `
                        : ""}
                      {recommendation.partner_category || "Specialist Cover"} — {recommendation.risk_reason}
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {recommendation.ai_summary}
                    </p>
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-[11px] text-slate-500 flex items-center gap-1">
                        <FiShield className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>{recommendation.cta_note}</span>
                      </span>
                      <span className="px-3 py-1.5 rounded-xl bg-indigo-700 text-white text-[11px] font-bold whitespace-nowrap">
                        Route to Partner Insurer
                      </span>
                    </div>
                  </div>
                ) : recommendation && !recommendation.should_offer ? (
                  /* Anti-spam "No Pitch" Card (True Low-Risk Everyday Spends Only) */
                  <div className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FiCheckCircle className="w-5 h-5 text-emerald-600" />
                        <span className="text-xs font-bold text-slate-900">
                          {recommendation.headline}
                        </span>
                      </div>
                      <LiveAiPill
                        usedLlm={recommendation.used_llm}
                        latencyMs={recommendation.latency_ms}
                      />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {recommendation.ai_summary}
                    </p>
                    <div className="text-[11px] text-slate-500">
                      Classifier reason: <span className="font-medium text-slate-700">{recommendation.risk_reason}</span>
                    </div>
                  </div>
                ) : (
                  /* Contextual AI Insurance Card */
                  <div className="rounded-2xl border-2 border-[#00BAF2]/40 bg-gradient-to-br from-[#E6F7FD]/70 to-white p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-lg bg-[#002970] text-white shrink-0">
                          <FiShield className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[#002970]">
                            {recommendation?.headline || "Analyzing transaction risk..."}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {recommendation?.policy?.name}{" "}
                            {recommendation?.policy ? `(${recommendation.policy.premium_display})` : ""}
                          </div>
                        </div>
                      </div>
                      <LiveAiPill
                        usedLlm={recommendation?.used_llm}
                        latencyMs={recommendation?.latency_ms}
                      />
                    </div>

                    {recommendation?.risk_reason && (
                      <div className="text-[11px] text-[#002970] bg-white/80 border border-cyan-200 rounded-lg px-2.5 py-1.5">
                        <strong>Intent:</strong> {recommendation.detected_intent} ({Math.round(recommendation.confidence * 100)}%) — {recommendation.risk_reason}
                      </div>
                    )}

                    <div
                      className={`p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 leading-relaxed whitespace-pre-line ${
                        recLoading ? "animate-shimmer" : ""
                      }`}
                    >
                      {recLoading
                        ? "Live AI is classifying intent & grounding policy clauses..."
                        : recommendation?.ai_summary}
                    </div>

                    {recommendation?.citations && recommendation.citations.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {recommendation.citations.map((c) => (
                          <button
                            key={c.clause_id}
                            onClick={() => setDrawerClause(c)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-cyan-50 text-[#002970] text-[10px] font-semibold border border-[#00BAF2]/40"
                          >
                            <FiBookOpen className="w-3 h-3" />
                            <span>[{c.clause_id}] p.{c.page}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-[11px] text-slate-500 flex items-center gap-1">
                        <FiCheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{recommendation?.cta_note}</span>
                      </span>
                      <button
                        onClick={handleActivateConsumerPolicy}
                        disabled={!recommendation?.policy || !!consumerActivatedCert}
                        className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                          consumerActivatedCert
                            ? "bg-emerald-600 text-white"
                            : "bg-[#002970] hover:bg-blue-900 disabled:opacity-40 text-white"
                        }`}
                      >
                        {consumerActivatedCert
                          ? `Active · ${consumerActivatedCert}`
                          : "Add Protection (1-Tap)"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <PolicyCopilotCard
                policyId={activePolicyId}
                language={language}
                onChangePolicy={(pid) => {
                  setCopilotPolicyOverride(pid);
                  setCopilotAnswer(null);
                }}
                quickQuestions={activeQuickQuestions}
                copilotQuery={copilotQuery}
                setCopilotQuery={setCopilotQuery}
                copilotLoading={copilotLoading}
                copilotAnswer={copilotAnswer}
                onAsk={(q) => askCopilot(activePolicyId, q)}
                onOpenClause={(c) => setDrawerClause(c)}
                noMatchedSachet={Boolean(usingCustomText && recommendation && !recommendation.policy)}
              />
            </div>
          </div>
        )}

        {activeTab === "merchant" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in-up">
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#002970] uppercase tracking-wider">
                    Vyapar Sachet AI Underwriter
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <LiveAiPill
                      usedLlm={merchantQuote?.used_llm}
                      latencyMs={merchantQuote?.latency_ms}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Merchant Category
                    </label>
                    <select
                      value={shopType}
                      onChange={(e) => setShopType(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white"
                    >
                      <option>Kirana & General Store</option>
                      <option>Medical / Pharmacy Store</option>
                      <option>Electronics & Mobile Shop</option>
                      <option>Hardware & Spare Parts</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Shop Staff Count: {staffCount}
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={staffCount}
                      onChange={(e) => setStaffCount(Number(e.target.value))}
                      className="w-full accent-[#002970]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1">
                    <span>Avg. Daily UPI Settlement</span>
                    <span className="text-[#002970]">
                      Rs. {dailyVolume.toLocaleString("en-IN")} / day
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1000}
                    max={30000}
                    step={500}
                    value={dailyVolume}
                    onChange={(e) => setDailyVolume(Number(e.target.value))}
                    className="w-full accent-[#00BAF2]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasSoundbox}
                      onChange={(e) => setHasSoundbox(e.target.checked)}
                      className="rounded border-slate-300 text-[#002970]"
                    />
                    <span>Active Paytm Soundbox / POS</span>
                  </label>
                  <button
                    onClick={() => runMerchantUnderwrite(language)}
                    disabled={merchantLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E6F7FD] hover:bg-cyan-100 text-[#002970] text-xs font-bold border border-[#00BAF2]/40"
                  >
                    <FiZap className="w-3.5 h-3.5" />
                    <span>{merchantLoading ? "Analyzing..." : "Refresh AI Risk"}</span>
                  </button>
                </div>

                {merchantQuote && (
                  <div className="rounded-2xl border-2 border-[#002970]/15 bg-slate-50 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#002970]">
                          {merchantQuote.tier_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {merchantQuote.deduction_model}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xl font-extrabold text-[#002970]">
                          Rs. {merchantQuote.daily_premium_inr}
                          <span className="text-xs font-normal text-slate-500">/day</span>
                        </div>
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          Only {merchantQuote.effective_upi_fee_pct}% of UPI
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                        <div className="text-[10px] text-slate-500 uppercase">Stock Cover</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          Rs.{" "}
                          {merchantQuote.coverage_breakdown.stock_fire_flood_burglary_inr.toLocaleString(
                            "en-IN"
                          )}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                        <div className="text-[10px] text-slate-500 uppercase">Soundbox / POS</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {merchantQuote.coverage_breakdown.soundbox_pos_replacement}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                        <div className="text-[10px] text-slate-500 uppercase">Staff Accident</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          Rs.{" "}
                          {merchantQuote.coverage_breakdown.staff_accident_cover_inr.toLocaleString(
                            "en-IN"
                          )}
                        </div>
                      </div>
                    </div>

                    {/* AI-generated shop-specific risk assessment */}
                    <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase text-[#002970] tracking-wider">
                        AI Shop-Specific Risk Assessment
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                        {merchantQuote.top_risks.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Soundbox voice alert preview vs active confirmation */}
                    <div
                      className={`p-3 rounded-xl text-white flex items-center justify-between gap-3 transition-colors ${
                        merchantActivatedCert ? "bg-emerald-800" : "bg-[#002970]"
                      }`}
                    >
                      <div className="text-[11px] leading-snug text-blue-100">
                        <span
                          className={`font-bold block mb-0.5 ${
                            merchantActivatedCert ? "text-emerald-300" : "text-[#00BAF2]"
                          }`}
                        >
                          {merchantActivatedCert
                            ? `Soundbox Active Confirmation (${language === "hi" ? "हिंदी" : language === "mr" ? "मराठी" : "EN"})`
                            : `Soundbox Preview — Not Active Yet (${language === "hi" ? "हिंदी" : language === "mr" ? "मराठी" : "EN"})`}
                        </span>
                        &ldquo;
                        {merchantActivatedCert
                          ? getActiveSoundboxScript(
                              merchantQuote.daily_premium_inr,
                              merchantQuote.tier_name
                            )
                          : merchantQuote.soundbox_script}
                        &rdquo;
                      </div>
                      <button
                        onClick={() =>
                          playSoundboxAudio(
                            merchantActivatedCert
                              ? getActiveSoundboxScript(
                                  merchantQuote.daily_premium_inr,
                                  merchantQuote.tier_name
                                )
                              : merchantQuote.soundbox_script
                          )
                        }
                        className={`p-2.5 rounded-xl shrink-0 transition-all ${
                          speaking
                            ? "bg-emerald-500 text-white animate-pulse"
                            : "bg-[#00BAF2] text-[#002970] hover:bg-cyan-300"
                        }`}
                        title={
                          merchantActivatedCert
                            ? "Replay Active Confirmation"
                            : "Listen to Preview (Not Active Yet)"
                        }
                      >
                        <FiVolume2 className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      onClick={handleActivateMerchantPolicy}
                      disabled={!!merchantActivatedCert}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all ${
                        merchantActivatedCert
                          ? "bg-emerald-600 text-white"
                          : "bg-[#002970] hover:bg-blue-900 text-white"
                      }`}
                    >
                      {merchantActivatedCert
                        ? `Active · ${merchantActivatedCert} (Saved to Ledger)`
                        : "Activate Sachet Cover & Play Soundbox"}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <PolicyCopilotCard
                policyId="merchant_shield"
                language={language}
                quickQuestions={[
                  "Is shop theft without forced entry covered?",
                  "What happens on days when my shop is closed?",
                  "How fast is Soundbox replacement?",
                ]}
                copilotQuery={copilotQuery}
                setCopilotQuery={setCopilotQuery}
                copilotLoading={copilotLoading}
                copilotAnswer={copilotAnswer}
                onAsk={(q) => askCopilot("merchant_shield", q)}
                onOpenClause={(c) => setDrawerClause(c)}
              />
            </div>

            {/* Full-width Interactive 7-Day Auto-Flex Dynamic Tier Scaling Simulator */}
            <div className="lg:col-span-12 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#002970] uppercase tracking-wider">
                      Auto-Flex Pay-As-You-Earn Tier Scaling
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      Zero Policy Lapse
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    As your daily UPI settlement rises (e.g. ₹4,500 → ₹8,500 → ₹18,500), your cover and fee flex automatically up to your chosen cap — closed days stay ₹0 and never lapse.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    onClick={() => setAutoFlexEnabled(!autoFlexEnabled)}
                    className={`px-3 py-1.5 rounded-lg font-bold border transition-all ${
                      autoFlexEnabled
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-amber-50 text-amber-900 border-amber-300"
                    }`}
                  >
                    {autoFlexEnabled ? "Auto-Flex: ON" : "Fixed ₹5 Plan"}
                  </button>

                  {autoFlexEnabled && (
                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                      <span className="text-[10px] font-semibold text-slate-500 px-1.5">Max Cap:</span>
                      {([5, 8, 12] as const).map((cap) => (
                        <button
                          key={cap}
                          onClick={() => setAutoFlexMaxCap(cap)}
                          className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                            autoFlexMaxCap === cap
                              ? "bg-[#002970] text-white"
                              : "text-slate-600 hover:bg-white"
                          }`}
                        >
                          ₹{cap}/day
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    onClick={() => {
                      const rush = [3500, 4500, 0, 8500, 18500, 24000, 4800];
                      setAutoFlexDays(rush);
                      runAutoFlexSim(rush, autoFlexMaxCap, autoFlexEnabled, language);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#E6F7FD] hover:bg-cyan-100 text-[#002970] text-[11px] font-bold border border-[#00BAF2]/40"
                  >
                    Test Rush Week
                  </button>
                </div>
              </div>

              {autoFlexData && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {autoFlexData.days.map((d, idx) => {
                      const badgeCls =
                        d.status === "ZERO_CHARGE_ACTIVE"
                          ? "bg-slate-200 text-slate-700"
                          : d.status === "AUTO_UPGRADED"
                          ? "bg-emerald-100 text-emerald-800"
                          : d.status === "UNDERINSURED"
                          ? "bg-rose-100 text-rose-800"
                          : d.status === "CAPPED_ACTIVE"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-cyan-50 text-[#002970]";
                      const badgeLabel =
                        d.status === "ZERO_CHARGE_ACTIVE"
                          ? "Closed · ₹0"
                          : d.status === "AUTO_UPGRADED"
                          ? "Auto-Up"
                          : d.status === "UNDERINSURED"
                          ? "Underinsured"
                          : d.status === "CAPPED_ACTIVE"
                          ? "Capped"
                          : "Active";

                      return (
                        <div
                          key={d.day}
                          className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5 text-[11px]"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#002970]">{d.day}</span>
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${badgeCls}`}>
                              {badgeLabel}
                            </span>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-500">UPI Settlement</div>
                            <input
                              type="number"
                              min={0}
                              max={50000}
                              step={500}
                              value={autoFlexDays[idx]}
                              onChange={(e) => {
                                const next = [...autoFlexDays];
                                next[idx] = Math.max(0, Number(e.target.value) || 0);
                                setAutoFlexDays(next);
                                runAutoFlexSim(next, autoFlexMaxCap, autoFlexEnabled, language);
                              }}
                              className="w-full mt-0.5 text-xs font-bold border border-slate-300 rounded px-1.5 py-0.5 bg-white text-slate-900"
                            />
                          </div>
                          <div className="pt-1 border-t border-slate-200 flex items-center justify-between">
                            <span className="font-extrabold text-[#002970]">₹{d.fee_deducted_inr}/d</span>
                            <span className="text-[10px] text-slate-600">
                              ₹{(d.stock_cover_inr / 1000).toFixed(0)}K cover
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#002970] text-white text-xs">
                    <div className="flex flex-wrap items-center gap-4">
                      <div>
                        <span className="text-[10px] text-cyan-200 block uppercase">7-Day UPI</span>
                        <span className="font-extrabold">₹{autoFlexData.summary.total_upi_inr.toLocaleString("en-IN")}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-cyan-200 block uppercase">Total Fee</span>
                        <span className="font-extrabold">₹{autoFlexData.summary.total_fee_inr} ({autoFlexData.summary.effective_fee_pct}%)</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-cyan-200 block uppercase">Auto-Upgrades</span>
                        <span className="font-extrabold text-emerald-300">{autoFlexData.summary.upgraded_days} day(s)</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-cyan-200 block uppercase">Closed (₹0)</span>
                        <span className="font-extrabold">{autoFlexData.summary.zero_days} day(s)</span>
                      </div>
                    </div>

                    <button
                      onClick={() => playSoundboxAudio(autoFlexData.soundbox_flex_alert)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00BAF2] hover:bg-cyan-300 text-[#002970] text-xs font-extrabold whitespace-nowrap"
                    >
                      <FiVolume2 className="w-4 h-4" />
                      <span>Play Flex Soundbox Alert</span>
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Consent &amp; IRDAI guardrail: Auto-Flex never charges above your selected daily cap ({autoFlexEnabled ? `₹${autoFlexMaxCap}/day` : "Fixed ₹5/day"}) and alerts you on Soundbox whenever your tier moves up.
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === "claims" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in-up">
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#002970] uppercase tracking-wider">
                  AI Claim Readiness Pre-Check
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Catch missing GSTIN, prescriptions, FIR/PIR docs, or permanent exclusions BEFORE submission.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Select Policy
                </label>
                <select
                  value={claimPolicyId}
                  onChange={(e) => setClaimPolicyId(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white"
                >
                  <option value="opd_health">Paytm Suraksha OPD &amp; Diagnostics Cover</option>
                  <option value="travel_shield">Paytm Instant Travel &amp; Baggage Shield</option>
                  <option value="device_protect">Paytm Gadget Screen &amp; Liquid Shield</option>
                  <option value="life_sachet">Paytm Saral Jeevan Micro-Life Cover</option>
                  <option value="merchant_shield">Paytm Vyapar Sachet Business Shield</option>
                </select>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-600 mb-1.5">
                  Quick Test Bills (1-Click):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_CLAIMS.map((sample, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setClaimAttachments([]);
                        setSubmittedClaimId(null);
                        setClaimResult(null);
                        setClaimPolicyId(sample.policyId);
                        setClaimText(sample.text);
                      }}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#E6F7FD] text-slate-700 hover:text-[#002970] font-medium transition-colors"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic Policy Document & Photo Checklist */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#002970]">
                    Documents &amp; Photos Accepted for This Policy
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {claimAttachments.length} / 8 attached
                  </span>
                </div>
                <div className="space-y-1.5">
                  {(POLICY_DOC_SLOTS[claimPolicyId] || []).map((slot) => {
                    const matched = claimAttachments.some((a) => a.category === slot.category);
                    return (
                      <div
                        key={slot.category}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-[11px] ${
                          matched
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-white border-slate-200 text-slate-700"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold flex items-center gap-1.5">
                            {matched ? (
                              <FiCheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                            )}
                            <span className="truncate">{slot.category}</span>
                            {slot.required && (
                              <span className="text-[9px] font-bold px-1 rounded bg-rose-50 text-rose-700 border border-rose-200">
                                Req
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 pl-5">{slot.hint}</div>
                        </div>
                        <label className="px-2.5 py-1 rounded-lg bg-[#E6F7FD] hover:bg-cyan-100 border border-[#00BAF2]/40 text-[#002970] text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0">
                          + Add
                          <input
                            type="file"
                            multiple
                            accept={slot.accept}
                            className="hidden"
                            onChange={(e) => {
                              addClaimFiles(e.target.files, slot.category);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Attached File Bundle List */}
              {claimAttachments.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span>Attached Bundle ({claimAttachments.length})</span>
                    <button
                      type="button"
                      onClick={() => setClaimAttachments([])}
                      className="text-rose-600 hover:underline text-[10px]"
                    >
                      Clear all
                    </button>
                  </div>
                  {claimAttachments.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-cyan-50/60 border border-[#00BAF2]/30 text-[11px]"
                    >
                      <span className="font-semibold text-[#002970] truncate max-w-[145px]" title={item.file.name}>
                        {item.file.name}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        ({Math.max(1, Math.round(item.file.size / 1024))} KB)
                      </span>
                      <select
                        value={item.category}
                        onChange={(e) =>
                          setClaimAttachments((prev) =>
                            prev.map((a) => (a.id === item.id ? { ...a, category: e.target.value } : a))
                          )
                        }
                        className="flex-1 min-w-[125px] text-[10px] border border-slate-300 rounded px-1.5 py-0.5 bg-white"
                      >
                        {EVIDENCE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setClaimAttachments((prev) => prev.filter((a) => a.id !== item.id))
                        }
                        className="p-0.5 rounded hover:bg-rose-100 text-rose-600"
                        title="Remove file"
                      >
                        <FiX className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Claim / Accident Details or Pasted Bill Text (optional when files attached)
                </label>
                <textarea
                  rows={3}
                  value={claimText}
                  onChange={(e) => setClaimText(e.target.value)}
                  placeholder="Describe the accident, incident date, hospital/shop name, or paste invoice/PNR text..."
                  className="w-full text-xs border border-slate-300 rounded-xl p-3 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#00BAF2]"
                />
              </div>

              <div className="space-y-2">
                <label className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 hover:border-[#00BAF2] rounded-xl p-3 cursor-pointer text-xs text-slate-600 bg-slate-50 transition-colors">
                  <FiUploadCloud className="w-4 h-4 text-[#002970]" />
                  <span>
                    Drop or add multiple files (receipt PDF/JPG/PNG, Rx, accident photo, FIR)
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.txt,.png,.jpg,.jpeg,.webp,.heic"
                    className="hidden"
                    onChange={(e) => {
                      addClaimFiles(e.target.files, "Valid Receipt / GST Invoice");
                      e.target.value = "";
                    }}
                  />
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`${API_BASE_URL}/api/claims/sample-bill.pdf`}
                    download="apollo-sample-gst-invoice.pdf"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#E6F7FD] hover:bg-cyan-100 border border-[#00BAF2]/40 text-[#002970] text-[11px] font-bold"
                  >
                    <FiDownload className="w-3.5 h-3.5" />
                    <span>Sample PDF Bill</span>
                  </a>
                  <a
                    href={`${API_BASE_URL}/api/claims/sample-receipt.png`}
                    download="apollo-sample-receipt.png"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[11px] font-bold"
                  >
                    <FiImage className="w-3.5 h-3.5" />
                    <span>Sample PNG Photo (Vision OCR)</span>
                  </a>
                </div>
                <p className="text-[10px] text-slate-500">
                  Privacy-first: JPG/PNG receipt photos are read locally via on-device Apple Vision OCR; accident/damage photos without text are attached as visual evidence.
                </p>
              </div>

              <button
                onClick={runClaimPrecheck}
                disabled={claimLoading}
                className="w-full py-2.5 rounded-xl bg-[#002970] hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all"
              >
                <FiZap className="w-4 h-4 text-[#00BAF2]" />
                <span>{claimLoading ? "Running AI Policy Audit..." : "Run AI Claim Readiness Check"}</span>
              </button>
            </div>

            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-[#002970] uppercase tracking-wider">
                  Verification Result
                </h3>
                <LiveAiPill
                  usedLlm={claimResult?.used_llm}
                  latencyMs={claimResult?.latency_ms}
                />
              </div>

              {!claimResult ? (
                <div className="text-center py-16 text-xs text-slate-400">
                  Run a check on a sample bill or upload a PDF to see extracted fields, exclusion flags, and readiness score.
                </div>
              ) : (
                <div className="space-y-4 animate-fade-in-up">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {claimResult.status === "READY" ? (
                          <FiCheckCircle className="w-7 h-7 text-emerald-600 shrink-0" />
                        ) : claimResult.status === "ACTION_NEEDED" ? (
                          <FiAlertTriangle className="w-7 h-7 text-amber-500 shrink-0" />
                        ) : (
                          <FiXCircle className="w-7 h-7 text-rose-600 shrink-0" />
                        )}
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            {claimResult.status.replace("_", " ")}
                          </div>
                          <div className="text-xs text-slate-600">{claimResult.summary}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-extrabold text-[#002970]">
                          {claimResult.readiness_score}%
                        </div>
                        <div className="text-[10px] text-slate-400 uppercase">Readiness</div>
                      </div>
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-700 ease-out ${
                          claimResult.status === "READY"
                            ? "bg-emerald-500"
                            : claimResult.status === "ACTION_NEEDED"
                            ? "bg-amber-500"
                            : "bg-rose-500"
                        }`}
                        style={{ width: `${claimResult.readiness_score}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[10px] text-slate-400 uppercase block">
                        Vendor / Carrier
                      </span>
                      <span className="font-semibold">
                        {claimResult.extracted_fields.vendor_or_hospital}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[10px] text-slate-400 uppercase block">Amount</span>
                      <span className="font-semibold">
                        {claimResult.extracted_fields.amount_inr}
                      </span>
                    </div>
                  </div>

                  {claimResult.attached_evidence && claimResult.attached_evidence.length > 0 && (
                    <div className="p-3 rounded-xl bg-[#E6F7FD]/50 border border-[#00BAF2]/30 text-xs space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-[#002970]">
                        Analyzed Evidence Bundle ({claimResult.attached_evidence.length})
                      </div>
                      <div className="space-y-1">
                        {claimResult.attached_evidence.map((ev, i) => (
                          <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="truncate font-medium text-slate-800">
                              [{ev.category}] {ev.filename}
                            </span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 whitespace-nowrap">
                              {ev.ocr_status === "photo_evidence_attached"
                                ? "Photo attached"
                                : ev.ocr_status === "text_extracted"
                                ? `${ev.extracted_chars} chars read`
                                : ev.ocr_status === "included"
                                ? "Notes included"
                                : ev.ocr_status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {claimResult.credential_checks && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#002970] text-[11px] uppercase tracking-wide">
                          Credential Format Checks (Offline)
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                          No Live Gov API
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                        <div className={`px-2 py-1 rounded border ${
                          claimResult.credential_checks.gstin_format_ok
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-amber-50 border-amber-200 text-amber-900"
                        }`}>
                          <strong>GSTIN:</strong> {claimResult.credential_checks.gstin_note}
                        </div>
                        {claimResult.credential_checks.nmc_format_ok !== null && (
                          <div className={`px-2 py-1 rounded border ${
                            claimResult.credential_checks.nmc_format_ok
                              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                              : "bg-amber-50 border-amber-200 text-amber-900"
                          }`}>
                            <strong>NMC/MCI:</strong> {claimResult.credential_checks.nmc_note}
                          </div>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {claimResult.credential_checks.disclaimer}
                      </p>
                    </div>
                  )}

                  {claimResult.missing_items.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <div className="font-bold mb-1">Missing Before Submission:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {claimResult.missing_items.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {claimResult.exclusion_flags.length > 0 && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
                      <div className="font-bold mb-1">Policy Exclusion Flags:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {claimResult.exclusion_flags.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {claimResult.cited_clauses.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {claimResult.cited_clauses.map((c) => (
                        <button
                          key={c.clause_id}
                          onClick={() => setDrawerClause(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E6F7FD] hover:bg-cyan-100 text-[#002970] text-xs font-semibold border border-[#00BAF2]/40"
                        >
                          <FiBookOpen className="w-3 h-3" />
                          <span>
                            [{c.clause_id}] {c.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {claimResult.status === "READY" && (
                    <button
                      onClick={handleSubmitClaim}
                      disabled={!!submittedClaimId}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all ${
                        submittedClaimId
                          ? "bg-emerald-600 text-white"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white"
                      }`}
                    >
                      {submittedClaimId
                        ? `Submitted · Ticket ${submittedClaimId}`
                        : "Submit Fast-Track Claim to Ledger"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Interactive Revenue & Pilot Simulator */}
      <RevenueSimulatorSection />

      {/* Architecture & Business Case Section */}
      <section id="architecture" className="bg-white border-t border-slate-200 py-12 px-4">
        <div className="max-w-6xl mx-auto space-y-8">
          <ScrollReveal>
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#E6F7FD] text-[#002970]">
                Hackathon Deep Dive
              </span>
              <h2 className="text-xl md:text-2xl font-extrabold text-[#002970]">
                Why Paytm Suraksha AI Turns Insurance into a Default
              </h2>
              <p className="text-xs text-slate-600">
                Built around Paytm&apos;s UPI + Soundbox distribution, IRDAI anti-mis-selling rules, and DPDP Act 2023 privacy.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <ScrollReveal delay={50}>
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 hover:border-[#00BAF2] transition-all h-full space-y-2">
                <div className="w-9 h-9 rounded-xl bg-[#002970] text-white flex items-center justify-center">
                  <FiCpu className="w-4 h-4 text-[#00BAF2]" />
                </div>
                <h3 className="text-sm font-bold text-[#002970]">AI Is Core (Not Add-On)</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Free-text UPI intent classification skips low-risk spends, grounded RAG cites exact policy clauses in Hindi/English, Soundbox scripts adapt to shop risk, and pre-claim auditing catches missing docs &amp; exclusions.
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal delay={150}>
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 hover:border-[#00BAF2] transition-all h-full space-y-2">
                <div className="w-9 h-9 rounded-xl bg-[#002970] text-white flex items-center justify-center">
                  <FiTrendingUp className="w-4 h-4 text-[#00BAF2]" />
                </div>
                <h3 className="text-sm font-bold text-[#002970]">Paytm&apos;s Right to Win</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  40M+ merchants with Soundbox/UPI settlements + Paytm Insurance Broking Pvt. Ltd. license enables zero-CAC Pay-As-You-Earn sachet distribution (₹5–₹12/active day) where traditional insurers cannot reach.
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal delay={250}>
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 hover:border-[#00BAF2] transition-all h-full space-y-2">
                <div className="w-9 h-9 rounded-xl bg-[#002970] text-white flex items-center justify-center">
                  <FiShield className="w-4 h-4 text-[#00BAF2]" />
                </div>
                <h3 className="text-sm font-bold text-[#002970]">45-Day Pilot &amp; Guardrails</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Pilot across Nashik &amp; Indore (50K pharmacy UPI txns + 5K Kirana Soundbox merchants) with unchecked DPDP opt-in. Prove/kill metric: Contextual Attach Rate &ge; 4.5% &amp; First-Time Claim Pass Rate &ge; 90%.
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* Vault Drawer (Persisted Policies & Claims Ledger) */}
      {vaultOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-md bg-white h-full shadow-2xl p-5 flex flex-col justify-between">
            <div className="overflow-y-auto space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2 text-[#002970] font-bold text-sm">
                  <FiLayers className="w-4 h-4 text-[#00BAF2]" />
                  <span>Suraksha Policy &amp; Claim Vault</span>
                </div>
                <button
                  onClick={() => setVaultOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase text-slate-500">
                  Activated Policies ({ledger.policies.length})
                </div>
                {ledger.policies.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No policies activated yet. Opt in and click Add Protection in Tab 1 or 2.
                  </p>
                ) : (
                  ledger.policies.map((p) => (
                    <div
                      key={p.cert_id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-[#002970]">{p.cert_id}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            p.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                      <div className="font-semibold text-slate-900">{p.policy_name}</div>
                      <div className="text-[11px] text-slate-600">{p.merchant_or_context}</div>
                      <div className="text-[10px] text-slate-500">
                        {p.premium_display} · Consent: <span className="font-mono">{p.consent_ref}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <a
                          href={`${API_BASE_URL}/api/policies/${p.cert_id}/certificate.pdf`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => setTimeout(refreshLedger, 800)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-[#E6F7FD] text-[#002970] border border-[#00BAF2]/40 hover:bg-cyan-100"
                        >
                          <FiDownload className="w-3 h-3" />
                          <span>PDF Cert</span>
                        </a>
                        {p.status === "ACTIVE" && p.policy_id === "travel_shield" && (
                          <button
                            onClick={() => handleTriggerParametric(p.cert_id)}
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            <FiZap className="w-3 h-3" />
                            <span>Simulate &gt;90m Delay</span>
                          </button>
                        )}
                        {p.status === "ACTIVE" && (
                          <button
                            onClick={() => handleCancelPolicy(p.cert_id)}
                            className="text-[10px] font-semibold text-rose-600 hover:underline"
                          >
                            Cancel Policy
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="text-[11px] font-bold uppercase text-slate-500">
                  Submitted Claims ({ledger.claims.length})
                </div>
                {ledger.claims.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No claims submitted yet. Pre-check a READY bill in Tab 3 to submit.
                  </p>
                ) : (
                  ledger.claims.map((c) => (
                    <div
                      key={c.claim_id}
                      className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-emerald-900">{c.claim_id}</span>
                        <span className="text-[10px] font-bold text-emerald-700">
                          {c.readiness_score}% READY
                        </span>
                      </div>
                      <div className="font-semibold text-slate-900">{c.vendor_or_hospital}</div>
                      <div className="text-[11px] text-slate-600">
                        {c.amount_inr} · {c.status.replaceAll("_", " ")}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="text-[11px] font-bold uppercase text-slate-500">
                  DPDP &amp; Compliance Audit Log ({ledger.audit_logs?.length || 0})
                </div>
                {!ledger.audit_logs || ledger.audit_logs.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Consent grants, certificate downloads, activations, and claims appear here with timestamps.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {ledger.audit_logs.slice(0, 12).map((a) => (
                      <div
                        key={a.id}
                        className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-[10px] space-y-0.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#002970]">{a.event_type}</span>
                          <span className="font-mono text-slate-500">{a.ref_id}</span>
                        </div>
                        <div className="text-slate-600">{a.detail}</div>
                        <div className="text-[9px] text-slate-400 font-mono">{a.created_at}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex gap-2">
              <button
                onClick={handleResetDemo}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
              >
                <FiRefreshCw className="w-3.5 h-3.5" />
                <span>Reset Demo</span>
              </button>
              <button
                onClick={() => setVaultOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                Close Vault
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clause Evidence Drawer */}
      {drawerClause && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-md bg-white h-full shadow-2xl p-5 flex flex-col justify-between animate-slide-in-right">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2 text-[#002970] font-bold text-sm">
                  <FiBookOpen className="w-4 h-4 text-[#00BAF2]" />
                  <span>Policy Clause Evidence</span>
                </div>
                <button
                  onClick={() => setDrawerClause(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold px-2 py-0.5 rounded bg-[#E6F7FD] text-[#002970]">
                    {drawerClause.clause_id}
                  </span>
                  <span className="text-slate-500 font-mono">Page {drawerClause.page}</span>
                </div>
                <h4 className="font-bold text-sm text-slate-900">{drawerClause.title}</h4>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 leading-relaxed">
                  {drawerClause.text}
                </div>
              </div>
            </div>
            <button
              onClick={() => setDrawerClause(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              Close Clause Drawer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function RevenueSimulatorSection() {
  const [monthlyUpiMillions, setMonthlyUpiMillions] = useState(20);
  const [attachPct, setAttachPct] = useState(1.5);
  const [activeSoundboxMillions, setActiveSoundboxMillions] = useState(10);
  const [merchantOptInPct, setMerchantOptInPct] = useState(2.0);
  const [avgDailyPremium, setAvgDailyPremium] = useState(8);
  const [commissionPct, setCommissionPct] = useState(18);

  const consumerPolicies = Math.round(monthlyUpiMillions * 1_000_000 * (attachPct / 100));
  const consumerGwpCr = (consumerPolicies * 29 * 12) / 10_000_000;
  const merchantPolicies = Math.round(activeSoundboxMillions * 1_000_000 * (merchantOptInPct / 100));
  const merchantGwpCr = (merchantPolicies * avgDailyPremium * 300) / 10_000_000;
  const totalGwpCr = consumerGwpCr + merchantGwpCr;
  const brokingRevCr = totalGwpCr * (commissionPct / 100);
  const staticBaselineCr = ((monthlyUpiMillions * 1_000_000 * 0.005 * 29 * 12) / 10_000_000) * (commissionPct / 100);
  const liftX = staticBaselineCr > 0 ? brokingRevCr / staticBaselineCr : 0;

  return (
    <section className="bg-slate-50 border-t border-slate-200 py-10 px-4 mt-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
              Interactive Business Case
            </span>
            <h2 className="text-xl md:text-2xl font-extrabold text-[#002970] mt-2">
              Size of Prize &amp; Revenue Simulator
            </h2>
            <p className="text-xs text-slate-600">
              Stress-test illustrative 18-month Paytm Insurance Broking revenue assumptions live (consumer + Soundbox Pay-As-You-Earn).
            </p>
          </div>
          <span className="text-[10px] font-semibold px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-500">
            Illustrative model · zero incremental CAC
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Monthly High-Intent UPI</span>
                <span className="text-[#002970]">{monthlyUpiMillions}M txns</span>
              </div>
              <input type="range" min={5} max={50} step={1} value={monthlyUpiMillions} onChange={(e) => setMonthlyUpiMillions(Number(e.target.value))} className="w-full accent-[#002970]" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Contextual Attach Rate</span>
                <span className="text-[#002970]">{attachPct.toFixed(1)}%</span>
              </div>
              <input type="range" min={0.5} max={6} step={0.1} value={attachPct} onChange={(e) => setAttachPct(Number(e.target.value))} className="w-full accent-[#00BAF2]" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Active Soundbox Base</span>
                <span className="text-[#002970]">{activeSoundboxMillions}M shops</span>
              </div>
              <input type="range" min={2} max={20} step={1} value={activeSoundboxMillions} onChange={(e) => setActiveSoundboxMillions(Number(e.target.value))} className="w-full accent-[#002970]" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Merchant Opt-In Rate</span>
                <span className="text-[#002970]">{merchantOptInPct.toFixed(1)}%</span>
              </div>
              <input type="range" min={0.5} max={8} step={0.5} value={merchantOptInPct} onChange={(e) => setMerchantOptInPct(Number(e.target.value))} className="w-full accent-[#00BAF2]" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Avg. Merchant Daily Fee</span>
                <span className="text-[#002970]">₹{avgDailyPremium}/day</span>
              </div>
              <input type="range" min={5} max={12} step={1} value={avgDailyPremium} onChange={(e) => setAvgDailyPremium(Number(e.target.value))} className="w-full accent-[#002970]" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Broking Commission</span>
                <span className="text-[#002970]">{commissionPct}%</span>
              </div>
              <input type="range" min={10} max={25} step={1} value={commissionPct} onChange={(e) => setCommissionPct(Number(e.target.value))} className="w-full accent-emerald-600" />
            </div>
          </div>

          <div className="lg:col-span-5 bg-gradient-to-br from-[#002970] to-[#001d52] text-white rounded-2xl p-5 shadow-md flex flex-col justify-between space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-white/10 border border-white/15">
                <div className="text-[10px] uppercase text-cyan-200 font-semibold">Active Covers</div>
                <div className="text-xl font-extrabold mt-0.5">
                  {((consumerPolicies + merchantPolicies) / 1000).toFixed(0)}K
                </div>
                <div className="text-[10px] text-blue-200">
                  {(consumerPolicies / 1000).toFixed(0)}K cons · {(merchantPolicies / 1000).toFixed(0)}K merch
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/10 border border-white/15">
                <div className="text-[10px] uppercase text-cyan-200 font-semibold">Annualized GWP</div>
                <div className="text-xl font-extrabold mt-0.5">₹{totalGwpCr.toFixed(1)} Cr</div>
                <div className="text-[10px] text-blue-200">300 active shop days/yr</div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#00BAF2]/20 border border-[#00BAF2]/50">
              <div className="text-[10px] uppercase text-cyan-200 font-bold">Indicative Annual Broking Revenue</div>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-2xl font-extrabold text-white">₹{brokingRevCr.toFixed(1)} Cr</span>
                <span className="text-xs font-bold text-emerald-300">{liftX.toFixed(1)}× vs static checkbox</span>
              </div>
            </div>

            <p className="text-[10px] text-blue-200/80">
              Static checkbox baseline assumes 0.5% consumer attach only, no merchant Pay-As-You-Earn Soundbox shield.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

interface PolicyCopilotCardProps {
  policyId: string;
  language?: "en" | "hi" | "mr";
  onChangePolicy?: (policyId: string) => void;
  noMatchedSachet?: boolean;
  quickQuestions: string[];
  copilotQuery: string;
  setCopilotQuery: (v: string) => void;
  copilotLoading: boolean;
  copilotAnswer: CopilotResponse | null;
  onAsk: (q: string) => void;
  onOpenClause: (c: PolicyClause) => void;
}

function PolicyCopilotCard({
  policyId,
  language = "en",
  onChangePolicy,
  noMatchedSachet,
  quickQuestions,
  copilotQuery,
  setCopilotQuery,
  copilotLoading,
  copilotAnswer,
  onAsk,
  onOpenClause,
}: PolicyCopilotCardProps) {
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const startVoiceInput = () => {
    setVoiceError(null);
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onstart: (() => void) | null;
        onend: (() => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onstart: (() => void) | null;
        onend: (() => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        start: () => void;
      };
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setVoiceError("Mic voice input requires Chrome/Edge/Safari SpeechRecognition support.");
      return;
    }
    const rec = new SR();
    rec.lang = language === "hi" ? "hi-IN" : language === "mr" ? "mr-IN" : "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = (ev) => {
      setListening(false);
      setVoiceError(`Mic error: ${ev?.error || "permission denied"}`);
    };
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setCopilotQuery(transcript);
        onAsk(transcript);
      }
    };
    rec.start();
  };

  const speakAnswer = (text: string) => {
    speakWithIndianVoice(text, language);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col h-full justify-between space-y-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#002970] uppercase tracking-wider">
            Zero-Jargon Policy Copilot
          </h2>
          <div className="flex items-center gap-1.5">
            <LiveAiPill
              usedLlm={copilotAnswer?.used_llm}
              latencyMs={copilotAnswer?.latency_ms}
            />
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              Clause RAG
            </span>
          </div>
        </div>
        {onChangePolicy && (
          <div className="flex items-center gap-2 text-[11px]">
            <span className="text-slate-500 font-semibold whitespace-nowrap">Policy:</span>
            <select
              value={policyId}
              onChange={(e) => onChangePolicy(e.target.value)}
              className="flex-1 text-xs border border-slate-300 rounded-lg px-2 py-1 bg-slate-50 font-medium text-[#002970]"
            >
              <option value="opd_health">OPD &amp; Diagnostics Cover (₹29/mo)</option>
              <option value="travel_shield">Travel &amp; Baggage Shield (₹19/trip)</option>
              <option value="device_protect">Gadget Screen &amp; Liquid Shield (₹49/mo)</option>
              <option value="life_sachet">Saral Jeevan Micro-Life (₹49/mo · ₹3L)</option>
              <option value="merchant_shield">Vyapar Sachet Business Shield (₹5–₹12/day)</option>
            </select>
          </div>
        )}
        {noMatchedSachet && (
          <div className="text-[11px] px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
            This custom spend isn&apos;t matched to a micro-sachet above — Copilot below lets you inspect any of our 5 live policies manually.
          </div>
        )}
        <p className="text-xs text-slate-500">
          Type or tap the mic ({language === "hi" ? "हिंदी" : language === "mr" ? "मराठी" : "EN"}) to ask about coverage, waiting periods, or exclusions.
        </p>

        <div className="flex flex-wrap gap-1.5">
          {quickQuestions.map((q, idx) => (
            <button
              key={idx}
              onClick={() => {
                setCopilotQuery(q);
                onAsk(q);
              }}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#E6F7FD] text-slate-700 hover:text-[#002970] font-medium transition-colors text-left"
            >
              {q}
            </button>
          ))}
        </div>

        {copilotLoading && (
          <div className="p-4 rounded-xl border border-slate-200 text-xs text-slate-600 animate-shimmer">
            Checking policy wording and verifying clause citations...
          </div>
        )}

        {copilotAnswer && !copilotLoading && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 animate-fade-in-up">
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                {copilotAnswer.answer}
              </div>
              <button
                type="button"
                onClick={() => speakAnswer(copilotAnswer.answer)}
                className="p-1.5 rounded-lg bg-white hover:bg-[#E6F7FD] border border-slate-200 text-[#002970] shrink-0"
                title="Listen to answer"
                aria-label="Listen to answer"
              >
                <FiVolume2 className="w-3.5 h-3.5" />
              </button>
            </div>
            {copilotAnswer.citations.length > 0 && (
              <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-1.5">
                {copilotAnswer.citations.map((c) => (
                  <button
                    key={c.clause_id}
                    onClick={() => onOpenClause(c)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E6F7FD] hover:bg-cyan-100 text-[#002970] text-[11px] font-semibold border border-[#00BAF2]/40 transition-colors"
                  >
                    <FiBookOpen className="w-3 h-3" />
                    <span>
                      [{c.clause_id}] p.{c.page}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {voiceError && (
          <p className="text-[11px] text-rose-600">{voiceError}</p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAsk(copilotQuery);
        }}
        className="flex items-center gap-2 pt-2 border-t border-slate-100"
      >
        <button
          type="button"
          onClick={startVoiceInput}
          disabled={copilotLoading}
          className={`p-2.5 rounded-xl border transition-all ${
            listening
              ? "bg-rose-600 text-white border-rose-600 animate-pulse"
              : "bg-slate-100 hover:bg-[#E6F7FD] text-[#002970] border-slate-200"
          }`}
          title={`Speak question (${language === "hi" ? "Hindi" : language === "mr" ? "Marathi" : "English"})`}
          aria-label="Speak question"
        >
          {listening ? <FiMicOff className="w-4 h-4" /> : <FiMic className="w-4 h-4" />}
        </button>
        <input
          type="text"
          value={copilotQuery}
          onChange={(e) => setCopilotQuery(e.target.value)}
          placeholder={
            listening
              ? "Listening... speak your question"
              : "Ask by text or mic about exclusions, waiting periods..."
          }
          className="flex-1 text-xs border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#00BAF2]"
        />
        <button
          type="submit"
          disabled={copilotLoading || !copilotQuery.trim()}
          className="p-2.5 rounded-xl bg-[#002970] hover:bg-blue-900 disabled:opacity-40 text-white transition-all hover:scale-105"
          aria-label="Ask policy copilot"
        >
          <FiSend className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
