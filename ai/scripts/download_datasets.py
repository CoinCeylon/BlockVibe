import json
from pathlib import Path

from datasets import load_dataset, Pdf


DATASET_NAME = "AyoubChLin/Company-document-dataset-v2"

BASE_DIR = Path(__file__).resolve().parents[1]

OUTPUT_DIR = (
    BASE_DIR / "datasets" / "external" / "company_documents"
)

# Download a small pilot dataset first
SPLIT_LIMITS = {
    "train": 60,
    "validation": 20,
    "test": 20
}


def download_split(split, limit):

    dataset = load_dataset(
        DATASET_NAME,
        "quote",
        split=split,
        streaming=True
    )

    # Access original PDF bytes
    dataset = dataset.cast_column(
        "pdf", Pdf(decode=False)
    )

    dataset = dataset.select_columns([
        "pdf",
        "doc_id",
        "locale",
        "currency",
        "extracted_data",
        "file_content"
    ])

    # Select English quotations
    dataset = dataset.filter(
        lambda row: row["locale"] == "en"
    )

    pdf_dir = OUTPUT_DIR / split / "pdfs"
    json_dir = OUTPUT_DIR / split / "annotations"
    text_dir = OUTPUT_DIR / split / "text"

    for directory in [pdf_dir, json_dir, text_dir]:
        directory.mkdir(parents=True, exist_ok=True)

    count = 0

    for sample in dataset.take(limit):

        doc_id = sample["doc_id"]

        pdf_bytes = sample["pdf"]["bytes"]

        if not pdf_bytes:
            print(f"Skipping {doc_id}: missing PDF")
            continue

        ground_truth = json.loads(
            sample["extracted_data"]
        )

        # Save original PDF
        (pdf_dir / f"{doc_id}.pdf").write_bytes(
            pdf_bytes
        )

        # Save ground-truth annotation
        (json_dir / f"{doc_id}.json").write_text(
            json.dumps(
                ground_truth,
                indent=2,
                ensure_ascii=False
            ),
            encoding="utf-8"
        )

        # Save reference document text
        (text_dir / f"{doc_id}.txt").write_text(
            sample["file_content"] or "",
            encoding="utf-8"
        )

        count += 1

        print(
            f"[{count}/{limit}] "
            f"{doc_id} | {sample['currency']}"
        )

    print(f"\nSaved {count} documents from {split}")


if __name__ == "__main__":

    for split, limit in SPLIT_LIMITS.items():
        download_split(split, limit)

    print("\nDataset download completed.")
    print("Location:", OUTPUT_DIR)