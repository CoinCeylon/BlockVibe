import pytest
from scripts.benchmark_api import latency_stats, summarize, check_response


def test_nearest_rank():
    s=latency_stats(list(range(1,21)))
    assert s['p95_ms']==19
    assert s['mean_ms']==10.5 and s['median_ms']==10.5


def test_empty_latency():
    assert latency_stats([]) is None


def test_failure_not_hidden():
    s=summarize([{'latency_ms':12,'outcome':'ok'},{'latency_ms':500,'outcome':'ReadTimeout'}])
    assert s['attempted']==2 and s['succeeded']==1 and s['failed']==1
    assert s['latency_successful']['mean_ms']==12


@pytest.mark.parametrize('change',[{}, {'quotation_id':'other'}, {'total_price_minor':1}, {'extraction_status':'needs_review'}, {'validation_errors':[{'code':'TOTAL_MISMATCH'}]}])
def test_check_response(change):
    value=dict(schema_version='1.0',quotation_id='q',tender_id='t',extraction_status='extracted',currency='LKR',total_price_minor=123,validation_errors=[])
    value.update(change)
    assert check_response(value,'q','t',123)==(not change)
