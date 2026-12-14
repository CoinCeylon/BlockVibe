"""Conservative, exact normalization for quotation fields."""
import re
import unicodedata
from datetime import date, datetime
from decimal import Decimal


def clean(value):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', value)).strip()

# MVP supports English decimal point, optional valid thousands separators.
MONEY = re.compile(r'(?<![\w.,])(?:LKR\s*|USD\s*|GBP\s*|Rs\.?\s*|[£$]\s*)?([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?![\w.,%])', re.I)


def money_minor(value):
    value = clean(value)
    m = MONEY.fullmatch(value)
    if not m:
        return None
    return int(Decimal(m[1].replace(',', '')) * 100)


def integer(value):
    return int(value) if re.fullmatch(r'\d+', value.strip()) else None


def parse_date(value, currency=None):
    value = clean(value)
    for fmt in ('%Y-%m-%d', '%d %b %Y', '%d %B %Y', '%b %d, %Y', '%B %d, %Y'):
        try:
            return datetime.strptime(value, fmt).date().isoformat()
        except ValueError:
            pass
    m = re.fullmatch(r'(\d{1,2})/(\d{1,2})/(\d{4})', value)
    if m:
        a,b,y = map(int,m.groups())
        # Only unambiguous slash dates (or identical day/month).
        if a > 12 or b > 12 or a == b:
            try:
                return date(y, b if a>12 else a, a if a>12 else b).isoformat()
            except ValueError:
                pass
    return None
