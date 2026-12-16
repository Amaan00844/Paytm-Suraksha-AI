# Paytm Suraksha AI — Insurance: From Afterthought to Default

**Theme:** 4. Insurance: from afterthought to default *(Paytm Build for India AI Hackathon – Mumbai)*

Paytm Suraksha AI is an AI-native embedded insurance layer that transforms insurance across Paytm's Consumer UPI and Merchant Soundbox ecosystems—turning protection from an ignored checkout checkbox into a contextual, jargon-free, high-trust default.

---

## Why AI Is Core (Not an Add-On)

If you remove the AI layer, the product reverts to static, ignored checkboxes and 40-page PDFs:
1. **Moment-of-Need Context Engine:** Classifies live UPI/checkout intent (Pharmacy, Travel, Electronics) and translates dense policy terms into a 3-bullet, English/Hindi summary at the exact moment of risk.
2. **Zero-Jargon Grounded Policy Copilot (Clause-Cited RAG):** Answers user and merchant coverage/exclusion questions strictly from policy wording with inline clause citations (`[OPD-4.1]`, `[MER-4.1]`), stripping any ungrounded claims.
3. **AI Claim Readiness Pre-Check:** Audits uploaded bills/PDFs against mandatory document rules and exclusions *before* submission, catching missing GST invoices, missing doctor registrations, or excluded items to prevent claim rejections.

---

## Product Pillars (Mapped to Paytm's Problem Statement)

| Pillar | Target Segment | Mechanism |
| :--- | :--- | :--- |
| **1. Moment-of-Need Micro-Cover** | Consumer UPI, Travel & Electronics | Contextual ₹19–₹49 sachet covers surfaced at peak risk without dark patterns. |
| **2. Tier 2+ Trust & Vernacular** | Underinsured Tier 2/3 India | Plain Hindi + English policy explanations and pre-submission claim readiness checks. |
| **3. Vyapar Sachet Business Shield** | 40M+ Paytm Kirana & SME Merchants | Pay-As-You-Earn (₹5–₹12/day) auto-deducted only on active UPI settlement days for Stock + Soundbox + Staff Accident. |

---

## Regulatory Realism & Right to Win

- **Paytm's Right to Win:** Unmatched UPI intent signals, 40M+ merchant footprint (Soundbox/Paytm for Business), and existing **Paytm Insurance Broking Pvt. Ltd.** licensing.
- **IRDAI Compliance:** Zero pre-checked boxes (no dark patterns), explicit opt-in, and verbatim clause citations to eliminate mis-selling.
- **DPDP Act 2023:** Explicit session-level user consent toggle before any transaction context or bill text is processed by AI.

---

## Size of Prize & 30–60 Day Pilot Plan

- **Addressable Market:** ~300M+ monthly active UPI users & 40M+ Paytm merchants in India where non-life/health insurance penetration remains under 4%.
- **12–24 Month Capture:** Even a 1.5% attach rate on high-intent transactions + 2% penetration among active Soundbox merchants unlocks high-margin recurring broking revenue beyond zero-MDR UPI.
- **Smallest Test (45-Day Pilot):** Launch in 2 Tier-2 cities (e.g., Nashik & Indore) across Pharmacy UPI scans + Kirana Soundbox merchants.
- **North Star Metric (Prove/Kill):** **Contextual Attach Rate (%)** (target >= 4.5%) alongside **First-Time Claim Pass Rate** (target >= 90%).

---

## Quickstart (Local Run)

### 1. Configure Environment
```bash
cp .env.example .env
# Add your NVIDIA_API_KEY in .env
```

### 2. Start FastAPI Backend (Port 8001)
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

### 3. Start Next.js Frontend (Port 3000)
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.
