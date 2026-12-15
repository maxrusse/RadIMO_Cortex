"""Strict selection for special tasks must honor their own pools and weights."""
from datetime import datetime
from unittest.mock import Mock
from flask import Flask
import pandas as pd
import pytest
import balancer
import config
import routes

TASK={'name':'aou-ct-seg','slug':'aou-ct-seg','label':'Organ Seg','base_skill':'aou',
      'target_skill_modalities':[('aou','ct'),('aou','mr')],
      'modalities_dashboards':['ct'],'skill_dashboards':['aou'],'allow_overflow':False,
      'button_color':'#004892','text_color':'#ffffff','display_order':999}


@pytest.fixture
def special_selection(monkeypatch):
    app=Flask(__name__);app.secret_key='test';app.register_blueprint(routes.routes)
    monkeypatch.setattr(routes,'is_access_protection_enabled',lambda:False)
    monkeypatch.setattr(routes,'SPECIAL_TASKS_MAP',{'aou-ct-seg':TASK})
    monkeypatch.setattr(routes,'get_local_now',lambda:datetime(2026,11,12,10,0))
    flags=config._normalize_strict_button_visibility(
        {'aou-ct-seg_ct':{'visible':True,'manual_select':True}},
        special_tasks_map={'aou-ct-seg':TASK})
    monkeypatch.setattr(config,'STRICT_BUTTON_VISIBILITY',flags)
    def frame(rows):
        return pd.DataFrame([dict(PPL=name,aou=value,Modifier=2.0,row_type=kind,
            start_time=datetime(2026,11,12,8).time(),end_time=datetime(2026,11,12,16).time())
            for name,value,kind in rows])
    data={mod:{'working_hours_df':pd.DataFrame()} for mod in routes.allowed_modalities}
    data['ct']['working_hours_df']=frame([('CT',1,'shift'),('Passive',0,'shift'),
        ('Blocked',-1,'shift'),('OnBreak',1,'gap')])
    data['mr']['working_hours_df']=frame([('MR','w','shift')])
    data['xray']['working_hours_df']=frame([('WrongPool',1,'shift')])
    monkeypatch.setattr(routes,'modality_data',data);monkeypatch.setattr(balancer,'modality_data',data)
    monkeypatch.setattr(balancer,'get_canonical_worker_id',lambda name:name)
    monkeypatch.setattr(routes,'get_canonical_worker_id',lambda name:name)
    monkeypatch.setattr(balancer,'calculate_global_work_hours_now',lambda now:{})
    monkeypatch.setattr(balancer,'get_global_weighted_count',lambda name:0)
    monkeypatch.setattr(routes,'get_global_weighted_count',lambda name:0)
    monkeypatch.setattr(routes,'get_modality_weighted_count',lambda *args:0)
    monkeypatch.setattr(routes,'_get_preferred_display_name',lambda worker_id,*args:worker_id)
    monkeypatch.setattr(routes,'_record_distribution_request',Mock())
    monkeypatch.setattr(routes,'_record_distribution_stats',Mock())
    monkeypatch.setattr(routes,'_record_cross_pool_flow',Mock())
    monkeypatch.setattr(routes,'save_state',Mock())
    return app.test_client(),data


def test_candidates_include_only_special_task_targets_and_active_specialists(special_selection):
    client,_=special_selection
    response=client.get('/api/ct/aou-ct-seg/strict/candidates')
    assert response.status_code==200
    candidates=response.get_json()['candidates']
    assert {item['worker_id'] for item in candidates}=={'CT','MR'}
    assert {item['source_modality'] for item in candidates}=={'ct','mr'}
    assert next(c for c in candidates if c['worker_id']=='MR')['is_weighted'] is True


def test_manual_special_uses_source_strict_weight_and_keeps_task_label(special_selection,monkeypatch):
    client,_=special_selection
    candidates=client.get('/api/ct/aou-ct-seg/strict/candidates').get_json()['candidates']
    chosen=next(c for c in candidates if c['worker_id']=='MR')
    monkeypatch.setattr(routes,'get_special_task_weight',lambda slug,modality,strict=False:
                        {'ct':1.6,'mr':2.4}[modality] if strict else 1.0)
    monkeypatch.setattr(routes,'get_global_base_weighted_count',Mock(side_effect=[0,1.2]))
    update=Mock(return_value='MR');monkeypatch.setattr(routes,'update_global_assignment',update)
    monkeypatch.setattr(routes,'global_worker_data',{'recent_distributions':[]})
    monkeypatch.setattr(routes.usage_logger,'record_skill_modality_usage',Mock())
    monkeypatch.setattr(routes.usage_logger,'check_and_export_at_scheduled_time',Mock())
    response=client.post('/api/ct/aou-ct-seg/strict/manual',json={'candidate_key':chosen['candidate_key']})
    assert response.status_code==200
    result=response.get_json()
    assert result['source_modality']=='mr'
    assert result['task_label']=='Organ Seg'
    assert result['manual_selection'] is True
    assert update.call_args.args[:3]==('MR','aou','mr')
    assert update.call_args.kwargs['strict_mode'] is True
    assert update.call_args.kwargs['weight_override']==2.4
    assert update.call_args.kwargs['shift_modifier_override']==2.0
    event=routes.global_worker_data['recent_distributions'][0]
    assert event['weight']==2.4  # same source-based special-task weight as automatic assignment
    assert routes._record_distribution_request.call_args.kwargs['request_weight']==1.6
    assert event['booked_weight']==1.2
    assert event['task_label']=='Organ Seg'


def test_stale_special_selection_is_rechecked(special_selection,monkeypatch):
    client,data=special_selection
    chosen=client.get('/api/ct/aou-ct-seg/strict/candidates').get_json()['candidates'][0]
    for mod in ('ct','mr'):data[mod]['working_hours_df']=pd.DataFrame()
    update=Mock();monkeypatch.setattr(routes,'update_global_assignment',update)
    assert client.post('/api/ct/aou-ct-seg/strict/manual',json={'candidate_key':chosen['candidate_key']}).status_code==409
    update.assert_not_called()


@pytest.mark.parametrize('endpoint', ['candidates','manual'])
def test_special_cannot_borrow_regular_button_permission(special_selection,monkeypatch,endpoint):
    client,_=special_selection
    monkeypatch.setattr(config,'STRICT_BUTTON_VISIBILITY',config._normalize_strict_button_visibility(
        {'aou_ct':{'visible':True,'manual_select':True}},special_tasks_map={'aou-ct-seg':TASK}))
    response=(client.get('/api/ct/aou-ct-seg/strict/candidates') if endpoint=='candidates'
              else client.post('/api/ct/aou-ct-seg/strict/manual',json={'worker_id':'CT'}))
    assert response.status_code==404
