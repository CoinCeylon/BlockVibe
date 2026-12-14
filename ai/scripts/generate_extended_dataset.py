"""Generate 27 additional synthetic FairTender quotation fixtures.
Place this file in ai/scripts/ and run it from the ai directory.
"""
import json
from io import BytesIO
from pathlib import Path
from decimal import Decimal

import pymupdf
from PIL import Image, ImageFilter
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor

BASE = Path(__file__).resolve().parents[1] / "datasets"
PDF_DIR = BASE / "synthetic"
JSON_DIR = BASE / "annotations" / "synthetic"


def money(value):
    return f"LKR {Decimal(value) / 100:,.2f}"


def make_data(n, category, index):
    qty = 50
    unit = (145000 + n * 500) * 100
    subtotal = qty * unit
    tax = subtotal * 18 // 100 if n % 3 == 0 else 0
    discount = 500000 if n % 2 == 0 else 0
    item = {
        "description": "Desktop computer", "quantity": qty,
        "unit_price_minor": unit, "line_total_minor": subtotal,
        "specifications": {"processor": "Intel Core i5-12400",
                           "ram_gb": 16 if n % 2 else 32,
                           "storage_gb": 512, "storage_type": "SSD"},
        "brand": ["Dell", "HP", "Lenovo"][n % 3],
        "model": f"Synthetic-{n:03d}", "warranty_months": 36,
    }
    data = {
        "schema_version": "1.0", "supplier_name": f"Demo Supplier {n:03d}",
        "quotation_reference": f"QT-{n:03d}", "quotation_date": "2026-12-01",
        "currency": "LKR", "items": [item], "subtotal_minor": subtotal,
        "tax_minor": tax, "discount_minor": discount,
        "total_price_minor": subtotal + tax - discount,
        "delivery_days": 7 + n % 15, "valid_until": "2026-12-31",
        "payment_terms": "Payment upon confirmed delivery",
    }
    issue = None
    if category == "incorrect_total":
        # Preserve the incorrect value printed in the PDF in its annotation.
        data["total_price_minor"] += (index + 1) * 100000
        issue = "total_price_minor"
    elif category == "missing_field":
        field = ["quotation_reference", "quotation_date", "quantity",
                 "unit_price_minor", "total_price_minor"][index]
        target = item if field in ("quantity", "unit_price_minor") else data
        target[field] = None
        issue = f"items.0.{field}" if target is item else field
    elif category == "ineligible":
        # A valid quotation, but a product that fails the demo tender rules.
        if index == 0:
            item["specifications"]["ram_gb"] = 8
        elif index == 1:
            item["specifications"]["storage_gb"] = 256
        elif index == 2:
            item["specifications"]["storage_type"] = "HDD"
        else:
            item["warranty_months"] = 12
    return data, issue


def render(data, layout):
    out = BytesIO()
    pdf = canvas.Canvas(out, pagesize=A4)
    w, h = A4
    item = data["items"][0]
    accent = ["#17365D", "#245C49", "#633B55"][layout]
    pdf.setFillColor(HexColor(accent))
    pdf.setFont("Helvetica-Bold", 19)
    if layout == 1:
        pdf.drawRightString(w - 42, h - 45, data["supplier_name"])
    else:
        pdf.drawString(42, h - 45, data["supplier_name"])
    pdf.setFont("Helvetica-Bold", 16)
    pdf.drawString(42, h - 80, ["QUOTATION", "Price Quotation", "Commercial Offer"][layout])
    pdf.setFillColor(HexColor("#000000"))
    pdf.setFont("Helvetica", 10)
    y = h - 110

    def row(label, value, monetary=False):
        nonlocal y
        if value is None:
            return
        value = money(value) if monetary else str(value)
        pdf.drawString(42, y, label + ":")
        pdf.drawString(245, y, value)
        y -= 19

    row("Quotation Reference", data["quotation_reference"])
    row("Quotation Date", data["quotation_date"])
    row("Valid Until", data["valid_until"])
    row("Currency", data["currency"])
    y -= 15
    pdf.setFillColor(HexColor(accent))
    pdf.setFont("Helvetica-Bold", 11)
    pdf.drawString(42, y, "Product Details")
    y -= 22
    pdf.setFillColor(HexColor("#000000"))
    pdf.setFont("Helvetica", 10)
    if layout == 0:
        row("Description", item["description"])
        row("Quantity", item["quantity"])
        row("Unit Price", item["unit_price_minor"], True)
        row("Line Total", item["line_total_minor"], True)
    else:
        # Table format, with a blank cell for missing fields.
        xs = [42, 230, 390, w - 42]
        pdf.setFont("Helvetica-Bold", 10)
        pdf.drawString(xs[0], y, "Description")
        pdf.drawString(xs[1], y, "Qty")
        pdf.drawRightString(xs[2], y, "Unit Price")
        pdf.drawRightString(xs[3], y, "Amount")
        y -= 20
        pdf.setFont("Helvetica", 10)
        pdf.drawString(xs[0], y, item["description"])
        if item["quantity"] is not None:
            pdf.drawString(xs[1], y, str(item["quantity"]))
        if item["unit_price_minor"] is not None:
            pdf.drawRightString(xs[2], y, money(item["unit_price_minor"]))
        pdf.drawRightString(xs[3], y, money(item["line_total_minor"]))
        y -= 24
    specs = item["specifications"]
    row("Brand", item["brand"])
    row("Model", item["model"])
    row("Processor", specs["processor"])
    row("RAM", f'{specs["ram_gb"]} GB')
    row("Storage", f'{specs["storage_gb"]} GB {specs["storage_type"]}')
    row("Warranty", f'{item["warranty_months"]} months')
    y -= 10
    pdf.line(42, y, w - 42, y)
    y -= 20
    row("Subtotal (before discount)", data["subtotal_minor"], True)
    row("Discount", data["discount_minor"], True)
    row("Tax", data["tax_minor"], True)
    row("Total Price", data["total_price_minor"], True)
    y -= 10
    row("Delivery", f'{data["delivery_days"]} days')
    row("Payment Terms", data["payment_terms"])
    pdf.drawString(42, y, "Delivery included. No additional charges.")
    pdf.setFont("Helvetica-Oblique", 9)
    pdf.drawCentredString(w / 2, 35, "SYNTHETIC DOCUMENT - FAIRTENDER AI TEST DATA")
    pdf.save()
    return out.getvalue()


def save_scan(pdf_bytes, path, index):
    # Render to an image, then embed only pixels: no hidden text layer.
    with pymupdf.open(stream=pdf_bytes, filetype="pdf") as doc:
        page = doc[0]
        pix = page.get_pixmap(dpi=180 if index % 2 else 150, alpha=False)
        image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        image = image.convert("L").filter(ImageFilter.GaussianBlur(0.4 + index * 0.15))
        buf = BytesIO()
        image.save(buf, format="JPEG", quality=75 + index * 3)
        with pymupdf.open() as scanned:
            p = scanned.new_page(width=page.rect.width, height=page.rect.height)
            p.insert_image(p.rect, stream=buf.getvalue())
            scanned.save(str(path))


def main():
    PDF_DIR.mkdir(parents=True, exist_ok=True)
    JSON_DIR.mkdir(parents=True, exist_ok=True)
    groups = [("valid", 8), ("scanned", 5), ("incorrect_total", 5),
              ("missing_field", 5), ("ineligible", 4)]
    manifest = []
    n = 4
    for category, count in groups:
        for index in range(count):
            data, issue = make_data(n, category, index)
            name = f"qt_{n:03d}_{category}"
            pdf_path = PDF_DIR / f"{name}.pdf"
            annotation_path = JSON_DIR / f"{name}.json"
            pdf_bytes = render(data, n % 3)
            if category == "scanned":
                # Close PDF viewers before regenerating on Windows.
                save_scan(pdf_bytes, pdf_path, index)
            else:
                pdf_path.write_bytes(pdf_bytes)
            annotation_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
            with pymupdf.open(pdf_path) as doc:
                has_text = bool(doc[0].get_text().strip())
                assert has_text == (category != "scanned"), name
            manifest.append({"id": name, "category": category,
                             "expected_issue_field": issue,
                             "expected_ocr": category == "scanned",
                             "expected_demo_eligibility": False if category == "ineligible" else (
                                 True if category in ("valid", "scanned") else None)})
            print(f"Generated {name}")
            n += 1
    (BASE / "synthetic_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"\nGenerated {len(manifest)} additional PDF/JSON pairs.")


if __name__ == "__main__":
    main()
