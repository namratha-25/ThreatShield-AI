"""
Downloads the public datasets and rebuilds the files in datasets/. Only needed to refresh
them: the results are committed, so training and tests work offline.

    pip install pyarrow
    python -m backend.app.ml.prepare_data
"""
import csv
import gzip
import io
import random
import urllib.request
import zipfile
from pathlib import Path

from pyarrow import parquet

from backend.app.ml.url_features import normalise_url, split_url

DATASETS = Path(__file__).resolve().parent / "datasets"
SMS_URL = "https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip"
PHIUSIIL_URL = "https://archive.ics.uci.edu/static/public/967/phiusiil+phishing+url+dataset.zip"
# "Web page phishing detection" (Hannousse & Yahiouche), https://data.mendeley.com/datasets/c2gw7fy2j4/3
# Mendeley blocks scripted downloads, so this is the openly hosted copy of the same 11,430 URLs.
WEBPAGE_URLS = [
    "https://huggingface.co/datasets/pirocheto/phishing-url/resolve/"
    f"1375d450d4540205ac11781b807249c9509739cd/data/{part}.parquet"
    for part in ("train", "test")
]


def download(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "dataset-download/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=300) as response:
            return response.read()
    except OSError as exc:
        raise SystemExit(f"Download failed ({exc}). Please download this file by hand:\n  {url}")


def csv_rows(data: bytes):
    return csv.DictReader(io.StringIO(data.decode("utf-8-sig")))


def main() -> None:
    sms = zipfile.ZipFile(io.BytesIO(download(SMS_URL))).read("SMSSpamCollection")
    (DATASETS / "sms_spam_collection.tsv").write_bytes(sms.replace(b"\r\n", b"\n"))

    rows = []
    for url in WEBPAGE_URLS:
        for row in parquet.read_table(io.BytesIO(download(url)), columns=["url", "status"]).to_pylist():
            rows.append(("webpage", "phish" if row["status"] == "phishing" else "legit", normalise_url(row["url"])))

    # Every legitimate URL in PhiUSIIL is "https://www.<domain>" with no path. A model would learn
    # that "has a path" means phishing, so only phishing URLs without a path are used as well.
    archive = zipfile.ZipFile(io.BytesIO(download(PHIUSIIL_URL)))
    name = next(n for n in archive.namelist() if n.endswith(".csv"))
    hosts = {"legit": set(), "phish": set()}
    for row in csv_rows(archive.read(name)):
        url = split_url(normalise_url(row["URL"]))
        if not (url.path or url.query or url.has_at or url.has_port):
            hosts["legit" if row["label"] == "1" else "phish"].add(url.host)
    both = hosts["legit"] & hosts["phish"]  # shared platforms, where the host says nothing
    rng = random.Random(42)
    clean = {label: sorted(h for h in names - both if "." in h) for label, names in hosts.items()}
    per_class = min(len(names) for names in clean.values())
    for label, names in clean.items():
        rows += [("phiusiil", label, h) for h in rng.sample(names, per_class)]

    text = io.StringIO()
    writer = csv.writer(text, lineterminator="\n")
    writer.writerow(("source", "label", "url"))
    writer.writerows(rows)
    (DATASETS / "public_urls.csv.gz").write_bytes(gzip.compress(text.getvalue().encode("utf-8"), mtime=0))
    print(f"{len(rows)} public URLs written")


if __name__ == "__main__":
    main()
