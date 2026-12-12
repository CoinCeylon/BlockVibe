import pytest
from scripts.final_evaluation import metric_summary


def examples():
    # Deliberately artificial reports: only exercise reporting logic, not model accuracy.
    ids=[f'{i}.pdf' for i in range(20)]
    images=[f'i{i}' for i in range(20)]
    fixtures={k:{'path':f'demo/{k}.pdf','sha256':k} for k in ('digital','scanned')}
    m={'commit':'fixture', 'ocr_ids':{'test':images}, 'quotation_ids':{'test':ids}, 'sha256':{f'datasets/demo/{k}.pdf':k for k in fixtures}}
    o=dict(split='test',attempted=20,dataset_count=100,selected_ids=images,config={'psm':6,'preprocessing':'gray','language':'eng'},succeeded=19,failed=1,micro_cer=.01,micro_wer=.03,char_errors=1,ref_chars=100,word_errors=3,ref_words=100,total_seconds=2)
    q=dict(split='test',documents=20,details=[{'document':x} for x in ids],failures=1,exact_documents=5,counts={'correct':90,'missing':10},field_exact_match=.9,per_field={},seconds=1)
    v=dict(documents=30,details=[{}]*30,exact_cases=30,failures=0,tp=10,tn=20,fp=0,fn=0,precision=1.,recall=1.,seconds=1)
    a=dict(repetitions_per_fixture=20,groups={k:dict(attempted=20,succeeded=20,failed=0) for k in fixtures},fixtures=fixtures,overall=dict(attempted=40,succeeded=40,failed=0),measured_wall_seconds=2,successful_requests_per_second=20,resources=None)
    return m,o,q,v,a


def test_summary_uses_all_attempts_for_document_accuracy():
    result=metric_summary(*examples())
    assert result['quotation']['document_exact_match_all_attempts']==.25
    assert result['quotation']['failed']==1
    assert result['ocr']['failed']==1
    assert result['validation_q30']['f1_among_classified']==1


def test_rejects_wrong_test_ids():
    m,o,q,v,a=examples()
    o['selected_ids']=list(reversed(o['selected_ids']))
    with pytest.raises(ValueError,match='IDs differ'):
        metric_summary(m,o,q,v,a)


def test_rejects_wrong_fixture_hash():
    m,o,q,v,a=examples()
    a['fixtures']['digital']['sha256']='different'
    with pytest.raises(ValueError,match='hash mismatch'):
        metric_summary(m,o,q,v,a)
