import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

DB_PATH = Path(__file__).resolve().parents[1] / "data" / "suraksha_ledger.db"


def _conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(DB_PATH))
    con.row_factory = sqlite3.Row
    return con


def init_ledger() -> None:
    with _conn() as con:
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS policies (
                cert_id TEXT PRIMARY KEY,
                policy_id TEXT NOT NULL,
                policy_name TEXT NOT NULL,
                holder_type TEXT NOT NULL,
                merchant_or_context TEXT NOT NULL,
                premium_display TEXT NOT NULL,
                sum_insured TEXT NOT NULL,
                consent_ref TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'ACTIVE',
                created_at TEXT NOT NULL
            )
            """
        )
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS claims (
                claim_id TEXT PRIMARY KEY,
                policy_id TEXT NOT NULL,
                policy_name TEXT NOT NULL,
                vendor_or_hospital TEXT NOT NULL,
                amount_inr TEXT NOT NULL,
                readiness_score INTEGER NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_type TEXT NOT NULL,
                ref_id TEXT NOT NULL,
                detail TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        con.commit()


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def log_audit(event_type: str, ref_id: str, detail: str) -> Dict[str, Any]:
    created_at = _now_iso()
    with _conn() as con:
        cur = con.execute(
            "INSERT INTO audit_logs (event_type, ref_id, detail, created_at) VALUES (?, ?, ?, ?)",
            (event_type, ref_id, detail, created_at),
        )
        con.commit()
        row_id = cur.lastrowid
    return {
        "id": row_id,
        "event_type": event_type,
        "ref_id": ref_id,
        "detail": detail,
        "created_at": created_at,
    }


def list_audit_logs() -> List[Dict[str, Any]]:
    with _conn() as con:
        rows = con.execute(
            "SELECT * FROM audit_logs ORDER BY id DESC LIMIT 40"
        ).fetchall()
    return [dict(r) for r in rows]


def activate_policy(
    policy_id: str,
    policy_name: str,
    holder_type: str,
    merchant_or_context: str,
    premium_display: str,
    sum_insured: str,
    consent_ref: Optional[str] = None,
) -> Dict[str, Any]:
    prefix = policy_id.split("_")[0].upper()[:3]
    cert_id = f"PS-{prefix}-{secrets.randbelow(9000) + 1000}"
    consent_id = consent_ref or f"DPDP-{secrets.token_hex(3).upper()}"
    created_at = _now_iso()

    with _conn() as con:
        con.execute(
            """
            INSERT INTO policies (
                cert_id, policy_id, policy_name, holder_type,
                merchant_or_context, premium_display, sum_insured,
                consent_ref, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
            """,
            (
                cert_id,
                policy_id,
                policy_name,
                holder_type,
                merchant_or_context,
                premium_display,
                sum_insured,
                consent_id,
                created_at,
            ),
        )
        con.commit()

    log_audit("POLICY_ACTIVATED", cert_id, f"{policy_name} ({consent_id})")
    return {
        "cert_id": cert_id,
        "policy_id": policy_id,
        "policy_name": policy_name,
        "holder_type": holder_type,
        "merchant_or_context": merchant_or_context,
        "premium_display": premium_display,
        "sum_insured": sum_insured,
        "consent_ref": consent_id,
        "status": "ACTIVE",
        "created_at": created_at,
    }


def get_policy_record(cert_id: str) -> Optional[Dict[str, Any]]:
    with _conn() as con:
        row = con.execute("SELECT * FROM policies WHERE cert_id = ?", (cert_id,)).fetchone()
    return dict(row) if row else None


def list_policies_ledger() -> List[Dict[str, Any]]:
    with _conn() as con:
        rows = con.execute(
            "SELECT * FROM policies ORDER BY rowid DESC LIMIT 30"
        ).fetchall()
    return [dict(r) for r in rows]


def cancel_policy(cert_id: str) -> Optional[Dict[str, Any]]:
    with _conn() as con:
        cur = con.execute(
            "UPDATE policies SET status = 'CANCELLED' WHERE cert_id = ?",
            (cert_id,),
        )
        con.commit()
        if cur.rowcount == 0:
            return None
        row = con.execute("SELECT * FROM policies WHERE cert_id = ?", (cert_id,)).fetchone()
    record = dict(row) if row else None
    if record:
        log_audit("POLICY_CANCELLED", cert_id, f"User 1-click cancelled {record['policy_name']}")
    return record


def submit_claim(
    policy_id: str,
    policy_name: str,
    vendor_or_hospital: str,
    amount_inr: str,
    readiness_score: int,
    status_override: Optional[str] = None,
) -> Dict[str, Any]:
    claim_id = f"CLM-{secrets.randbelow(90000) + 10000}"
    created_at = _now_iso()
    status = status_override or ("FAST_TRACK_SUBMITTED" if readiness_score >= 80 else "UNDER_REVIEW")

    with _conn() as con:
        con.execute(
            """
            INSERT INTO claims (
                claim_id, policy_id, policy_name, vendor_or_hospital,
                amount_inr, readiness_score, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                claim_id,
                policy_id,
                policy_name,
                vendor_or_hospital,
                amount_inr,
                readiness_score,
                status,
                created_at,
            ),
        )
        con.commit()

    log_audit(
        "PARAMETRIC_PAYOUT" if status == "PARAMETRIC_PAID" else "CLAIM_SUBMITTED",
        claim_id,
        f"{vendor_or_hospital} · {amount_inr} ({status})",
    )
    return {
        "claim_id": claim_id,
        "policy_id": policy_id,
        "policy_name": policy_name,
        "vendor_or_hospital": vendor_or_hospital,
        "amount_inr": amount_inr,
        "readiness_score": readiness_score,
        "status": status,
        "created_at": created_at,
    }


def trigger_parametric_travel_payout(cert_id: str) -> Optional[Dict[str, Any]]:
    pol = get_policy_record(cert_id)
    if not pol or pol["policy_id"] != "travel_shield" or pol["status"] != "ACTIVE":
        return None
    return submit_claim(
        policy_id="travel_shield",
        policy_name=pol["policy_name"],
        vendor_or_hospital=f"Auto PNR Trigger (>90m delay) — {pol['merchant_or_context']}",
        amount_inr="Rs. 1,000",
        readiness_score=100,
        status_override="PARAMETRIC_PAID",
    )


def list_claims_ledger() -> List[Dict[str, Any]]:
    with _conn() as con:
        rows = con.execute(
            "SELECT * FROM claims ORDER BY rowid DESC LIMIT 30"
        ).fetchall()
    return [dict(r) for r in rows]


def clear_all_ledger() -> None:
    with _conn() as con:
        con.execute("DELETE FROM policies")
        con.execute("DELETE FROM claims")
        con.execute("DELETE FROM audit_logs")
        con.commit()


init_ledger()
