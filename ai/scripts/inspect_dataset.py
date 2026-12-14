import json
from datasets import load_dataset

DATASET_NAME = "AyoubChLin/Company-document-dataset-v2"

dataset = load_dataset(
    DATASET_NAME,
    "quote",
    split="train",
    streaming=True
)

print("Dataset loaded successfully")
print("\nDataset features:")
print(dataset.features)

columns = [
    "doc_id",
    "company_name",
    "number",
    "issue_date",
    "currency",
    "total",
    "locale",
    "extracted_data",
    "file_content"
]

dataset = dataset.select_columns(columns)

for sample in dataset.take(1):

    print("\n--- DOCUMENT INFORMATION ---")
    print("Document ID:", sample["doc_id"])
    print("Company:", sample["company_name"])
    print("Currency:", sample["currency"])
    print("Locale:", sample["locale"])

    print("\n--- DOCUMENT TEXT ---")
    print(sample["file_content"])

    print("\n--- GROUND TRUTH JSON ---")

    ground_truth = json.loads(sample["extracted_data"])

    print(
        json.dumps(
            ground_truth,
            indent=2,
            ensure_ascii=False
        )
    )