"""
Finds phone numbers, UPI IDs and links in case text.

Every value is normalized, so the same entity written in two ways compares equal:
- phones:  10 digits, without +91, 91 or 0
- upi_ids: lower case
- urls:    defanging undone, no scheme, www., default port, login part or trailing slash, and a
           lower-case host. "hxxps://WWW.Example[.]com/Pay/" becomes "example.com/Pay".

A number inside a UPI ID (9876543210@ybl) is reported as the UPI ID only.
"""
import re
import unicodedata
from typing import Dict, Iterator, List
from urllib.parse import unquote, urlsplit

# The part of a UPI ID after the @, from the bank and app handles in public use.
UPI_HANDLES = frozenset("""
    abcdicici abfspay airtel airtelpaymentsbank albk allahabadbank allbank amazonpay andb apb apl aubank axis
    axisb axisbank axisgo axl bandhan barodampay barodapay boi bpunity cboi cbin centralbank cmsidfc cnrb
    csbcash csbpay cub dbs dcb dcbbank dlb eazypay equitas federal fbl fbpe finobank freecharge goaxb hdfcbank
    hdfcbankjd hsbc ibl icici idbi idbibank idfc idfcbank idfcfirst idfcnetc ikwik imobile indbank indianbank
    indus indusind iob jio jkb jsb jupiteraxis karb kaypay kbl kmb kotak kvb lvb mahb mbk myicici naviaxis
    nsdl obc okaxis okbizaxis okhdfcbank okicici oksbi omni paytm payzapp pingpay pnb pockets postbank psb
    ptaxis pthdfc ptsbi ptyes rajgovhdfcbank rapl rbl rmhdfcbank sbi sbin sc sib slice superyes syndicate
    tapicici timecosmos tjsb uboi uco unionbank unionbankofindia united upi utbi utib vijb waaxis wahdfcbank
    waicici wasbi yapl ybl yes yesbank yesbankltd yesg yespay yespop
""".split())
MAIL_PROVIDERS = frozenset("gmail googlemail yahoo ymail outlook hotmail live msn rediff rediffmail icloud me aol proton protonmail zoho".split())

# Without http:// a name counts as a link only with one of these endings.
_TLDS = frozenset("""
    com net org in co io ai app dev info biz online site website web store shop club live link click top xyz vip
    icu buzz work works world today life fun space tech cloud digital email support services solutions agency
    center company group finance financial loan loans money cash credit bank pay insurance trade trading
    market markets host press pro page pw cc tk ml ga cf gq ru cn su ws tv uk us eu de fr sg hk my ae
    pk bd lk np ly gl gd gg sh nu id asia mobi name gov edu mil int bid win loan men stream download racing
    cam rest bar monster quest cyou cfd sbs lol beauty hair skin makeup autos boats homes yachts
    me to is it so at be am la st
""".split())
_WORD_TLDS = frozenset("me to is it so at be am us my la st id la".split())   # ordinary words: only with a path or www.
_MAIL_TLDS = frozenset("com in co org net gov edu nic info biz io ac mil bank email".split())

MAX_URL = 2048      # longer is not a real link, and trimming it could take very long

_INVISIBLE = re.compile("[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]")
_DASHES = re.compile("[\u2010-\u2015\u2212]")
_DEFANGED_SCHEME = re.compile(r"\bh(?:xx|\*\*|tt)p(s?)\s?(?:\[:\]//|\[://\]|://|:\\\\)", re.IGNORECASE)
_DEFANGED_DOT = re.compile(r"[ ]?(?:\[\.\]|\(\.\)|\{\.\}|\[dot\]|\(dot\)|\{dot\})[ ]?", re.IGNORECASE)
_SPOKEN_DOT = re.compile(r"(?<=[A-Za-z0-9]) dot (?=([A-Za-z]{2,12})(?![A-Za-z]))", re.IGNORECASE)

_HOST_CHAR = r"A-Za-z0-9\u00c0-\u052f"           # Latin, Greek and Cyrillic, for look-alike names
_URL_CHAR = r"A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%"
_FULL_URL = re.compile(rf"https?://[{_HOST_CHAR}\-._~%:@\[\]]+(?:[/?#][{_URL_CHAR}]*)?", re.IGNORECASE)
_BARE_URL = re.compile(
    r"(?<![A-Za-z0-9@._/\\=-])((?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+([A-Za-z]{2,12}))(?![A-Za-z0-9@_-])"
    rf"(?::\d{{2,5}}(?=/))?([/?#][{_URL_CHAR}]*)?")
_IPV4 = re.compile(r"(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)")

_UPI = re.compile(r"(?<![A-Za-z0-9._@*+-])([A-Za-z0-9][A-Za-z0-9._-]*)(@| @ )([A-Za-z][A-Za-z0-9]+)(\.[A-Za-z]+)?")
_UPI_CUE = re.compile(r"upi|vpa|bhim|g\s?pay|google pay|phone\s?pe|paytm|యూపీఐ|యుపిఐ", re.IGNORECASE)
_EMAIL = re.compile(r"(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+")

# (\Z and not $ in the patterns for the text before a number: $ also matches before a line break.)
# Ten digits, in one block or in groups split by one kind of separator. _is_phone checks the group sizes.
_PHONE = re.compile(
    r"(?P<prefix>\(?\+[ ]?91\)?|\(91\)|0091|91|0)?(?P<gap>[ ]?[-.][ ]?|[ ])?"
    r"(?=[6-9]\d{0,9}(?P<sep>[ ]?[-.][ ]?|[ ])?)(?P<body>[6-9](?:(?P=sep)?\d){9})(?!\d)")
_PHONE_CUE = re.compile(r"(?:ph|phone|mob|mobile|cell|call|no|num|number|tel|contact|whatsapp|wa|to|from)\Z", re.IGNORECASE)
_NOT_A_PHONE = re.compile(
    r"(?:(?:\brs\.?|\binr|₹|రూ\.?)|\ba/?cc?t?\.?(?: ?(?:no|num|number)\b)?"
    r"|\b(?:account|order|ref|reference|txn|transaction|utr|rrn|awb|consignment|invoice|bill|customer|consumer) ?(?:no|num|number|id)\b"
    r"|\b(?:utr|rrn|awb|aadhaar|aadhar))[ .:#=-]*(?:is )?\Z", re.IGNORECASE)
_WHATSAPP = re.compile(r"(?:wa\.me/|api\.whatsapp\.com/send/?\?(?:[^#\s]*&)?phone=)(?:\+|%2B)?91([6-9]\d{9})(?!\d)", re.IGNORECASE)


def _clean(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)      # full-width characters, no-break spaces
    text = _DASHES.sub("-", _INVISIBLE.sub("", text))
    if not text.isascii():                          # Telugu and Hindi digits
        text = "".join(str(unicodedata.decimal(c)) if c.isdecimal() and not c.isascii() else c for c in text)
    text = _DEFANGED_SCHEME.sub(lambda m: f"http{m[1].lower()}://", text)
    text = _DEFANGED_DOT.sub(".", text)
    return _SPOKEN_DOT.sub(lambda m: "." if m[1].lower() in _TLDS - _WORD_TLDS - {"in"} else m[0], text)


def normalize_url(url: str) -> str:
    """The canonical form described above, or "" if there is no usable host."""
    if len(url) > MAX_URL:
        return ""
    url = url.rstrip(".,;:!?'*_")
    while url and url[-1] in ")]" and url.count(url[-1]) > url.count("([" [")]".index(url[-1])]):
        url = url[:-1].rstrip(".,;:!?'*_")
    if "://" not in url:
        url = "http://" + url
    try:
        parts = urlsplit(url)
        host, port = (parts.hostname or "").rstrip("."), parts.port
    except ValueError:
        return ""
    labels = host.split(".")
    if not _IPV4.fullmatch(host) and (len(labels) < 2 or not all(labels) or labels[-1].isdigit()):
        return ""
    host = host.removeprefix("www.") if len(labels) > 2 else host
    if port and port != {"http": 80, "https": 443}[parts.scheme]:
        host += f":{port}"
    query = f"?{parts.query}" if parts.query else ""
    fragment = f"#{parts.fragment}" if parts.fragment else ""
    path = parts.path if query or fragment else parts.path.rstrip("/")
    return host + (path if path != "/" else "") + query + fragment


def _is_upi(match: re.Match, text: str) -> bool:
    local, at, handle, ending = match.groups()
    known = handle.lower() in UPI_HANDLES
    if at != "@" and not (known and re.search(r"[\d.]", local)):
        return False                                # "available @ paytm"
    if len(local) < 2 or handle.lower() in MAIL_PROVIDERS:
        return False
    if ending:
        # "x@okaxis.Then" is a missing space after a full stop, "x@axisbank.com" is an email.
        if not known or ending[1:].lower() in _MAIL_TLDS:
            return False
    return known or bool(_UPI_CUE.search(text[max(0, match.start() - 40):match.start()]))


def _bare_urls(text: str) -> Iterator[re.Match]:
    for match in _BARE_URL.finditer(text):
        name, tld, path = match.groups()
        labels = name.split(".")
        if tld.lower() not in _TLDS or (len(labels) > 2 and labels[0].lower() in ("com", "org", "net", "in")):
            continue                                # file names, and app packages such as com.example.app
        if tld[0].isupper() and not name.isupper():
            if not path and labels[0].lower() != "www":
                continue                            # "tonight.Call" is a missing space
        if tld.lower() in _WORD_TLDS and not path and labels[0].lower() != "www":
            continue
        yield match


def _is_phone(match: re.Match, text: str) -> bool:
    prefix, sizes = match["prefix"] or "", [len(group) for group in re.split(r"\D+", match["body"])]
    grouped = len(sizes) > 1
    if grouped and min(sizes) < 2 and len(sizes) != 10:
        return False
    before, after = text[max(0, match.start() - 40):match.start()], text[match.end():match.end() + 3]
    if prefix and match["gap"] is None and grouped and "+" not in prefix and ")" not in prefix:
        if prefix != "0" or sizes != [5, 5]:
            return False                            # 0866-2345678 is a landline, 9187 6543 2109 an Aadhaar number
    if grouped:
        if "." in match["body"] and len(sizes) == 2 and sizes != [5, 5]:
            return False                            # 78.48670000
        if sizes != [5, 5] and (re.match(r"[ .-]\d", after) or (not prefix and re.search(r"\d[ .-]\Z", before))):
            return False                            # a group from a longer number
    if re.match(r"[.-]\d|[*@_]|%40|[A-Za-z]*\d|[Xx]{2}", after) or re.search(r"(?:[\d*@_+]|\d[.-]|(?<!\d)\d{1,3}(?:,\d{2,3})*,)\Z", before):
        return False
    if re.search(r"[A-Za-z]\Z", before) and not _PHONE_CUE.search(re.split(r"[^A-Za-z0-9]", before)[-1]):
        return False                                # OD9876543210
    if not prefix.strip("(").startswith("+") and re.search(r"\+\d{1,3}[ -]?\Z", before):
        return False                                # another country
    return not _NOT_A_PHONE.search(before)


def extract_entities(text: str) -> Dict[str, List[str]]:
    """{"phones", "upi_ids", "urls"}: normalized, without duplicates, in order of appearance."""
    found: Dict[str, list] = {"phones": [], "upi_ids": [], "urls": []}
    if not text:
        return {name: [] for name in found}
    text = _clean(str(text))

    def blank(match: re.Match) -> str:
        return " " * (match.end() - match.start())

    def keep_url(match: re.Match) -> str:
        url = normalize_url(match[0])
        if not url:
            return match[0]
        found["urls"].append((match.start(), url))
        number = _WHATSAPP.search(match[0])
        if number:
            found["phones"].append((match.start(), number[1]))
        return blank(match)

    # UPI IDs also occur inside links (upi://pay?pa=...), so they are read before links are blanked.
    decoded = re.sub(r"%40", "@", text)
    for match in _UPI.finditer(decoded):
        if _is_upi(match, decoded):
            found["upi_ids"].append((match.start(), f"{match[1].rstrip('.-_')}@{match[3]}".lower()))

    # Each step blanks what it used (same length), so a later step cannot read it again.
    text = _FULL_URL.sub(keep_url, text)
    text = re.sub(r"\bupi://\S+", blank, text, flags=re.IGNORECASE)
    text = _UPI.sub(lambda m: " " * (m.end(3) - m.start()) + (m[4] or "") if _is_upi(m, text) else m[0], text)
    text = _EMAIL.sub(blank, text)
    links = {match.start() for match in _bare_urls(text)}
    text = _BARE_URL.sub(lambda m: keep_url(m) if m.start() in links else m[0], text)

    position = 0
    while match := _PHONE.search(text, position):
        if _is_phone(match, text):
            found["phones"].append((match.start(), re.sub(r"\D", "", match["body"])))
            position = match.end()
        else:
            position = match.start() + 1
    return {name: list(dict.fromkeys(value for _, value in sorted(items, key=lambda i: i[0])))
            for name, items in found.items()}
