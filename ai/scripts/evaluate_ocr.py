"""Evaluate invoice OCR against upstream reference text (not verified truth).
Run as python -m scripts.evaluate_ocr from ai/. Keep test split held out.
"""
from __future__ import annotations

import argparse
import json
import random
import time
from pathlib import Path

import pytesseract

from src.ocr_engine import OCRConfig, OCRError, ocr_image

ROOT = Path(__file__).resolve().parents[1]


def normalize(text: str) -> str:
    # Case and punctuation matter; collapse only whitespace.
    return " ".join(text.split())


def edit_distance(a, b):
    """Levenshtein distance using two rows of dynamic programming."""
    if len(a) < len(b):
        a, b = b, a
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        nxt = [i]
        for j, y in enumerate(b, 1):
            nxt.append(min(row[j] + 1, nxt[j - 1] + 1, row[j - 1] + (x != y)))
        row = nxt
    return row[-1]


def error_counts(reference, hypothesis):
    ref, hyp = normalize(reference), normalize(hypothesis)
    if not ref:
        raise ValueError("Empty OCR reference")
    return {"char_errors": edit_distance(ref, hyp), "ref_chars": len(ref),
            "word_errors": edit_distance(ref.split(), hyp.split()), "ref_words": len(ref.split())}


def select_split(paths, split):
    paths = sorted(paths, key=lambda p: p.name)
    random.Random(42).shuffle(paths)
    a, b = int(len(paths) * 0.6), int(len(paths) * 0.8)
    return {"dev": paths[:a], "validation": paths[a:b], "test": paths[b:]}[split]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=ROOT / "datasets/external/invoice_ocr")
    parser.add_argument("--split", choices=("dev", "validation", "test"), default="dev")
    parser.add_argument("--limit", type=int, help="Optional pilot limit within the selected split")
    parser.add_argument("--psm", type=int, default=OCRConfig().psm)
    parser.add_argument("--preprocessing", choices=("gray", "otsu", "none"), default="gray")
    parser.add_argument("--output", type=Path, help="Optional JSON report (no raw document text)")
    args = parser.parse_args()
    if args.limit is not None and args.limit < 1:
        parser.error("limit must be positive")
    config = OCRConfig(psm=args.psm, preprocessing=args.preprocessing)
    paths = [p for p in (args.dataset / "images").glob("*")
             if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg", ".png", ".tif", ".tiff")]
    if len({p.stem for p in paths}) != len(paths):
        parser.error("Duplicate image IDs")
    selected = select_split(paths, args.split)
    if args.limit is not None:
        selected = selected[:args.limit]
    if not selected:
        parser.error("No images in selected split; check dataset path")
    totals = dict(char_errors=0, ref_chars=0, word_errors=0, ref_words=0)
    rows, failures = [], []
    start = time.perf_counter()
    for i, path in enumerate(selected, 1):
        t = time.perf_counter()
        try:
            reference = (args.dataset / "text" / f"{path.stem}.txt").read_text(encoding="utf-8-sig")
            result = ocr_image(path, config)
            counts = error_counts(reference, result.text)
            for key in totals:
                totals[key] += counts[key]
            row = {"id": path.stem, **counts, "cer": counts["char_errors"] / counts["ref_chars"],
                   "wer": counts["word_errors"] / counts["ref_words"],
                   "mean_confidence": result.mean_confidence, "seconds": time.perf_counter() - t}
            rows.append(row)
            print(f"[{i}/{len(selected)}] {path.name} CER={row['cer']:.2%} WER={row['wer']:.2%}", flush=True)
        except (OCRError, OSError, ValueError) as exc:
            failures.append({"id": path.stem, "error": str(exc)})
            print(f"[{i}/{len(selected)}] ERROR {path.name}: {exc}", flush=True)
    elapsed = time.perf_counter() - start
    cer = totals["char_errors"] / totals["ref_chars"] if totals["ref_chars"] else None
    wer = totals["word_errors"] / totals["ref_words"] if totals["ref_words"] else None
    report = {"split": args.split, "split_seed": 42, "dataset_count": len(paths),
              "selected_ids": [p.stem for p in selected], "config": {"psm": config.psm, "preprocessing": config.preprocessing, "language": config.language},
              "tesseract_version": str(pytesseract.get_tesseract_version()) if rows else None,
              "attempted": len(selected), "succeeded": len(rows), "failed": len(failures),
              "micro_cer": cer, "micro_wer": wer, **totals,
              "total_seconds": elapsed, "samples": rows, "failures": failures,
              "reference_note": "Upstream OCR reference text, not manually verified ground truth"}
    print(f"\nSplit: {args.split} | successful: {len(rows)}/{len(selected)} | failures: {len(failures)}")
    print(f"Micro CER: {cer:.2%} | Micro WER: {wer:.2%}" if cer is not None else "No valid metrics")
    print(f"Total time: {elapsed:.2f}s")
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"Report: {args.output}")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
