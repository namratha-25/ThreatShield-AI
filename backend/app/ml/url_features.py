"""Lexical URL features. Nothing is fetched: only the text of the address is examined."""
import math
import re
from collections import Counter
from typing import List, NamedTuple

from backend.app.ml.brands import imitated_brand

SUSPICIOUS_TLDS = {
    "xyz", "top", "tk", "ml", "ga", "cf", "gq", "click", "buzz", "fit", "rest", "live", "online", "icu", "cam",
    "monster", "cfd", "cyou", "sbs", "site", "shop", "club", "vip", "win", "work", "link", "info", "support",
    "help", "cc", "pw", "website", "space", "store", "fun", "bond", "quest",
}
INSTITUTION_TLDS = {"gov", "edu", "ac", "mil", "nic", "sbi"}
SECOND_LEVEL = {"co", "com", "net", "org", "gov", "ac", "edu", "nic", "res", "gen", "firm", "ind", "or", "ne", "go", "mil"}
SHORTENERS = {
    "bit.ly", "tinyurl.com", "goo.gl", "t.co", "ow.ly", "is.gd", "cutt.ly", "rb.gy", "shorturl.at", "tiny.cc",
    "buff.ly", "rebrand.ly", "t.ly", "bitly.com", "s.id", "v.gd", "shorte.st", "adf.ly",
}
FREE_HOSTS = (
    "weebly.com", "blogspot.com", "web.app", "firebaseapp.com", "netlify.app", "vercel.app", "herokuapp.com",
    "000webhostapp.com", "github.io", "wixsite.com", "wordpress.com", "glitch.me", "repl.co", "duckdns.org",
    "pages.dev", "workers.dev", "godaddysites.com", "square.site", "myshopify.com", "webflow.io", "r2.dev",
)
BAIT_WORDS = (
    "kyc", "verify", "verification", "update", "login", "signin", "secure", "account", "unblock", "block", "suspend",
    "refund", "reward", "claim", "gift", "lottery", "winner", "lucky", "prize", "bonus", "cashback", "free", "offer",
    "challan", "bill", "disconnect", "redeliver", "parcel", "wallet", "password", "confirm", "support", "helpline",
    "customercare", "recharge", "redeem", "apk", "webscr", "banking", "pan", "otp",
)

FEATURES = {
    "host_length": "Very long website name",
    "path_length": "Long page address",
    "query_length": "Long list of parameters",
    "host_digits": "Digits in the website name",
    "path_digits": "Many digits in the page address",
    "host_hyphens": "Hyphens in the website name",
    "path_hyphens": "Hyphens in the page address",
    "subdomains": "Extra subdomains in front of the real domain",
    "path_depth": "Many folders in the page address",
    "path_dots": "Extra dots in the page address",
    "longest_word": "Long unbroken word in the website name",
    "host_entropy": "Random-looking website name",
    "vowel_ratio": "Hard-to-read website name",
    "ip_host": "IP address instead of a website name",
    "port": "Unusual port number",
    "at_sign": "@ sign hides the real website",
    "double_slash": "// inside the page address",
    "suspicious_tld": "Website ending that scammers often use",
    "institution_tld": "Government or education website ending",
    "common_tld": "Common website ending",
    "brand_outside_domain": "Uses a well-known brand's name on another website",
    "brand_in_path": "Brand name in the page address of another website",
    "domain_in_subdomain": "Fake ending (like .com or .gov.in) before the real one",
    "shortener": "Short link that hides the real address",
    "free_host": "Hosted on a free website builder",
    "host_bait_words": "Bait words (kyc, refund, claim...) in the website name",
    "path_bait_words": "Bait words (login, verify, otp...) in the page address",
    "app_file": "Downloads an app or program file",
    "encoded_chars": "Encoded or unusual characters",
}

_IP = re.compile(r"^(\d{1,3}\.){3}\d{1,3}$|^\[?[0-9a-f]*:[0-9a-f:]+\]?$")


class UrlParts(NamedTuple):
    host: str       # without userinfo, port or "www."
    path: str
    query: str
    has_at: bool
    has_port: bool


def normalise_url(url: str) -> str:
    """Drops the scheme and "www.", which differ between datasets rather than between scams."""
    url = re.sub(r"\s+", "", url)
    url = re.sub(r"^[a-z][a-z0-9+.-]*://", "", url, flags=re.I)
    authority, slash, rest = re.match(r"([^/?#]*)([/?#]?)(.*)", url, re.S).groups()
    authority = re.sub(r"^www\d?\.", "", authority.lower())
    return (authority + slash + rest).rstrip("/")


def split_url(url: str) -> UrlParts:
    authority, rest = re.match(r"([^/?#]*)(.*)", normalise_url(url), re.S).groups()
    userinfo, at, hostport = authority.rpartition("@")
    host, port = re.match(r"(\[[^\]]*\]|[^:]*)(:\d+)?", hostport).groups()
    path, _, query = rest.partition("?")
    return UrlParts(re.sub(r"^www\d?\.", "", host.rstrip(".")), path, query, bool(at), bool(port))


def registered_domain(host: str) -> str:
    """bank.co.in for netbanking.bank.co.in. Good enough without the full public suffix list."""
    if _IP.match(host):
        return host
    labels = host.split(".")
    if host.endswith(FREE_HOSTS) and len(labels) > 2:
        return ".".join(labels[-3:])  # each name.weebly.com is a different person's site
    keep = 3 if len(labels) > 2 and labels[-2] in SECOND_LEVEL and len(labels[-1]) == 2 else 2
    return ".".join(labels[-keep:])


def extract_features(url: str) -> List[float]:
    """Values in the order of FEATURES."""
    host, path, query, has_at, has_port = split_url(url)
    is_ip = bool(_IP.match(host))
    domain = registered_domain(host)
    subdomain = "" if is_ip else host[: -len(domain)].rstrip(".")
    labels = [] if is_ip else host.split(".")
    tld = labels[-1] if labels else ""
    name = re.sub(r"[^a-z0-9]", "", "" if is_ip else subdomain + domain.split(".")[0])
    lowered = (path + "?" + query).lower()
    counts = Counter(name)
    entropy = -sum(n / len(name) * math.log2(n / len(name)) for n in counts.values()) if name else 0.0
    letters = sum(c.isalpha() for c in name)
    host_words = [w for w in re.split(r"[.\-_]", host) if w]
    values = {
        "host_length": len(host),
        "path_length": math.log1p(len(path)),
        "query_length": math.log1p(len(query)),
        "host_digits": 0 if is_ip else sum(c.isdigit() for c in host),
        "path_digits": math.log1p(sum(c.isdigit() for c in path)),
        "host_hyphens": host.count("-"),
        "path_hyphens": math.log1p(path.count("-")),
        "subdomains": subdomain.count(".") + 1 if subdomain else 0,
        "path_depth": path.count("/"),
        "path_dots": path.count("."),
        "longest_word": 0 if is_ip else max((len(w) for w in host_words), default=0),
        "host_entropy": entropy,
        "vowel_ratio": sum(c in "aeiou" for c in name) / letters if letters else 0.0,
        "ip_host": is_ip,
        "port": has_port,
        "at_sign": has_at,
        "double_slash": "//" in path,
        "suspicious_tld": tld in SUSPICIOUS_TLDS,
        "institution_tld": bool(set(labels[-2:]) & INSTITUTION_TLDS),
        "common_tld": tld in {"com", "org", "net", "in"},
        "brand_outside_domain": imitated_brand(host) is not None,
        "brand_in_path": bool(re.search(r"paypal|sbi\b|hdfc|icici|paytm|apple|amazon|netflix|facebook|microsoft", lowered)),
        "domain_in_subdomain": bool(
            re.search(r"(^|[.-])(com|gov|org|net|in|co)([.-]|$)", subdomain)
            or re.search(r"(^|-)(com|gov)(-|$)", domain.split(".")[0])
        ),
        "shortener": host in SHORTENERS,
        "free_host": host.endswith(FREE_HOSTS),
        "host_bait_words": sum(w in host for w in BAIT_WORDS),
        "path_bait_words": sum(w in lowered for w in BAIT_WORDS),
        "app_file": bool(re.search(r"\.(apk|exe|scr|msi|bat)\b", lowered)),
        "encoded_chars": url.count("%") + host.count("xn--") + sum(ord(c) > 127 for c in url),
    }
    return [float(values[f]) for f in FEATURES]
