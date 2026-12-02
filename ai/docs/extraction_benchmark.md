# FairTender AI — Structured Quotation Extraction Benchmark

## 1. Objective

Develop and evaluate an explainable, layout-aware quotation information extraction engine supporting digital and scanned procurement documents.

The implementation converts recognized document information into structured JSON compatible with the approved FairTender schema version 1.0.

## 2. Implementation Architecture

The extraction pipeline combines:

- PyMuPDF native PDF extraction.
- Tesseract OCR with grayscale preprocessing and PSM 6.
- Spatial bounding-box analysis.
- Regular-expression-based entity recognition.
- Layout-aware product table reconstruction.
- Exact decimal-to-integer monetary normalization.
- Technical specification recognition.
- Pydantic schema enforcement.

The implementation is a deterministic, hybrid rule-based information extraction system. No trained neural extraction model or external LLM service is used.

## 3. Experimental Environment

- Operating system: Windows
- Python: 3.12.2
- OCR engine: Tesseract 5.5.3.20260724
- OCR language: English
- PDF rasterization: 300 DPI
- Page segmentation mode: 6
- Preprocessing: Grayscale

## 4. Datasets

| Dataset | Documents | Purpose |
|---|---:|---|
| FairTender-Q30 | 30 | Custom functional testing |
| External training | 60 | Extraction rule development |
| External validation | 20 | Iterative validation |
| External held-out test | 20 | Reserved for Phase 8 |

The external quotation dataset is Company-document-dataset-v2, quotation subset.

FairTender-Q30 includes digital quotations, simulated scanned quotations, deliberately incorrect financial totals, missing fields and quotations that do not meet proposed tender requirements.

## 5. Evaluation Methodology

Field-level exact match is calculated as the number of exactly matched evaluated fields divided by the total number of evaluated fields.

Document-level exact match requires every evaluated field in a document to match its reference.

The evaluator distinguishes correct, missing, incorrect and spurious values. Processing failures are reported separately.

The custom evaluation includes annotated null values. External evaluation primarily uses non-null reference values.

External item fields are aligned in their printed order.

## 6. Implementation Versions

### V1 — Initial implementation

Implemented text normalization, entity recognition, table reconstruction, monetary conversion and backend schema mapping.

Identified supplier-name recognition failures and SKU contamination in product descriptions.

### V2 — Layout optimization

Added PLC company suffix recognition.

Improved issuer-versus-customer separation.

Corrected SKU column identification when adjacent sidebar text appeared in the reconstructed header.

Reduced SKU contamination near description column boundaries.

Added four regression test cases.

### V3 — Multiline supplier reconstruction

Introduced coordinate-based reconstruction of wrapped legal company suffixes.

Used horizontal alignment, vertical proximity, token height and metadata separation to associate adjacent company-name fragments.

Added six regression test cases.

## 7. Optimization Results

| Metric | V1 | V2 | V3 |
|---|---:|---:|---:|
| Custom field exact match | 100.00% | 100.00% | 100.00% |
| Training field exact match | 92.68% | 94.93% | 94.93% |
| Validation field exact match | 86.79% | 91.98% | 94.81% |
| Training supplier identification | 73.33% | 100.00% | 100.00% |
| Validation supplier identification | 0.00% | 40.00% | 100.00% |
| Training item description | 92.31% | 100.00% | 100.00% |
| Validation item description | 75.00% | 100.00% | 100.00% |
| Combined automated tests | 48 | 52 | 58 |

The validation field exact match improved by 8.02 percentage points.

Validation mismatches decreased from 56 to 22, representing a relative error reduction of 60.71%.

## 8. Final V3 Benchmark

| Metric | Custom | Training | Validation |
|---|---:|---:|---:|
| Documents | 30 | 60 | 20 |
| Processing failures | 0 | 0 | 0 |
| Correct fields | 690 | 1310 | 402 |
| Evaluated fields | 690 | 1380 | 424 |
| Field exact match | 100.00% | 94.93% | 94.81% |
| Exact document matches | 30 | 1 | 1 |
| Missing fields relative to annotations | 0 | 70 | 22 |
| Incorrect fields | 0 | 0 | 0 |
| Evaluation time | 5.25 s | 1.96 s | 0.68 s |

Processing times are measurements from the local development computer and are not production latency guarantees.

## 9. Final External Field-Level Results

| Field | Training | Validation |
|---|---:|---:|
| Supplier name | 60/60 | 20/20 |
| Quotation reference | 60/60 | 20/20 |
| Currency | 60/60 | 20/20 |
| Item count | 60/60 | 20/20 |
| Item description | 195/195 | 56/56 |
| Quantity | 195/195 | 56/56 |
| Unit price | 195/195 | 56/56 |
| Line total | 195/195 | 56/56 |
| Subtotal | 60/60 | 20/20 |
| Tax | 60/60 | 20/20 |
| Grand total | 60/60 | 20/20 |
| Quotation date | 54/60 | 18/20 |
| Valid until | 55/60 | 19/20 |
| Discount | 1/60 | 1/20 |

## 10. Automated Testing

| Test category | Passed |
|---|---:|
| PDF extraction | 16 |
| OCR engine | 12 |
| Structured information extraction | 20 |
| Layout regression | 4 |
| Multiline supplier regression | 6 |
| Total | 58 |

Final regression execution time: 11.83 seconds.

All 58 automated tests passed.

## 11. Financial Integrity

The extractor preserves printed monetary amounts and deliberately incorrect totals rather than silently correcting them.

Missing values remain null.

Monetary values use integer minor units.

Foreign currencies are retained in the internal extraction draft but unsupported monetary values are withheld from the LKR-only backend response.

Documents containing unsupported freight charges generate an explicit warning.

Extraction confidence remains null because a calibrated field-level confidence estimator has not been established.

## 12. Limitations

The custom Q30 dataset contains known synthetic layouts used during implementation. Its 100% exact match does not establish generalization to arbitrary procurement documents.

The external validation dataset was examined during successive optimization stages. Consequently, its final accuracy represents iterative validation performance rather than independent held-out test performance.

Some external discount annotations represent implicit or calculated amounts that are not explicitly printed. This was confirmed for one inspected nonzero discount example. Other discount mismatches have not been exhaustively audited.

Missing discounts are not automatically inferred.

Ambiguous dates remain unresolved rather than being guessed.

The supplier-name heuristic supports certain multiline legal suffix patterns but does not guarantee reconstruction of every arbitrary company-name layout.

Schema version 1.0 does not explicitly represent freight charges or distinguish every possible subtotal convention.

Extracted supplier names are document claims and do not establish authenticated supplier identity.

Document-level exact match remains substantially lower than field-level exact match on the external dataset.

## 13. Conclusion

Phase 5 satisfies the proposed functional and quantitative MVP acceptance targets.

The V3 extraction implementation is selected as the frozen baseline for subsequent financial validation and backend integration.

The final 20 external quotation test documents remain reserved for Phase 8.

Financial consistency checks, required-field validation and structured validation errors will be implemented during Phase 6.