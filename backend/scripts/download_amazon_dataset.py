from __future__ import annotations

import argparse
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import quote

import httpx


BUCKET_URL = "https://amazon-last-mile-challenges.s3.us-west-2.amazonaws.com"
TARGET_FILES = ("route_data.json", "package_data.json", "travel_times.json")


def list_objects(prefix: str) -> list[str]:
    keys: list[str] = []
    continuation: str | None = None
    while True:
        params = {"list-type": "2", "prefix": prefix}
        if continuation:
            params["continuation-token"] = continuation
        response = httpx.get(BUCKET_URL, params=params, timeout=30)
        response.raise_for_status()
        root = ET.fromstring(response.text)
        namespace = {"s3": "http://s3.amazonaws.com/doc/2006-03-01/"}
        keys.extend(item.text for item in root.findall("s3:Contents/s3:Key", namespace) if item.text)
        truncated = root.findtext("s3:IsTruncated", default="false", namespaces=namespace) == "true"
        continuation = root.findtext("s3:NextContinuationToken", namespaces=namespace)
        if not truncated or not continuation:
            break
    return keys


def download(key: str, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    with httpx.stream("GET", f"{BUCKET_URL}/{quote(key)}", timeout=120) as response:
        response.raise_for_status()
        with destination.open("wb") as output:
            for chunk in response.iter_bytes():
                output.write(chunk)


def main() -> None:
    parser = argparse.ArgumentParser(description="Discover or download the public Amazon Last Mile challenge inputs.")
    parser.add_argument(
        "--prefix",
        default="almrrc2021/almrrc2021-data-training/model_build_inputs/",
        help="S3 prefix to scan",
    )
    parser.add_argument("--output", type=Path, default=Path("data/amazon_training"))
    parser.add_argument("--download", action="store_true", help="Download the first matching trio of input files")
    args = parser.parse_args()

    matches = [key for key in list_objects(args.prefix) if key.endswith(TARGET_FILES)]
    if not matches:
        raise SystemExit(f"No Amazon input files found under prefix {args.prefix!r}")
    for key in matches:
        print(key)
    if args.download:
        for filename in TARGET_FILES:
            key = next((item for item in matches if item.endswith(filename)), None)
            if not key:
                raise SystemExit(f"Missing {filename} under discovered prefix")
            download(key, args.output / filename)


if __name__ == "__main__":
    main()
