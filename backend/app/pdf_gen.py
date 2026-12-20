from typing import Any, Dict
import pymupdf


def generate_policy_certificate_pdf(record: Dict[str, Any], policy_meta: Dict[str, Any]) -> bytes:
    """Generate a formatted A4 Policy Certificate PDF using PyMuPDF."""
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)  # A4

    navy = (0.0, 0.16, 0.44)
    cyan = (0.0, 0.73, 0.95)
    slate = (0.20, 0.25, 0.33)
    light_bg = (0.94, 0.98, 1.0)
    border = (0.75, 0.85, 0.93)
    green = (0.06, 0.50, 0.31)

    # Header banner
    page.draw_rect(pymupdf.Rect(0, 0, 595, 112), color=navy, fill=navy)
    page.draw_rect(pymupdf.Rect(0, 112, 595, 117), color=cyan, fill=cyan)

    page.insert_text((36, 46), "PAYTM SURAKSHA AI", fontsize=20, fontname="hebo", color=(1, 1, 1))
    page.insert_text(
        (36, 68),
        "Certificate of Embedded Micro-Insurance (Prototype Illustration)",
        fontsize=10.5,
        fontname="helv",
        color=(0.82, 0.92, 1.0),
    )
    page.insert_text(
        (36, 90),
        "Distributed via Paytm Insurance Broking Pvt. Ltd. | IRDAI & DPDP Act 2023 Aligned",
        fontsize=8.5,
        fontname="helv",
        color=(0.70, 0.86, 0.98),
    )

    # Status pill
    status = record.get("status", "ACTIVE")
    pill_color = green if status == "ACTIVE" else (0.60, 0.15, 0.15)
    page.draw_rect(pymupdf.Rect(455, 34, 559, 60), color=pill_color, fill=pill_color)
    page.insert_text((482, 51), status, fontsize=11, fontname="hebo", color=(1, 1, 1))

    # Summary box
    y = 140
    page.draw_rect(pymupdf.Rect(36, y, 559, y + 148), color=border, fill=light_bg, width=1)
    page.insert_text((50, y + 24), "POLICY SCHEDULE", fontsize=11, fontname="hebo", color=navy)

    rows = [
        ("Certificate ID", record.get("cert_id", "-")),
        ("Policy Name", record.get("policy_name", "-")),
        ("Holder Type", record.get("holder_type", "consumer").title()),
        ("Covered Context", record.get("merchant_or_context", "-")),
        ("Sum Insured", record.get("sum_insured", "-")),
        ("Premium", record.get("premium_display", "-")),
        ("Issued At", record.get("created_at", "-")),
        ("DPDP Consent Ref", record.get("consent_ref", "-")),
    ]
    ry = y + 46
    for label, val in rows:
        page.insert_text((50, ry), f"{label}:", fontsize=9.2, fontname="hebo", color=slate)
        page.insert_text((185, ry), str(val)[:62], fontsize=9.2, fontname="helv", color=(0.06, 0.09, 0.16))
        ry += 13

    # Clauses section
    cy = y + 178
    page.insert_text((36, cy), "KEY POLICY TERMS & EXCLUSIONS (VERBATIM)", fontsize=11, fontname="hebo", color=navy)
    page.draw_line((36, cy + 5), (559, cy + 5), color=cyan, width=1.5)
    cy += 22

    for clause in policy_meta.get("clauses", []):
        box_h = 68
        if cy + box_h > 760:
            break
        page.draw_rect(pymupdf.Rect(36, cy, 559, cy + box_h), color=border, fill=(0.985, 0.99, 1.0), width=0.8)
        page.insert_text(
            (48, cy + 16),
            f"[{clause['clause_id']}]  {clause['title']}  (Page {clause['page']})",
            fontsize=9.5,
            fontname="hebo",
            color=navy,
        )
        page.insert_textbox(
            pymupdf.Rect(48, cy + 23, 547, cy + box_h - 6),
            clause["text"],
            fontsize=8.5,
            fontname="helv",
            color=slate,
        )
        cy += box_h + 10

    # Footer
    page.draw_line((36, 782), (559, 782), color=border, width=0.8)
    page.insert_text(
        (36, 798),
        "Hackathon Prototype Certificate — Illustrative policy wording for demonstration only. Not a live insurance contract.",
        fontsize=8,
        fontname="helv",
        color=(0.45, 0.50, 0.56),
    )
    page.insert_text(
        (36, 812),
        f"DPDP Act 2023 Audit Reference: {record.get('consent_ref', '-')}  |  Verified explicit opt-in session (zero pre-checked boxes).",
        fontsize=7.6,
        fontname="helv",
        color=(0.45, 0.50, 0.56),
    )

    out = doc.tobytes()
    doc.close()
    return out


def generate_sample_bill_pdf() -> bytes:
    """Generate a real downloadable sample GST + Rx Pharmacy Invoice PDF for live claim upload testing."""
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=480)

    navy = (0.0, 0.16, 0.44)
    slate = (0.20, 0.25, 0.33)
    border = (0.78, 0.83, 0.88)

    page.draw_rect(pymupdf.Rect(30, 30, 565, 445), color=border, fill=(1, 1, 1), width=1.2)
    page.draw_rect(pymupdf.Rect(30, 30, 565, 86), color=navy, fill=navy)
    page.insert_text((48, 56), "APOLLO PHARMACY — TAX INVOICE", fontsize=16, fontname="hebo", color=(1, 1, 1))
    page.insert_text((48, 74), "GSTIN: 27AABCA1234F1Z5   |   Invoice #INV-2026-8841   |   Date: 19-Dec-2026", fontsize=9, fontname="helv", color=(0.82, 0.92, 1.0))

    lines = [
        "Patient Name: Rajesh Sharma (Age 34, Nashik)",
        "Prescribing Doctor: Dr. A. Kulkarni (MBBS, MD) — NMC Reg #MH-44912",
        "Prescription Attached: YES — Signed clinical prescription dated 19-Dec-2026",
        "",
        "Itemized Particulars:",
        "1. Augmentin 625mg Duo Tablets (Strip of 10) .................. Rs.   450.00",
        "2. CBC + Dengue NS1 Antigen Blood Test (Partner Lab) .......... Rs. 1,000.00",
        "---------------------------------------------------------------------------",
        "CGST (included) + Total Payable ............................... Rs. 1,450.00",
        "",
        "Payment Method: Paytm UPI (Ref #634910293812) — PAID",
        "Note: Sample synthetic invoice for Paytm Suraksha AI live PDF audit demo.",
    ]
    y = 122
    for line in lines:
        font = "hebo" if line.startswith("CGST") or line.startswith("Itemized") else "helv"
        page.insert_text((48, y), line, fontsize=10, fontname=font, color=slate)
        y += 23

    out = doc.tobytes()
    doc.close()
    return out


def generate_sample_receipt_png() -> bytes:
    """Render a realistic sample pharmacy receipt PNG image for live Vision OCR demo."""
    pdf_bytes = generate_sample_bill_pdf()
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        pix = doc[0].get_pixmap(dpi=150)
        return pix.tobytes("png")
    finally:
        doc.close()
