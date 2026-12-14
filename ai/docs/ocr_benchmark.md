# FairTender AI — OCR Benchmark Report

## 1. Objective

Evaluate and select a suitable OCR configuration for scanned procurement documents.

## 2. Environment

- Operating system: Windows
- Python: 3.12.2
- OCR engine: Tesseract 5.5.3.20260724
- Language: English
- Image processing: OpenCV
- PDF rasterization: PyMuPDF

## 3. Dataset

High Quality Invoice Images for OCR:

- Development: 60 images
- Validation: 20 images
- Reserved final test: 20 images
- Random split seed: 42

FairTender-Q30:

- Digital quotations: 25
- Image-only quotations: 5

## 4. Pilot experiment

| Configuration | CER | WER | Time |
|---|---:|---:|---:|
| Grayscale + PSM 3 | 48.54% | 54.66% | 5.02 s |
| Otsu + PSM 3 | 54.74% | 61.50% | 5.72 s |
| Grayscale + PSM 6 | 2.03% | 5.52% | 5.82 s |

Five identical development samples were used for configuration comparison.

## 5. Full development evaluation

| Metric | PSM 3 | PSM 6 |
|---|---:|---:|
| Documents | 60 | 60 |
| Micro CER | 53.28% | 2.07% |
| Micro WER | 60.91% | 5.93% |
| Processing time | 51.66 s | 46.46 s |
| Failures | 0 | 0 |

Relative CER reduction: 96.11%.

Relative WER reduction: 90.26%.

## 6. Validation evaluation

Selected configuration: Grayscale + PSM 6.

- Documents processed: 20/20
- Micro CER: 2.02%
- Micro WER: 5.93%
- Processing time: 18.03 seconds
- Processing failures: 0

## 7. Configuration decision

PSM 6 was selected as the default because it demonstrated substantially lower sequence-based error rates and improved reading order on the available development documents.

The selected configuration uses English recognition, grayscale preprocessing and 300 DPI PDF rasterization.

Other page segmentation modes remain configurable.

## 8. Integration testing

- Custom quotation documents processed: 30/30
- Native PDF pages: 25
- OCR pages: 5
- Automated tests before final configuration update: 28/28 passed
- Unit test execution time: 6.26 seconds

## 9. Limitations

CER and WER measure agreement against the supplied reference text, which may itself contain OCR errors.

The error metrics are sensitive to text reading order.

Recognition confidence is not equivalent to recognition accuracy or financial field extraction accuracy.

The invoice dataset contains relatively similar synthetic document layouts. Results cannot establish generalization to arbitrary real-world procurement documents.

The final 20-image test subset remains reserved for Phase 8 evaluation.