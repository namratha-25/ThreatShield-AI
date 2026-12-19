"""Official domains of brands that scammers imitate. Shared by the URL rules and the URL model."""
from typing import Optional

BRAND_DOMAINS = {
    "sbi": ["onlinesbi.sbi", "sbi.co.in", "bank.sbi", "sbicard.com"],
    "hdfc": ["hdfcbank.com", "hdfc.com", "hdfclife.com", "hdfcsec.com"],
    "icici": ["icicibank.com", "icicidirect.com"],
    "axis": ["axisbank.com"],
    "kotak": ["kotak.com"],
    "canara": ["canarabank.com", "canarabank.in"],
    "pnb": ["pnbindia.in"],
    "paytm": ["paytm.com", "paytmbank.com"],
    "phonepe": ["phonepe.com"],
    "gpay": ["pay.google.com"],
    "googlepay": ["pay.google.com"],
    "paypal": ["paypal.com", "paypal.me"],
    "netflix": ["netflix.com"],
    "amazon": ["amazon.in", "amazon.com", "amazonaws.com", "amazon.co.uk", "amazon.de", "amazon.co.jp"],
    "flipkart": ["flipkart.com"],
    "meesho": ["meesho.com"],
    "apple": ["apple.com"],
    "microsoft": ["microsoft.com", "microsoftonline.com"],
    "whatsapp": ["whatsapp.com", "wa.me"],
    "facebook": ["facebook.com"],
    "income-tax": ["incometax.gov.in", "incometaxindia.gov.in"],
    "incometax": ["incometax.gov.in", "incometaxindia.gov.in"],
    "epfo": ["epfindia.gov.in"],
    "aadhaar": ["uidai.gov.in"],
    "uidai": ["uidai.gov.in"],
    "indiapost": ["indiapost.gov.in"],
    "bluedart": ["bluedart.com"],
    "fastag": ["nhai.gov.in"],
    "irctc": ["irctc.co.in"],
    "airtel": ["airtel.in", "airtel.com"],
}


def _belongs(host: str, domain: str) -> bool:
    return host == domain or host.endswith("." + domain)


def is_official(host: str) -> bool:
    """True for the real site of a listed brand, or any government site."""
    return host.endswith((".gov.in", ".nic.in")) or any(
        _belongs(host, d) for domains in BRAND_DOMAINS.values() for d in domains
    )


def imitated_brand(host: str) -> Optional[str]:
    """The brand named in a host that is not that brand's own site, if any."""
    if is_official(host):
        return None
    words = host.replace("-", ".").split(".")
    for brand in BRAND_DOMAINS:
        # Short names turn up inside ordinary words (praxis, pineapple), so they must start a word.
        if any(w.startswith(brand) for w in words) if len(brand) <= 5 else brand in host:
            return brand
    return None
