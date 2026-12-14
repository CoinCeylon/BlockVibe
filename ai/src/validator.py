"""Phase 6: conservative validation for the gross-subtotal LKR MVP format.
Does not authenticate suppliers, repair evidence, or evaluate tender eligibility.
"""
from datetime import date
from .schemas import QuotationExtractionResponse, ValidationErrorDetail

# Proposed MVP completeness policy, independent of any individual tender.
REQUIRED_TEXT = ('supplier_name', 'quotation_reference', 'payment_terms')
REQUIRED_DATES = ('quotation_date', 'valid_until')
MONEY_FIELDS = ('subtotal_minor', 'discount_minor', 'tax_minor', 'total_price_minor')


def validate_quotation(response: QuotationExtractionResponse, *, as_of: date | None = None) -> QuotationExtractionResponse:
    """Return a deep copy; retain original values and extraction warnings.

    as_of is an optional caller-supplied date for expiry/future-date checks.
    Arithmetic is exact, with no assumed discounts, tax rates or freight.
    Revalidate fresh extraction responses; existing errors are retained.
    """
    result = response.model_copy(deep=True)
    if result.extraction_status == 'failed':
        return result
    errors = result.validation_errors
    def add(field, code, message):
        if not any(e.field == field and e.code == code for e in errors):
            errors.append(ValidationErrorDetail(field=field, code=code, message=message))
    def text_required(field, value):
        if not isinstance(value, str) or not value.strip():
            add(field, 'REQUIRED_FIELD', 'A nonempty printed value is required.')
    def number(field, value, *, positive=False, required=True):
        if value is None:
            if required:
                add(field, 'REQUIRED_FIELD', 'A printed value is required; no value is assumed.')
            return False
        if type(value) is not int or value < (1 if positive else 0):
            add(field, 'INVALID_RANGE', 'Expected a positive integer.' if positive else 'Expected a nonnegative integer.')
            return False
        return True
    def mismatch(field, code, printed, expected):
        if printed != expected:
            add(field, code, f'Printed {printed} minor units; expected {expected}; difference {printed-expected:+d} minor units under the supported MVP model.')
    for field in REQUIRED_TEXT:
        text_required(field, getattr(result, field))
    for field in REQUIRED_DATES:
        if getattr(result, field) is None:
            add(field, 'REQUIRED_FIELD', 'An unambiguous printed date is required.')
    if result.quotation_date and result.valid_until and result.valid_until < result.quotation_date:
        add('valid_until', 'DATE_ORDER', 'Validity end precedes quotation date.')
    if as_of is not None:
        if result.quotation_date and result.quotation_date > as_of:
            add('quotation_date', 'FUTURE_QUOTATION', 'Quotation date is later than the supplied reference date.')
        if result.valid_until and result.valid_until < as_of:
            add('valid_until', 'EXPIRED_QUOTATION', 'Validity end precedes the supplied reference date.')
    number('delivery_days', result.delivery_days)
    supported = result.currency == 'LKR'
    if not supported:
        add('currency', 'UNSUPPORTED_OR_UNKNOWN_CURRENCY', 'Only explicitly recognized LKR is supported.')
    money_ok = {f: number(f, getattr(result, f)) for f in MONEY_FIELDS} if supported else {}
    if not result.items:
        add('items', 'REQUIRED_FIELD', 'At least one printed line item is required.')
    line_totals = []
    for i, item in enumerate(result.items or []):
        prefix = f'items.{i}.'
        text_required(prefix+'description', item.description)
        qty = number(prefix+'quantity', item.quantity, positive=True)
        if supported:
            unit = number(prefix+'unit_price_minor', item.unit_price_minor)
            line = number(prefix+'line_total_minor', item.line_total_minor)
            if line:
                line_totals.append(item.line_total_minor)
            if qty and unit and line:
                mismatch(prefix+'line_total_minor', 'LINE_TOTAL_MISMATCH', item.line_total_minor, item.quantity*item.unit_price_minor)
        number(prefix+'warranty_months', item.warranty_months, required=False)
        specs = item.specifications or {}
        for key in ('ram_gb', 'storage_gb'):
            if key in specs:
                number(prefix+'specifications.'+key, specs[key], positive=True)
        for key in ('processor','storage_type'):
            if key in specs:
                text_required(prefix+'specifications.'+key, specs[key])
        # No minimum tender-specific RAM, storage or warranty constraints.
    if supported:
        if result.items and len(line_totals) == len(result.items) and money_ok['subtotal_minor']:
            mismatch('subtotal_minor', 'SUBTOTAL_MISMATCH', result.subtotal_minor, sum(line_totals))
        if money_ok['discount_minor'] and money_ok['subtotal_minor'] and result.discount_minor > result.subtotal_minor:
            add('discount_minor','DISCOUNT_EXCEEDS_SUBTOTAL','Discount exceeds the printed subtotal.')
        # Freight is unmodeled: do not report a misleading total mismatch.
        if all(money_ok.values()) and not any(e.code == 'UNMODELED_FREIGHT' for e in errors):
            mismatch('total_price_minor', 'TOTAL_MISMATCH', result.total_price_minor,
                     result.subtotal_minor-result.discount_minor+result.tax_minor)
    result.extraction_status = 'needs_review' if errors else 'extracted'
    return result
