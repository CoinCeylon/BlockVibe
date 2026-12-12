# FairTender AI — Dataset Documentation

## 1. Overview

This directory contains datasets used for developing and evaluating the FairTender AI quotation extraction and validation pipeline.

The initial dataset collection consists of 230 documents.

| Dataset | Documents | Purpose |
|---|---:|---|
| Company Documents v2 | 100 | PDF and structured information extraction |
| High-Quality Invoice Images for OCR | 100 | Image-based text recognition |
| FairTender-Q30 | 30 | Project-specific extraction and validation |
| Total | 230 | |

## 2. Company Documents v2

- Provider: AyoubChLin
- Platform: Hugging Face
- Configuration: quote
- Source: https://huggingface.co/datasets/AyoubChLin/Company-document-dataset-v2
- License: Pending independent verification
- Language: English
- Collected currencies: USD and GBP

### Dataset split

| Split | Documents |
|---|---:|
| Train / Development | 60 |
| Validation | 20 |
| Test | 20 |

Each sample contains a PDF, a structured JSON annotation and reference text.

The original currency is preserved. Foreign currency values must not be incorrectly converted or relabeled as LKR.

The current validation and test subsets contain only GBP documents.

## 3. High-Quality Invoice Images for OCR

- Original creator: Osama Hosam Abdellatif
- Original platform: Kaggle
- Original source: https://www.kaggle.com/datasets/osamahosamabdellatif/high-quality-invoice-images-for-ocr
- Download source: https://huggingface.co/datasets/Voxel51/high-quality-invoice-images-for-ocr
- Hugging Face license label: ODbL
- Original license: Pending independent confirmation
- Collected samples: 100

Each collected sample contains a JPEG invoice image, JSON annotation and reference OCR text.

During collection, 8,106 metadata samples were observed, of which 1,414 satisfied the annotation and OCR text filtering criteria.

This dataset supports OCR development and evaluation. Invoices are not treated as supplier quotations.

Reference OCR text may contain recognition errors and should not automatically be considered perfect ground truth.

## 4. FairTender-Q30

FairTender-Q30 is a custom synthetic dataset generated for the project's procurement requirements.

All quotations use LKR and contain fictional supplier and commercial information.

| Category | Documents |
|---|---:|
| Valid eligible quotations | 10 |
| Image-only scanned quotations | 5 |
| Incorrect financial totals | 5 |
| Missing required fields | 5 |
| Ineligible technical specifications | 5 |
| Total | 30 |

### Demonstration scenario

The demonstration tender involves purchasing 50 desktop computers.

| Supplier | RAM | Total price (LKR) | Expected outcome |
|---|---:|---:|---|
| Supplier A | 16 GB | 7,500,000 | Eligible |
| Supplier B | 8 GB | 7,200,000 | Ineligible |
| Supplier C | 16 GB | 7,350,000 | Expected winner |

The AI extraction service extracts document information and identifies extraction or financial validation issues. Final eligibility and winner selection are handled by the appropriate procurement modules.

### Annotation conventions

- Monetary values use integer minor units.
- Dates use YYYY-MM-DD.
- Missing information is represented by null.
- Printed financial inconsistencies are preserved in annotations.
- Runtime identifiers and extraction confidence are not part of static ground truth.

## 5. Directory structure

    datasets/
    ├── demo/
    ├── synthetic/
    ├── annotations/
    │   ├── demo/
    │   └── synthetic/
    ├── external/
    │   ├── company_documents/
    │   └── invoice_ocr/
    ├── synthetic_manifest.json
    └── README.md

## 6. Reproduction

Execute the following commands from the ai directory:

    python scripts/download_datasets.py
    python scripts/download_invoice_dataset.py
    python scripts/generate_dataset.py
    python scripts/generate_extended_dataset.py
    python scripts/verify_datasets.py

External dataset revisions are not currently pinned. Future downloads may produce different samples if upstream repositories change.

## 7. Verification status

Dataset integrity verification completed on 1 December 2026.

- 30 custom PDF/JSON pairs verified.
- Five image-only PDFs verified.
- Five incorrect-total cases verified.
- Five missing-field cases verified.
- 100 external quotation document triples verified.
- 100 external invoice image triples verified.
- All automated dataset integrity checks passed.

## 8. Limitations

- The datasets are predominantly synthetic.
- External quotations do not adequately represent Sri Lankan procurement documents.
- The current samples have limited currency and layout diversity.
- The custom dataset contains single-item, single-page quotations.
- Structural integrity checks do not establish field-level extraction accuracy.
- Real-world OCR and extraction performance require further evaluation.
- Test samples must remain separate from development and parameter tuning.

## 9. Data management

External datasets must remain excluded from Git version control.

Only project-generated synthetic documents, annotations, manifests, source code and documentation should be committed.

Do not commit API keys, credentials, private supplier documents or real procurement information.

External data reuse and redistribution must comply with the respective upstream licenses.

## 10. Project information

Project: FairTender AI  
Repository: BlockVibe  
Module: AI and Data Engineering  
Schema version: 1.0  
Development branch: feature/ai