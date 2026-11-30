"""Download the OULAD tables (.RData mirror) into data/raw/oulad and convert them to parquet.

OULAD: Kuzilek J., Hlosta M., Zdrahal Z. (2017) Open University Learning Analytics dataset.
Scientific Data 4:170171. Licence CC BY 4.0.
Mirror: https://github.com/ehoward1/oulad_data

data/raw/ is gitignored, so none of this is committed.
"""
from __future__ import annotations

import sys
import urllib.request
from pathlib import Path

import pyreadr

MIRROR = "https://raw.githubusercontent.com/ehoward1/oulad_data/main/{table}.RData"
TABLES = ["studentInfo", "assessments", "studentAssessment", "courses",
          "studentRegistration", "vle", "studentVle"]

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "oulad"


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    for table in TABLES:
        parquet = RAW / f"{table}.parquet"
        if parquet.exists():
            print(f"[skip] {table} already converted")
            continue
        rdata = RAW / f"{table}.RData"
        if not rdata.exists():
            url = MIRROR.format(table=table)
            print(f"[get ] {url}")
            urllib.request.urlretrieve(url, rdata)
        frames = pyreadr.read_r(str(rdata))
        df = next(iter(frames.values()))
        df.to_parquet(parquet, index=False)
        print(f"[ok  ] {table}: {len(df):,} rows")
    print("done ->", RAW)


if __name__ == "__main__":
    sys.exit(main())
