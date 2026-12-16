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
} from "react-icons/fi";
import {
  ClaimPrecheckResponse,
  CopilotResponse,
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
    quickQuestions: [
      "Are protein powders or dental scaling covered?",
      "What documents do I need for an OPD claim?",
      "Is there any waiting period for accidents?",
    ],
  },
  {
    id: "travel",
    label: "IRCTC / IndiGo Booking",
    merchant: "IndiGo Airlines",
    amount: 3850,
    policyId: "travel_shield",
    quickQuestions: [
      "How does the instant delay payout work?",
      "What if my flight is delayed by 45 minutes?",
      "What do I need if my checked bag is lost?",
    ],
  },
  {
    id: "electronics",
    label: "Smartphone Purchase (UPI/EMI)",
    merchant: "Croma Retail",
    amount: 24999,
    policyId: "device_protect",
    quickQuestions: [
      "When does screen crack coverage start?",
      "Can I get it repaired at any local shop?",
      "Is phone theft covered?",
    ],
  },
];

const SAMPLE_CLAIMS = [
  {
    label: "Valid Pharmacy + Rx Bill",
    policyId: "opd_health",
    text: "Apollo Pharmacy Tax Invoice #INV-2026-8841 | GSTIN: 27AABCA1234F1Z5 | Date: 14-Dec-2026 | Patient: Rajesh Sharma | Items: Augmentin 625mg, CBC Blood Test | Total Paid via Paytm UPI Ref 6349102938: Rs. 1,450 | Attached: Signed Prescription by Dr. A. Kulkarni (MBBS, MD, NMC Reg #MH-44912).",
  },
  {
    label: "Missing Rx & GSTIN",
    policyId: "opd_health",
    text: "Local Medical Store Rough Slip | Date: 14-Dec-2026 | Cash paid Rs. 850 for fever tablets and blood test. No GST number on slip. Doctor prescription not attached.",
  },
  {
    label: "Excluded Cosmetic Claim",
    policyId: "opd_health",
    text: "BrightSmile Dental Studio Tax Invoice #BS-901 | GSTIN: 27AADCB9876K1Z2 | Date: 14-Dec-2026 | Procedure: Cosmetic Teeth Whitening & Scaling + Whey Protein Supplement | Paid via UPI: Rs. 4,500.",
  },
];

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

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("consumer");
  const [language, setLanguage] = useState<"en" | "hi">("en");
  const [dpdpConsent, setDpdpConsent] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Generate Paytm Suraksha interactive sequence state
  const [genStage, setGenStage] = useState<0 | 1 | 2 | 3>(0);
  const [generatedPolicyCode, setGeneratedPolicyCode] = useState<string | null>(null);

  // Consumer state
  const [selectedScenario, setSelectedScenario] = useState(SCENARIOS[0]);
  const [cityTier, setCityTier] = useState("Tier 2");
  const [recLoading, setRecLoading] = useState(false);
  const [recommendation, setRecommendation] = useState<RecommendResponse | null>(null);
  const [coverAdded, setCoverAdded] = useState(false);

  // Copilot state
  const [copilotQuery, setCopilotQuery] = useState("");
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotAnswer, setCopilotAnswer] = useState<CopilotResponse | null>(null);

  // Clause Drawer
  const [drawerClause, setDrawerClause] = useState<PolicyClause | null>(null);

  // Merchant state
  const [shopType, setShopType] = useState("Kirana & General Store");
  const [dailyVolume, setDailyVolume] = useState(4500);
  const [staffCount, setStaffCount] = useState(2);
  const [hasSoundbox, setHasSoundbox] = useState(true);
  const [merchantQuote, setMerchantQuote] = useState<MerchantUnderwriteResponse | null>(null);
  const [merchantActive, setMerchantActive] = useState(false);

  // Claims state
  const [claimPolicyId, setClaimPolicyId] = useState("opd_health");
  const [claimText, setClaimText] = useState(SAMPLE_CLAIMS[0].text);
  const [claimFile, setClaimFile] = useState<File | null>(null);
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimResult, setClaimResult] = useState<ClaimPrecheckResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const workspaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (total > 0) {
        setScrollProgress(Math.min(100, Math.round((window.scrollY / total) * 100)));
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleGenerateSuraksha = async () => {
    if (!dpdpConsent) {
      setErrorMsg("Enable DPDP Act consent to generate Paytm Suraksha.");
      return;
    }
    setGenStage(1);
    setGeneratedPolicyCode(null);
    setTimeout(() => setGenStage(2), 450);
    await runMomentTrigger(selectedScenario, language, cityTier);
    setGenStage(3);
    setGeneratedPolicyCode(`SURAKSHA-${selectedScenario.id.toUpperCase().slice(0, 3)}-${Math.floor(1000 + Math.random() * 9000)}`);
    workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const runMomentTrigger = async (sc = selectedScenario, lang = language, tier = cityTier) => {
    if (!dpdpConsent) {
      setErrorMsg("Enable DPDP Act consent to allow contextual transaction analysis.");
      return;
    }
    setErrorMsg(null);
    setRecLoading(true);
    setCoverAdded(false);
    try {
      const data = await postJson<RecommendResponse>("/api/recommend", {
        scenario: sc.id,
        merchant_name: sc.merchant,
        amount: sc.amount,
        city_tier: tier,
        language: lang,
      });
      setRecommendation(data);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Failed to generate recommendation");
    } finally {
      setRecLoading(false);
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

  const runMerchantUnderwrite = async () => {
    setErrorMsg(null);
    try {
      const data = await postJson<MerchantUnderwriteResponse>("/api/merchant/underwrite", {
        shop_type: shopType,
        daily_upi_volume: dailyVolume,
        staff_count: staffCount,
        has_soundbox: hasSoundbox,
      });
      setMerchantQuote(data);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Underwriting failed");
    }
  };

  const runClaimPrecheck = async () => {
    setErrorMsg(null);
    setClaimLoading(true);
    try {
      let data: ClaimPrecheckResponse;
      if (claimFile) {
        const fd = new FormData();
        fd.append("policy_id", claimPolicyId);
        fd.append("file", claimFile);
        data = await postFormData<ClaimPrecheckResponse>("/api/claims/precheck-file", fd);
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

  useEffect(() => {
    runMomentTrigger(SCENARIOS[0], "en", "Tier 2");
    runMerchantUnderwrite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeTab === "merchant") {
      runMerchantUnderwrite();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shopType, dailyVolume, staffCount, hasSoundbox]);

  const activePolicyId = activeTab === "merchant" ? "merchant_shield" : selectedScenario.policyId;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Scroll Progress Indicator */}
      <div className="fixed top-0 left-0 right-0 h-1 z-50 bg-transparent pointer-events-none">
        <div
          className="h-full bg-gradient-to-r from-[#00BAF2] to-emerald-400 transition-all duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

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
                  Hackathon Prototype
                </span>
              </div>
              <p className="text-[11px] text-blue-200">
                Insurance: from afterthought to default
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                const nextLang = language === "en" ? "hi" : "en";
                setLanguage(nextLang);
                if (activeTab === "consumer") runMomentTrigger(selectedScenario, nextLang, cityTier);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold transition-all hover:scale-105"
              title="Toggle English / Hindi"
            >
              <FiGlobe className="w-3.5 h-3.5 text-[#00BAF2]" />
              <span>{language === "en" ? "English" : "हिंदी (Hindi)"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Animated Hero Banner + Generate Paytm Suraksha Action */}
      <section className="bg-gradient-to-br from-[#002970] via-[#003694] to-[#001d52] text-white border-b border-blue-900/50">
        <div className="max-w-6xl mx-auto px-4 py-8 md:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3 animate-fade-in-up">
            <div className="flex items-center gap-3">
              <img
                src="/logo.png"
                alt="Paytm Suraksha AI Shield"
                className="w-12 h-12 rounded-2xl shadow-lg border border-white/20 animate-float object-cover"
              />
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00BAF2]/15 border border-[#00BAF2]/40 text-cyan-200 text-[11px] font-semibold">
                <FiActivity className="w-3.5 h-3.5 text-[#00BAF2]" />
                <span>AI-Native Embedded Protection for UPI &amp; Soundbox</span>
              </div>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight leading-tight">
              Generate Contextual Protection in 1 Tap —{" "}
              <span className="text-[#00BAF2]">Zero Jargon, Zero Dark Patterns</span>
            </h1>
            <p className="text-xs md:text-sm text-blue-100/90 max-w-xl leading-relaxed">
              Live AI classifies transaction risk at the moment of payment, explains exclusions in Hindi or English with strict clause citations, and pre-audits claims before rejection.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                onClick={handleGenerateSuraksha}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00BAF2] hover:bg-cyan-400 text-[#002970] font-extrabold text-xs shadow-lg shadow-cyan-500/25 transition-all hover:-translate-y-0.5 active:translate-y-0"
              >
                <FiZap className="w-4 h-4" />
                <span>Generate Paytm Suraksha</span>
              </button>
              <a
                href="#architecture"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
              >
                <span>Explore AI Architecture</span>
                <FiArrowDown className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Animated Live Pipeline Status Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/20 p-4 space-y-3 animate-fade-in-up">
              <div className="flex items-center justify-between text-xs font-semibold text-cyan-200">
                <span className="flex items-center gap-1.5">
                  <FiCpu className="w-4 h-4 text-[#00BAF2]" />
                  Live Suraksha Generation Pipeline
                </span>
                {generatedPolicyCode && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-mono text-[10px]">
                    {generatedPolicyCode}
                  </span>
                )}
              </div>
              <div className="space-y-2 text-xs">
                {[
                  { step: 1, label: "1. Classify UPI / Merchant Risk Context" },
                  { step: 2, label: "2. Ground Terms & Exclusions via RAG" },
                  { step: 3, label: "3. Generate 1-Tap Sachet Suraksha Card" },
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

      {/* Sub-header Navigation + DPDP Consent Bar */}
      <div ref={workspaceRef} className="bg-white border-b border-slate-200 sticky top-16 z-20">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
            <button
              onClick={() => {
                setActiveTab("consumer");
                setCopilotAnswer(null);
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "consumer"
                  ? "bg-white text-[#002970] shadow-sm scale-[1.02]"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FiSmartphone className="w-3.5 h-3.5" />
              <span>1. Consumer Moment-of-Need</span>
            </button>
            <button
              onClick={() => {
                setActiveTab("merchant");
                setCopilotAnswer(null);
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "merchant"
                  ? "bg-white text-[#002970] shadow-sm scale-[1.02]"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FiBriefcase className="w-3.5 h-3.5" />
              <span>2. Merchant Business Shield</span>
            </button>
            <button
              onClick={() => setActiveTab("claims")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "claims"
                  ? "bg-white text-[#002970] shadow-sm scale-[1.02]"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FiFileText className="w-3.5 h-3.5" />
              <span>3. AI Claim Readiness Check</span>
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dpdpConsent}
              onChange={(e) => setDpdpConsent(e.target.checked)}
              className="rounded border-slate-300 text-[#002970] focus:ring-[#00BAF2]"
            />
            <FiLock className="w-3.5 h-3.5 text-emerald-600" />
            <span>DPDP Act Consent: Allow AI context check on this session</span>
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
            {/* Left: Simulated Paytm Transaction + Contextual Cover */}
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-bold text-[#002970] uppercase tracking-wider">
                    Paytm Payment Moment Simulator
                  </h2>
                  <select
                    value={cityTier}
                    onChange={(e) => {
                      setCityTier(e.target.value);
                      runMomentTrigger(selectedScenario, language, e.target.value);
                    }}
                    className="text-xs border border-slate-300 rounded-lg px-2.5 py-1 bg-slate-50 font-medium"
                  >
                    <option value="Tier 1">Tier 1 City</option>
                    <option value="Tier 2">Tier 2 Town (e.g. Nashik)</option>
                    <option value="Tier 3">Tier 3 Town (e.g. Satara)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4">
                  {SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      onClick={() => {
                        setSelectedScenario(sc);
                        setCopilotAnswer(null);
                        runMomentTrigger(sc, language, cityTier);
                      }}
                      className={`p-3 rounded-xl border text-left transition-all duration-200 hover:-translate-y-0.5 ${
                        selectedScenario.id === sc.id
                          ? "border-[#00BAF2] bg-[#E6F7FD] text-[#002970] shadow-sm"
                          : "border-slate-200 hover:border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      <div className="text-xs font-bold">{sc.merchant}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Rs. {sc.amount.toLocaleString("en-IN")}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Contextual AI Insurance Card */}
                <div className="rounded-2xl border-2 border-[#00BAF2]/40 bg-gradient-to-br from-[#E6F7FD]/70 to-white p-4 transition-all">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg bg-[#002970] text-white">
                        <FiShield className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-[#002970]">
                          {recommendation?.headline || "Analyzing transaction risk..."}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {recommendation?.policy.name} ({recommendation?.policy.premium_display})
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 whitespace-nowrap">
                      Cover: {recommendation?.policy.sum_insured.split("(")[0]}
                    </span>
                  </div>

                  <div className={`mt-3 p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 leading-relaxed whitespace-pre-line ${recLoading ? "animate-shimmer" : ""}`}>
                    {recLoading ? "AI is summarizing policy terms in plain language..." : recommendation?.ai_summary}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <FiCheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                      {recommendation?.cta_note}
                    </span>
                    <button
                      onClick={() => setCoverAdded(!coverAdded)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-all hover:scale-105 active:scale-95 ${
                        coverAdded
                          ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/20"
                          : "bg-[#002970] hover:bg-blue-900 text-white"
                      }`}
                    >
                      {coverAdded ? "Protection Added (1-Tap)" : "Add Protection"}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Grounded Policy Copilot */}
            <div className="lg:col-span-6">
              <PolicyCopilotCard
                policyId={activePolicyId}
                quickQuestions={selectedScenario.quickQuestions}
                copilotQuery={copilotQuery}
                setCopilotQuery={setCopilotQuery}
                copilotLoading={copilotLoading}
                copilotAnswer={copilotAnswer}
                onAsk={(q) => askCopilot(activePolicyId, q)}
                onOpenClause={(c) => setDrawerClause(c)}
              />
            </div>
          </div>
        )}

        {activeTab === "merchant" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in-up">
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#002970] uppercase tracking-wider">
                    Paytm for Business — Sachet Underwriter
                  </h2>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-cyan-50 text-[#002970] border border-cyan-200">
                    Pay-As-You-Earn
                  </span>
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
                    <span className="text-[#002970]">Rs. {dailyVolume.toLocaleString("en-IN")} / day</span>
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

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasSoundbox}
                    onChange={(e) => setHasSoundbox(e.target.checked)}
                    className="rounded border-slate-300 text-[#002970]"
                  />
                  <span>Active Paytm Soundbox / POS Device</span>
                </label>

                {merchantQuote && (
                  <div className="rounded-2xl border-2 border-[#002970]/15 bg-slate-50 p-4 space-y-3 transition-all">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-[#002970]">
                          {merchantQuote.tier_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {merchantQuote.deduction_model}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-extrabold text-[#002970]">
                          Rs. {merchantQuote.daily_premium_inr}
                          <span className="text-xs font-normal text-slate-500">/day</span>
                        </div>
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          Only {merchantQuote.effective_upi_fee_pct}% of daily UPI
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                        <div className="text-[10px] text-slate-500 uppercase">Stock &amp; Fire/Flood</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          Rs. {merchantQuote.coverage_breakdown.stock_fire_flood_burglary_inr.toLocaleString("en-IN")}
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
                          Rs. {merchantQuote.coverage_breakdown.staff_accident_cover_inr.toLocaleString("en-IN")}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => setMerchantActive(!merchantActive)}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all hover:scale-[1.01] ${
                        merchantActive
                          ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/20"
                          : "bg-[#002970] hover:bg-blue-900 text-white"
                      }`}
                    >
                      {merchantActive
                        ? "Vyapar Shield Active — Auto-Deduct Enabled"
                        : "Activate Sachet Cover via UPI Settlement"}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <PolicyCopilotCard
                policyId="merchant_shield"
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
                  Catch missing GST invoices, missing prescriptions, or exclusions BEFORE submitting your claim.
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
                        setClaimFile(null);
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

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Bill / Invoice Text (or upload PDF/TXT below)
                </label>
                <textarea
                  rows={4}
                  value={claimText}
                  onChange={(e) => {
                    setClaimFile(null);
                    setClaimText(e.target.value);
                  }}
                  className="w-full text-xs border border-slate-300 rounded-xl p-3 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#00BAF2]"
                />
              </div>

              <label className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 hover:border-[#00BAF2] rounded-xl p-3 cursor-pointer text-xs text-slate-600 bg-slate-50 transition-colors">
                <FiUploadCloud className="w-4 h-4 text-[#002970]" />
                <span>
                  {claimFile ? `Selected: ${claimFile.name}` : "Or upload a real PDF / TXT bill"}
                </span>
                <input
                  type="file"
                  accept=".pdf,.txt"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) setClaimFile(e.target.files[0]);
                  }}
                />
              </label>

              <button
                onClick={runClaimPrecheck}
                disabled={claimLoading}
                className="w-full py-2.5 rounded-xl bg-[#002970] hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all hover:scale-[1.01]"
              >
                <FiZap className="w-4 h-4 text-[#00BAF2]" />
                <span>{claimLoading ? "Running AI Policy Audit..." : "Run AI Claim Readiness Check"}</span>
              </button>
            </div>

            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#002970] uppercase tracking-wider mb-4">
                Verification Result
              </h3>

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
                          <FiCheckCircle className="w-7 h-7 text-emerald-600" />
                        ) : claimResult.status === "ACTION_NEEDED" ? (
                          <FiAlertTriangle className="w-7 h-7 text-amber-500" />
                        ) : (
                          <FiXCircle className="w-7 h-7 text-rose-600" />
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

                    {/* Animated Score Bar */}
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
                      <span className="text-[10px] text-slate-400 uppercase block">Vendor / Hospital</span>
                      <span className="font-semibold">{claimResult.extracted_fields.vendor_or_hospital}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[10px] text-slate-400 uppercase block">Amount</span>
                      <span className="font-semibold">{claimResult.extracted_fields.amount_inr}</span>
                    </div>
                  </div>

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
                    <div className="pt-2">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                        Grounded Policy Clauses:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {claimResult.cited_clauses.map((c) => (
                          <button
                            key={c.clause_id}
                            onClick={() => setDrawerClause(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E6F7FD] hover:bg-cyan-100 text-[#002970] text-xs font-semibold border border-[#00BAF2]/40 transition-colors"
                          >
                            <FiBookOpen className="w-3 h-3" />
                            <span>[{c.clause_id}] {c.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Scroll-Revealed Architecture & Business Case Section */}
      <section id="architecture" className="bg-white border-t border-slate-200 py-12 px-4 mt-8">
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
                Built around Paytm&apos;s UPI + Soundbox distribution, IRDAI anti-mis-selling rules, and DPDP Act privacy.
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
                  Remove the AI and you revert to ignored checkboxes and 40-page PDFs. AI powers real-time intent classification, Hindi/English jargon translation, clause-cited RAG, and pre-claim bill auditing.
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
                  40M+ merchants with Soundbox/UPI settlements + Paytm Insurance Broking Pvt. Ltd. license enables zero-CAC Pay-As-You-Earn sachet distribution (₹5–₹12/day) where traditional insurers cannot reach.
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
                  Pilot across 2 Tier-2 cities (Nashik &amp; Indore) with explicit DPDP consent and zero pre-checked boxes. North Star prove/kill metric: Contextual Attach Rate &ge; 4.5% and First-Time Claim Pass Rate &ge; 90%.
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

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

interface PolicyCopilotCardProps {
  policyId: string;
  quickQuestions: string[];
  copilotQuery: string;
  setCopilotQuery: (v: string) => void;
  copilotLoading: boolean;
  copilotAnswer: CopilotResponse | null;
  onAsk: (q: string) => void;
  onOpenClause: (c: PolicyClause) => void;
}

function PolicyCopilotCard({
  quickQuestions,
  copilotQuery,
  setCopilotQuery,
  copilotLoading,
  copilotAnswer,
  onAsk,
  onOpenClause,
}: PolicyCopilotCardProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col h-full justify-between space-y-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#002970] uppercase tracking-wider">
            Zero-Jargon Grounded Policy Copilot
          </h2>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
            Clause-Cited RAG
          </span>
        </div>
        <p className="text-xs text-slate-500">
          Ask anything about coverage, waiting periods, or exclusions. Answers are strictly grounded in policy clauses.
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
            <div className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
              {copilotAnswer.answer}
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
                    <span>[{c.clause_id}] p.{c.page}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAsk(copilotQuery);
        }}
        className="flex items-center gap-2 pt-2 border-t border-slate-100"
      >
        <input
          type="text"
          value={copilotQuery}
          onChange={(e) => setCopilotQuery(e.target.value)}
          placeholder="Ask about exclusions, waiting periods, or claim steps..."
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
