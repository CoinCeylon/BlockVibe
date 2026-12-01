import json
import shutil
from pathlib import Path

from huggingface_hub import hf_hub_download


REPO_ID = "Voxel51/high-quality-invoice-images-for-ocr"

BASE_DIR = Path(__file__).resolve().parents[1]
OUTPUT_DIR = BASE_DIR / "datasets" / "external" / "invoice_ocr"

# Start with five pilot samples
LIMIT = 100


def download_invoices():

    print("Downloading dataset metadata...")

    metadata_path = hf_hub_download(
        repo_id=REPO_ID,
        filename="samples.json",
        repo_type="dataset"
    )

    with open(metadata_path, encoding="utf-8") as file:
        metadata = json.load(file)

    samples = metadata["samples"]

    annotated_samples = [
        sample for sample in samples
        if sample.get("json_annotation")
        and sample.get("ocr_text")
    ]

    print("Total samples:", len(samples))
    print("Annotated samples:", len(annotated_samples))

    image_dir = OUTPUT_DIR / "images"
    annotation_dir = OUTPUT_DIR / "annotations"
    text_dir = OUTPUT_DIR / "text"

    for directory in [image_dir, annotation_dir, text_dir]:
        directory.mkdir(parents=True, exist_ok=True)

    count = 0

    for sample in annotated_samples:

        if count >= LIMIT:
            break

        filename = Path(
            sample["filepath"].replace("\\", "/")
        ).name

        sample_id = Path(filename).stem

        image_path = image_dir / filename
        annotation_path = annotation_dir / f"{sample_id}.json"
        text_path = text_dir / f"{sample_id}.txt"

        if all(path.exists() for path in [
            image_path, annotation_path, text_path
        ]):
            count += 1
            print(f"[{count}/{LIMIT}] {filename} | Already exists")
            continue

        annotation = sample["json_annotation"]

        if isinstance(annotation, str):
            annotation = json.loads(annotation)

        downloaded_image = hf_hub_download(
            repo_id=REPO_ID,
            filename=f"data/{filename}",
            repo_type="dataset"
        )

        shutil.copyfile(downloaded_image, image_path)

        annotation_path.write_text(
            json.dumps(annotation, indent=2, ensure_ascii=False),
            encoding="utf-8"
        )

        text_path.write_text(
            sample["ocr_text"],
            encoding="utf-8"
        )

        count += 1
        print(f"[{count}/{LIMIT}] {filename}")

    print(f"\nSaved {count} invoice samples")
    print("Location:", OUTPUT_DIR)


if __name__ == "__main__":
    download_invoices()