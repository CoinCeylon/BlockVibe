# FairTender AI — Financial and Field Validation Benchmark

## 1. Objective

Implement and evaluate a deterministic financial and field validation engine for structured supplier quotation data.

The validator identifies missing information, invalid numerical values, financial inconsistencies, date inconsistencies and unsupported accounting structures while preserving the original extracted values.

## 2. Implementation Architecture

The integrated quotation-processing pipeline consists of:

1. Native PDF text extraction.
2. OCR processing for scanned documents.
3. Layout-aware structured information extraction.
4. Financial and field validation.
5. Schema-compatible response generation.

The approved Pydantic schema version 1.0 remains unchanged.

## 3. Implementation Components

- `src/validator.py`: Financial and field validation rules.
- `src/pipeline.py`: Integrated extraction and validation pipeline.
- `tests/test_validator.py`: Validation unit tests.
- `tests/test_pipeline.py`: End-to-end integration tests.
- `scripts/evaluate_validation.py`: Quantitative validation evaluation.

## 4. Supported Validation Rules

The validator performs:

- Required-field completeness checks.
- Numerical range checks.
- Line-item arithmetic verification.
- Subtotal consistency verification.
- Discount and tax amount checks.
- Grand-total verification.
- Internal date consistency checks.
- Expiry and future-date checks when a reference date is provided.
- Technical specification range and type checks.
- Preservation of existing extraction warnings.
- Structured validation error generation.

All monetary calculations use integer minor units.

The supported financial model assumes that line totals equal quantity multiplied by unit price, subtotal equals the sum of line totals, and grand total equals subtotal minus document-level discount plus tax.

Additional accounting conventions are outside the supported MVP arithmetic model.

## 5. Experimental Environment

- Operating system: Windows
- Python: 3.12.2
- Pytest: 9.2.0
- OCR engine: Tesseract 5.5.3.20260724
- OCR language: English
- OCR preprocessing: Grayscale
- OCR page segmentation mode: 6
- PDF rasterization: 300 DPI
- Validation reference date: 2026-12-02

## 6. Evaluation Dataset

The FairTender-Q30 dataset contains 30 custom quotation documents.

| Category | Documents |
|---|---:|
| Valid quotations | 10 |
| Scanned quotations | 5 |
| Incorrect financial totals | 5 |
| Missing required fields | 5 |
| Tender-ineligible quotations | 5 |
| Total | 30 |

Twenty documents are expected to pass internal document validation.

Ten documents contain intentionally introduced defects and are expected to require review.

Tender-ineligible documents remain internally valid and are not treated as validation failures.

## 7. Evaluation Methodology

A positive classification represents a quotation requiring review due to an intentional defect.

The evaluator compares predicted extraction status, validation error codes and affected field names against expected outcomes.

A true positive is an intentionally defective document correctly flagged for review.

A true negative is an internally valid document correctly accepted.

A false positive is an internally valid document incorrectly flagged.

A false negative is an intentionally defective document incorrectly accepted.

Processing failures are reported separately.

## 8. Final Benchmark Results

| Metric | Reconstructed development environment | Windows verification |
|---|---:|---:|
| Documents evaluated | 30 | 30 |
| Exact validation cases | 30 | 30 |
| Processing failures | 0 | 0 |
| True positives | 10 | 10 |
| True negatives | 20 | 20 |
| False positives | 0 | 0 |
| False negatives | 0 | 0 |
| Accuracy | 100% | 100% |
| Precision | 100% | 100% |
| Recall | 100% | 100% |
| F1-score | 1.00 | 1.00 |
| Benchmark execution time | 4.89 s | 7.58 s |

No unexpected validation outcomes were reported in the Windows Q30 evaluation.

## 9. Category-Level Results

| Category | Documents | Correct outcomes |
|---|---:|---:|
| Valid | 10 | 10 |
| Scanned | 5 | 5 |
| Incorrect total | 5 | 5 |
| Missing field | 5 | 5 |
| Ineligible | 5 | 5 |
| Total | 30 | 30 |

## 10. Financial Inconsistency Detection

| Quotation | Detected discrepancy (LKR) | Error code |
|---|---:|---|
| QT-017 | 1000 | TOTAL_MISMATCH |
| QT-018 | 2000 | TOTAL_MISMATCH |
| QT-019 | 3000 | TOTAL_MISMATCH |
| QT-020 | 4000 | TOTAL_MISMATCH |
| QT-021 | 5000 | TOTAL_MISMATCH |

All five documents returned `needs_review`.

The original printed financial amounts were preserved.

## 11. Missing-Field Detection

| Quotation | Missing field |
|---|---|
| QT-022 | quotation_reference |
| QT-023 | quotation_date |
| QT-024 | items.0.quantity |
| QT-025 | items.0.unit_price_minor |
| QT-026 | total_price_minor |

All five documents generated REQUIRED_FIELD errors and returned `needs_review`.

No missing values were automatically inferred.

## 12. Automated Regression Tests

| Test category | Passed |
|---|---:|
| Phase 3 — PDF extraction | 16 |
| Phase 4 — OCR engine | 12 |
| Phase 5 — Structured extraction and optimization | 30 |
| Phase 6 — Validator | 37 |
| Phase 6 — Integrated pipeline | 7 |
| Total | 102 |

Windows execution times:

- Validator tests: 0.70 seconds.
- Integrated pipeline tests: 8.43 seconds.
- Complete regression suite: 22.27 seconds.
- Q30 validation evaluation: 7.58 seconds.

All 102 automated tests passed.

Execution times are local experimental measurements and do not establish production latency guarantees.

## 13. Response Status Semantics

`extracted`: Supported document completeness and internal consistency checks passed.

`needs_review`: Missing fields, validation issues or extraction warnings require further review.

`failed`: Document extraction failed or no usable core quotation information was recognized.

An extracted status does not establish supplier authenticity, tender eligibility, authorization or winner selection.

## 14. Financial and Data Integrity

The validator preserves original extracted financial values.

Missing tax and discount values are not automatically replaced with zero.

Unsupported currencies are not silently converted to LKR.

Known unsupported freight charges retain explicit warnings.

The validator avoids arithmetic checks when necessary operands are missing or when a known unsupported accounting convention prevents reliable evaluation.

Extraction confidence remains null because no calibrated field-level confidence estimator has been established.

## 15. Limitations

The 100% validation results apply to the known FairTender-Q30 development fixtures.

The benchmark does not establish perfect real-world defect detection.

Schema version 1.0 does not represent every possible freight charge, line-level discount or subtotal convention.

Mathematical consistency does not guarantee OCR correctness or document authenticity.

The proposed required-field policy and reference-date behavior require coordination with the backend engineer before production use.

Tax-rate legality, supplier authentication, tender eligibility, winner selection and payment authorization remain outside the scope of the AI validation engine.

The final held-out quotation and OCR datasets remain reserved for Phase 8.

## 16. Conclusion

Phase 6 satisfies the proposed MVP functional and quantitative acceptance targets.

The integrated extraction and validation pipeline is ready for FastAPI service integration.

Final Windows verification achieved 30/30 exact validation cases and 102/102 passing automated tests.