import json
from pathlib import Path
from decimal import Decimal

from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor


BASE_DIR = Path(__file__).resolve().parents[1]

PDF_DIR = BASE_DIR / "datasets" / "demo"
JSON_DIR = BASE_DIR / "datasets" / "annotations" / "demo"

PDF_DIR.mkdir(parents=True, exist_ok=True)
JSON_DIR.mkdir(parents=True, exist_ok=True)


SUPPLIERS = [
    {
        "id": "supplier_a",
        "name": "Lanka Computing Solutions",
        "reference": "QT-001",
        "brand": "Dell",
        "model": "Demo-A",
        "ram_gb": 16,
        "unit_price_minor": 15000000
    },
    {
        "id": "supplier_b",
        "name": "Ceylon Digital Systems",
        "reference": "QT-002",
        "brand": "HP",
        "model": "Demo-B",
        "ram_gb": 8,
        "unit_price_minor": 14400000
    },
    {
        "id": "supplier_c",
        "name": "Central Tech Solutions",
        "reference": "QT-003",
        "brand": "Lenovo",
        "model": "Demo-C",
        "ram_gb": 16,
        "unit_price_minor": 14700000
    }
]


def format_money(amount_minor):
    amount = Decimal(amount_minor) / Decimal(100)
    return f"LKR {amount:,.2f}"


def build_ground_truth(supplier):

    quantity = 50
    unit_price = supplier["unit_price_minor"]
    total = quantity * unit_price

    return {
        "schema_version": "1.0",
        "supplier_name": supplier["name"],
        "quotation_reference": supplier["reference"],
        "quotation_date": "2026-12-01",
        "currency": "LKR",
        "items": [
            {
                "description": "Desktop computer",
                "quantity": quantity,
                "unit_price_minor": unit_price,
                "line_total_minor": total,
                "specifications": {
                    "processor": "Intel Core i5-12400",
                    "ram_gb": supplier["ram_gb"],
                    "storage_gb": 512,
                    "storage_type": "SSD"
                },
                "brand": supplier["brand"],
                "model": supplier["model"],
                "warranty_months": 36
            }
        ],
        "subtotal_minor": total,
        "tax_minor": 0,
        "discount_minor": 0,
        "total_price_minor": total,
        "delivery_days": 14,
        "valid_until": "2026-12-31",
        "payment_terms": "Payment upon confirmed delivery"
    }


def generate_pdf(supplier, data):

    pdf_path = PDF_DIR / f"{supplier['id']}.pdf"

    pdf = canvas.Canvas(str(pdf_path), pagesize=A4)

    width, height = A4
    item = data["items"][0]
    specs = item["specifications"]

    # Supplier header
    pdf.setFillColor(HexColor("#17365D"))
    pdf.setFont("Helvetica-Bold", 20)
    pdf.drawString(40, 795, data["supplier_name"])

    pdf.setFillColor(HexColor("#000000"))
    pdf.setFont("Helvetica", 10)
    pdf.drawString(40, 775, "Computer Equipment Supplier")
    pdf.line(40, 760, width - 40, 760)

    # Quotation information
    pdf.setFont("Helvetica-Bold", 18)
    pdf.drawString(40, 730, "QUOTATION")

    pdf.setFont("Helvetica", 11)

    header_fields = [
        f"Quotation Reference: {data['quotation_reference']}",
        f"Quotation Date: {data['quotation_date']}",
        f"Valid Until: {data['valid_until']}",
        "Customer: University Purchasing Department",
        f"Currency: {data['currency']}"
    ]

    y = 700

    for field in header_fields:
        pdf.drawString(40, y, field)
        y -= 20

    # Product table header
    pdf.setFillColor(HexColor("#17365D"))
    pdf.rect(40, 565, width - 80, 26, fill=1, stroke=0)

    pdf.setFillColor(HexColor("#FFFFFF"))
    pdf.setFont("Helvetica-Bold", 10)

    pdf.drawString(48, 574, "Description")
    pdf.drawString(235, 574, "Qty")
    pdf.drawRightString(400, 574, "Unit Price")
    pdf.drawRightString(width - 48, 574, "Amount")

    # Product values
    pdf.setFillColor(HexColor("#000000"))
    pdf.setFont("Helvetica", 10)

    pdf.drawString(48, 545, item["description"])
    pdf.drawString(235, 545, str(item["quantity"]))

    pdf.drawRightString(
        400, 545,
        format_money(item["unit_price_minor"])
    )

    pdf.drawRightString(
        width - 48, 545,
        format_money(item["line_total_minor"])
    )

    # Technical specifications
    pdf.setFont("Helvetica-Bold", 12)
    pdf.drawString(40, 510, "Technical Specifications")

    pdf.setFont("Helvetica", 11)

    specification_fields = [
        f"Brand: {item['brand']}",
        f"Model: {item['model']}",
        f"Processor: {specs['processor']}",
        f"RAM: {specs['ram_gb']} GB",
        f"Storage: {specs['storage_gb']} GB {specs['storage_type']}",
        f"Warranty: {item['warranty_months']} months"
    ]

    y = 485

    for field in specification_fields:
        pdf.drawString(48, y, field)
        y -= 20

    # Financial totals
    pdf.line(40, 355, width - 40, 355)

    financial_fields = [
        ("Subtotal", data["subtotal_minor"]),
        ("Tax", data["tax_minor"]),
        ("Discount", data["discount_minor"]),
        ("Total Price", data["total_price_minor"])
    ]

    y = 330

    for label, amount in financial_fields:

        if label == "Total Price":
            pdf.setFont("Helvetica-Bold", 12)
        else:
            pdf.setFont("Helvetica", 11)

        pdf.drawString(300, y, label)

        pdf.drawRightString(
            width - 48, y,
            format_money(amount)
        )

        y -= 24

    # Commercial terms
    pdf.setFont("Helvetica-Bold", 12)
    pdf.drawString(40, 215, "Terms and Conditions")

    pdf.setFont("Helvetica", 11)

    pdf.drawString(
        40, 190,
        f"Delivery: {data['delivery_days']} days"
    )

    pdf.drawString(
        40, 170,
        f"Payment: {data['payment_terms']}"
    )

    pdf.drawString(
        40, 150,
        "Delivery included. No additional charges."
    )

    # Synthetic document notice
    pdf.setFont("Helvetica-Oblique", 9)
    pdf.setFillColor(HexColor("#777777"))

    pdf.drawCentredString(
        width / 2, 40,
        "SYNTHETIC DOCUMENT - FAIRTENDER AI TEST DATA"
    )

    pdf.save()

    print(f"Generated PDF: {pdf_path.name}")


def save_annotation(supplier, data):

    json_path = JSON_DIR / f"{supplier['id']}.json"

    json_path.write_text(
        json.dumps(data, indent=2, ensure_ascii=False),
        encoding="utf-8"
    )

    print(f"Generated annotation: {json_path.name}")


def main():

    for supplier in SUPPLIERS:

        ground_truth = build_ground_truth(supplier)

        generate_pdf(supplier, ground_truth)
        save_annotation(supplier, ground_truth)

    print("\nSuccessfully generated 3 demo quotations.")


if __name__ == "__main__":
    main()