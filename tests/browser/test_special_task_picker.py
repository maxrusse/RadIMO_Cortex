"""Both live dashboards must open special-task selection from the configured star."""
import json
import mimetypes
from pathlib import Path
from urllib.parse import urlparse
import pytest
playwright=pytest.importorskip('playwright.sync_api')
ROOT=Path(__file__).resolve().parents[2]


@pytest.mark.parametrize('view', ['modality','skill'])
@pytest.mark.parametrize('manual', [True,False])
def test_special_star_opens_picker_and_routes_choice(monkeypatch,view,manual):
    import config
    import routes
    from app import app
    task=config._normalize_special_tasks([{
        'name':'organ-test','label':'Organ Seg','base_skill':'aou',
        'target_skill_modalities':['aou_ct','aou_mr'],
        'modalities_dashboards':['ct'],'skill_dashboards':['aou'],'allow_overflow':False}])[0]
    monkeypatch.setattr(routes,'SPECIAL_TASKS',[task])
    monkeypatch.setattr(routes,'SPECIAL_TASKS_MAP',{'organ-test':task})
    monkeypatch.setattr(config,'STRICT_BUTTON_VISIBILITY',config._normalize_strict_button_visibility(
        {'organ-test_ct':{'visible':True,'manual_select':True}},special_tasks_map={'organ-test':task}))
    client=app.test_client()
    with client.session_transaction() as session:session['admin_logged_in']=True
    path='/?modality=ct' if view=='modality' else '/by-skill?skill=aou'
    response=client.get(path);assert response.status_code==200
    html=response.get_data(as_text=True)
    with playwright.sync_playwright() as driver:
        browser=driver.chromium.launch();page=browser.new_page();calls=[]
        def serve(route):
            target=urlparse(route.request.url).path
            if target.startswith('/static/'):
                file=ROOT/target.lstrip('/')
                route.fulfill(body=file.read_bytes(),content_type=mimetypes.guess_type(str(file))[0] or 'application/octet-stream')
            elif target.endswith('/strict/candidates'):
                calls.append((route.request.method,target,None))
                route.fulfill(content_type='application/json',body=json.dumps({'candidates':[{
                    'candidate_key':'mr:aou:0:0:TEST','worker_id':'TEST','display_name':'Synthetic',
                    'source_modality_label':'MR','source_skill':'aou','source_skill_label':'AOU'}]}))
            elif target.endswith('/strict/manual') or target.endswith('/strict'):
                calls.append((route.request.method,target,route.request.post_data_json))
                route.fulfill(content_type='application/json',body=json.dumps({'selected_person':'Synthetic (TEST)'}))
            elif target.startswith('/api/'):
                route.fulfill(content_type='application/json',body='{}')
            else:route.fulfill(content_type='text/html',body=html)
        page.route('http://radimo-special.test/**',serve)
        page.goto('http://radimo-special.test'+path)
        selector=('div[data-special-slug="organ-test"] .skill-strict-btn' if view=='modality' else
                  '.modality-button-wrapper:has(button[onclick*="organ-test"]) .modality-strict-btn')
        page.locator(selector).click()
        assert page.locator('#workerSelectModal').evaluate('(e)=>e.classList.contains("active")')
        if manual:page.locator('#workerSelectChoice').select_option('mr:aou:0:0:TEST')
        else:page.locator('#workerSelectChoice').select_option('__auto__')
        page.locator('#workerSelectConfirm').click()
        page.wait_for_function('document.querySelector(".live-result__person")?.textContent.includes("Synthetic")')
        assert calls[0][1]=='/api/ct/organ-test/strict/candidates'
        assert len(calls)==2
        if manual:
            assert calls[1]==('POST','/api/ct/organ-test/strict/manual',{'candidate_key':'mr:aou:0:0:TEST'})
        else:assert calls[1][:2]==('GET','/api/ct/organ-test/strict')
        browser.close()
