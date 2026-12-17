"""Rendered-page checks for navigation, workload rows and schedule editors."""
import json
import mimetypes
import os
from pathlib import Path
import re
from urllib.parse import unquote
from xml.etree import ElementTree

import pytest

playwright = pytest.importorskip('playwright.sync_api')
ROOT = Path(__file__).resolve().parents[2]
CONFIG = {
    'skills': ['aou', 'gyn', 'privat', 'notfall'],
    'modalities': ['ct', 'mr', 'xray'],
    'modality_settings': {
        'ct': {'label': 'CT'}, 'mr': {'label': 'MR'},
        'xray': {'label': 'X-RAY', 'valid_skills': ['notfall']},
    },
    'skill_settings': {}, 'initial_tab': 'today',
    'task_roles': [{'name': 'Dienst', 'type': 'shift', 'times': {'default': '08:00-16:00'}}],
}


@pytest.fixture
def page():
    from app import app
    client = app.test_client()
    with client.session_transaction() as session:
        session['admin_logged_in'] = True
    with playwright.sync_playwright() as driver:
        browser = driver.chromium.launch()
        page = browser.new_page(viewport={'width': 1440, 'height': 900})
        page.add_init_script('window.fetch = () => new Promise(() => {});')

        def open_page(path, sysadmin=False):
            if sysadmin:
                from routes import _log_password_fingerprint
                with client.session_transaction() as session:
                    session['logs_access'] = _log_password_fingerprint()
            response = client.get(path)
            assert response.status_code == 200
            config = {**CONFIG, 'initial_tab': 'tomorrow' if path == '/prep-tomorrow' else 'today'}
            html = re.sub(r'(<script id="page-config"[^>]*>).*?(</script>)',
                          lambda m: m[1] + json.dumps(config) + m[2],
                          response.get_data(as_text=True), flags=re.S)

            def serve(route):
                target = route.request.url.split('radimo.test', 1)[1].split('?', 1)[0]
                if target.startswith('/static/'):
                    file = ROOT / target.lstrip('/')
                    data = file.read_bytes()
                    if file.name == 'prep_next_day.actions.js':
                        data = data.split(b'// Initialize edit mode UI and load current tab (lazy loading)')[0]
                    if file.name == 'worker_load_monitor.js':
                        data = data.split(b"document.addEventListener('DOMContentLoaded'")[0]
                    route.fulfill(body=data, content_type=mimetypes.guess_type(str(file))[0] or 'application/octet-stream')
                else:
                    route.fulfill(body=html, content_type='text/html')
            page.route('http://radimo.test/**', serve)
            page.goto('http://radimo.test' + path)
            return page
        yield open_page
        browser.close()


def save_preview(page, name):
    destination = os.environ.get('RADIMO_UI_SCREENSHOTS')
    if destination:
        folder = Path(destination); folder.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(folder / (name + '.png')))


def seed_schedule(page, tab, count=35):
    page.evaluate('''({tab,count}) => {
        tableFilters[tab] = {modality:'',skill:'',hideZero:false};
        entriesData[tab] = Array.from({length:count}, (_,i) => ({worker:`Synthetic ${String(i).padStart(2,'0')} (T${i})`,
          tableShiftsArray:[{start_time:'08:00',end_time:'16:00',task:'Dienst',modifier:1,training:true,
            modalities:Object.fromEntries(MODALITIES.map(m=>[m,{row_index:i,modifier:1,skills:Object.fromEntries(SKILLS.map(s=>[s,0]))}]))}]}));
        renderTableHeader(tab); renderTable(tab);
    }''', {'tab': tab, 'count': count})


@pytest.mark.parametrize('scope,key', [
    *[('modality', key) for key in ('ct', 'mr', 'xray')],
    *[('skill', key) for key in ('aou', 'cvt', 'mdh', 'gyn', 'notfall', 'privat', 'kinder')],
])
def test_live_watermark_matches_selection(page, scope, key):
    p = page(('/?modality=' if scope == 'modality' else '/by-skill?skill=') + key)
    selected = p.locator('.header-selector [aria-current="page"]')
    assert selected.get_attribute('data-' + scope) == key
    expected = selected.inner_text().strip().upper()
    for width, height in [(1366, 768), (1920, 1080), (3840, 1600)]:
        p.set_viewport_size({'width': width, 'height': height})
        image = p.locator('body').evaluate('el => getComputedStyle(el).backgroundImage')
        assert image.startswith('url("data:image/svg+xml')
        tile = ElementTree.fromstring(unquote(image.split(',', 1)[1].removesuffix('")')))
        assert tile.get('width') == tile.get('height') == '100%'
        assert p.evaluate("getComputedStyle(document.documentElement).backgroundColor") == 'rgba(0, 0, 0, 0)'
        assert p.evaluate("getComputedStyle(document.body).backgroundSize") == '100% 100%'
        labels = tile.findall('.//{http://www.w3.org/2000/svg}text')
        assert labels and all(label.text == expected for label in labels)


@pytest.mark.parametrize('path,chooser,direct', [
    ('/?modality=ct', '#skill-btn-cvt', '#skill-btn-mdh'),
    ('/by-skill?skill=cvt', '#mod-btn-ct', '#mod-btn-mr'),
])
def test_only_strict_buttons_that_open_a_dialog_have_an_arrow(page, monkeypatch, path, chooser, direct):
    monkeypatch.setattr('routes.is_strict_button_visible', lambda skill, mod: True)
    monkeypatch.setattr('routes.is_strict_manual_select_enabled', lambda skill, mod: (skill, mod) == ('cvt', 'ct'))
    p = page(path)
    manual = p.locator(chooser + ' + button')
    automatic = p.locator(direct + ' + button')
    arrow = "el => parseFloat(getComputedStyle(el, '::after').borderTopWidth)"
    assert manual.evaluate(arrow) > 0
    assert automatic.evaluate(arrow) == 0
    manual.click()
    assert p.locator('#workerSelectModal').is_visible()


@pytest.mark.parametrize('width,height', [(1366, 768), (1920, 1080)])
def test_two_shifts_and_save_fit_in_one_desktop_view(page, width, height):
    p = page('/prep-tomorrow')
    p.set_viewport_size({'width': width, 'height': height})
    seed_schedule(p, 'tomorrow', 1)
    p.evaluate('''() => {
        const shifts = entriesData.tomorrow[0].tableShiftsArray;
        shifts.push({...shifts[0], start_time: '16:00', end_time: '18:00'});
        openEditModal('tomorrow', 0);
    }''')
    grids = p.locator('#modal-content .worker-skill-table:visible')
    assert grids.count() == 2
    left, right = [grid.bounding_box() for grid in grids.all()]
    assert left['x'] + left['width'] <= right['x']
    assert abs(left['y'] - right['y']) < 2
    save = p.locator('#modal-save-button').bounding_box()
    assert right['y'] + right['height'] <= save['y']
    assert save['y'] + save['height'] <= height
    assert p.locator('#modal-content').evaluate('el => el.scrollHeight <= el.clientHeight + 1')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')


@pytest.mark.parametrize('path', ['/prep-today', '/prep-tomorrow', '/worker-load'])
def test_administration_menu_is_above_page_content(page, path):
    p = page(path)
    p.locator('.system-menu summary').click()
    save_preview(p, 'menu-' + path.strip('/'))
    links = p.locator('.system-menu__panel a')
    for i in range(links.count()):
        assert links.nth(i).evaluate('''el => {const r=el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}''')


def test_log_page_has_one_sysadmin_sign_out_action(page):
    p = page('/admin/logs', sysadmin=True)
    buttons = p.locator('button', has_text='Sysadmin abmelden')
    assert buttons.count() == 1
    assert buttons.is_visible()
    assert buttons.evaluate('el => el.form.method') == 'post'
    assert buttons.evaluate('el => new URL(el.form.action).pathname') == '/sysadmin/logout'


def test_compact_workload_has_one_table_row_per_worker(page):
    p = page('/worker-load')
    p.evaluate('''() => {workersData = ['Anna','Berta','Clara'].map((name,i)=>({name,canonical_id:name,
      hours_worked_now:8,global_weight:10+i,balance_weight:10+i,weight_per_hour:1.25}));
      document.body.classList.add('mode-simple'); renderGlobalTable();}''')
    save_preview(p, 'workload-compact')
    rows = p.locator('#tbody-global tr.worker-row')
    assert rows.count() == 3
    boxes = [rows.nth(i).bounding_box() for i in range(3)]
    assert all(rows.nth(i).evaluate('el=>getComputedStyle(el).display') == 'table-row' for i in range(3))
    assert all(boxes[i+1]['y'] >= boxes[i]['y'] + boxes[i]['height'] - 1 for i in range(2))


@pytest.mark.parametrize('tab,path', [('today','/prep-today'), ('tomorrow','/prep-tomorrow')])
def test_schedule_shows_full_table_and_compact_accessible_actions(page, tab, path):
    p = page(path)
    seed_schedule(p, tab)
    save_preview(p, 'schedule-' + tab)
    table = p.locator(f'#edit-table-{tab}')
    wrapper = table.locator('..')
    assert table.locator('tbody tr').count() == 35
    assert wrapper.evaluate('el=>el.scrollHeight <= el.clientHeight+1')
    assert wrapper.evaluate('el=>getComputedStyle(el).maxHeight') == 'none'
    actions = table.locator('tbody .action-cell').first
    buttons = actions.locator('button')
    assert buttons.count() == 2
    assert buttons.nth(0).get_attribute('aria-label') == 'Bearbeiten'
    assert buttons.nth(1).get_attribute('aria-label') == 'Alle Einträge löschen'
    assert actions.bounding_box()['width'] < 85
    assert actions.evaluate('el=>getComputedStyle(el).position') == 'sticky'
    assert buttons.nth(0).inner_text().strip() == ''
    p.evaluate("() => {window.actionCalls=[]; openEditModal=(...args)=>actionCalls.push(['edit',...args]); deleteWorkerEntries=(...args)=>actionCalls.push(['delete',...args]);}")
    buttons.nth(0).click(); buttons.nth(1).click()
    assert p.evaluate('actionCalls') == [['edit',tab,0],['delete',tab,0]]
    table.locator('tbody tr').last.scroll_into_view_if_needed()
    assert table.locator('tbody tr').last.is_visible()


@pytest.mark.parametrize('tab,path', [('today','/prep-today'), ('tomorrow','/prep-tomorrow')])
def test_shift_count_sits_below_worker_name_and_excludes_breaks(page, tab, path):
    p = page(path)
    seed_schedule(p, tab, 2)
    p.evaluate('''tab => {
        RadimoI18n.setLanguage('de');
        const [multiple, single] = entriesData[tab];
        const shift = multiple.tableShiftsArray[0];
        const pause = {...shift, start_time:'12:00', end_time:'12:30', is_gap_entry:true};
        multiple.tableShiftsArray.push(
          {...shift, start_time:'16:00', end_time:'18:00'},
          {...shift, start_time:'18:00', end_time:'20:00'}, pause);
        single.tableShiftsArray.push(pause);
        renderTable(tab);
    }''', tab)
    table = p.locator(f'#edit-table-{tab}')
    badge = table.locator('.worker-shift-count')
    assert badge.count() == 1
    assert badge.inner_text() == '3 Dienste'
    name = badge.locator('..').locator('.worker-name').bounding_box()
    assert badge.bounding_box()['y'] >= name['y'] + name['height'] - 1


@pytest.mark.parametrize('tab,path', [('today','/prep-today'), ('tomorrow','/prep-tomorrow')])
def test_hover_highlights_full_shift_row_with_shared_worker_cells(page, tab, path):
    p = page(path)
    seed_schedule(p, tab, 2)
    p.evaluate('''tab => {
        for (const worker of entriesData[tab]) {
            const shifts = worker.tableShiftsArray;
            shifts[0].modalities.ct.skills.aou = 1;
            shifts.push({...shifts[0], start_time:'16:00', end_time:'18:00'});
        }
        renderTable(tab);
    }''', tab)
    rows = p.locator(f'#edit-table-{tab} tbody tr')
    color = 'el => getComputedStyle(el).backgroundColor'
    padding = rows.first.locator('td').evaluate_all('''cells => cells.map(cell => {
        const style = getComputedStyle(cell);
        return [style.paddingTop, style.paddingBottom, style.paddingLeft, style.paddingRight];
    })''')
    assert all(cell[:2] == ['1px', '1px'] for cell in padding)
    assert all(cell[2:] == ['2px', '2px'] for cell in padding[:3])
    next_worker = rows.nth(2).locator('td').first
    original_color = next_worker.evaluate(color)
    rows.nth(1).locator('.skill-val-1').hover()

    colors = rows.nth(1).locator('td').evaluate_all(f'cells => cells.map({color})')
    assert len(set(colors)) == 1
    assert rows.first.locator('td').first.evaluate(color) == colors[0]
    assert rows.first.locator('.action-cell').evaluate(color) == colors[0]
    assert rows.first.locator('.shift-col').evaluate(color) != colors[0]
    assert next_worker.evaluate(color) == original_color

    rows.first.locator('.worker-name').hover()
    for row in (rows.first, rows.nth(1)):
        assert set(row.locator('td').evaluate_all(f'cells => cells.map({color})')) == {colors[0]}
    assert next_worker.evaluate(color) == original_color
    assert rows.nth(3).locator('.skill-val-1').locator('..').evaluate(color) != colors[0]


@pytest.mark.parametrize('tab,path', [('today','/prep-today'), ('tomorrow','/prep-tomorrow')])
def test_coverage_warns_only_for_existing_assignment_buttons(page, tab, path):
    p = page(path)
    seed_schedule(p, tab, 1)
    groups = p.locator(f'#coverage-gaps-{tab} .prep-coverage__group')
    assert groups.count() == 3
    xray = groups.filter(has_text='X-RAY')
    assert 'notfall' in xray.inner_text()
    assert all(skill not in xray.inner_text() for skill in ('aou','gyn','privat'))
    p.evaluate('''tab => {
      MODALITY_SETTINGS.ct.hidden_skills=['gyn'];
      SKILL_SETTINGS.privat={valid_modalities:['ct']};
      SKILL_SETTINGS.aou={hidden_modalities:['mr']};
      entriesData[tab][0].tableShiftsArray[0].modalities.xray.skills.notfall='w';
      renderCoverageGaps(tab);
    }''', tab)
    assert groups.filter(has_text='X-RAY').count() == 0
    assert 'gyn' not in groups.filter(has_text='CT').inner_text()
    assert 'privat' not in groups.filter(has_text='MR').inner_text()
    assert 'aou' not in groups.filter(has_text='MR').inner_text()


def test_yaml_editor_is_separate_and_loads_only_after_expansion(page):
    p = page('/admin/settings', sysadmin=True)
    assert p.locator('#general-settings-form').count() == 1
    assert p.locator('#full-config-editor, input[name="sysadmin_password"], input[name="log_password"]').count() == 0
    p = page('/admin/settings/advanced', sysadmin=True)
    assert p.locator('#general-settings-form').count() == 0
    assert p.locator('#full-config-editor').count() == 1
    p.evaluate("() => {window.requests=[];window.fetch=async (url, options)=>{requests.push(url);return {ok:true,text:async()=> 'sysadmin_password: synthetic\\n'}};}")
    assert p.evaluate('requests.length') == 0
    p.locator('#advanced-config summary').click()
    p.wait_for_function('document.getElementById("full-config-editor").disabled === false')
    assert p.evaluate('requests') == ['/api/admin/files/download?target=config']
    assert p.locator('#save-full-config').is_disabled()
    p.locator('#advanced-config-ack').check()
    assert p.locator('#save-full-config').is_enabled()


@pytest.mark.parametrize('path', ['/prep-today', '/prep-tomorrow', '/worker-load'])
def test_unlocked_header_fits_narrow_viewport(page, path):
    p = page(path, sysadmin=True)
    p.set_viewport_size({'width': 768, 'height': 900})
    assert p.locator('button.app-header__session').inner_text() == 'Sysadmin abmelden'
    assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    controls = p.locator('.app-header__actions a, .app-header__actions button, .system-menu summary')
    for index in range(controls.count()):
        control = controls.nth(index)
        if control.is_visible():
            box = control.bounding_box()
            assert box['x'] >= 0 and box['x'] + box['width'] <= 768
            assert control.evaluate('''el=>{const r=el.getBoundingClientRect();
                return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}''')


@pytest.mark.parametrize('tab,path', [('today','/prep-today'), ('tomorrow','/prep-tomorrow')])
def test_headers_follow_page_and_horizontal_table_scrolling(page, tab, path):
    p = page(path)
    seed_schedule(p, tab)
    table = p.locator(f'#edit-table-{tab}')
    wrapper = table.locator('..')
    floating = p.locator(f'.prep-floating-header[data-table="edit-table-{tab}"]')
    assert not floating.is_visible()
    p.evaluate('window.scrollTo(0,600)')
    floating.wait_for(state='visible')
    assert 0 <= floating.bounding_box()['y'] <= 1
    assert floating.locator('thead tr').count() == 2
    save_preview(p, 'headers-scrolled-' + tab)
    wrapper.evaluate("el=>{el.style.maxWidth='400px';el.scrollLeft=100;}")
    p.wait_for_function('''tab=>{
      const wrapper=document.getElementById('edit-table-'+tab).parentElement;
      const header=document.querySelector('.prep-floating-header[data-table="edit-table-'+tab+'"]');
      return wrapper.scrollLeft > 0 && Math.abs(wrapper.scrollLeft-header.scrollLeft)<1;
    }''', arg=tab)
    for index in (0,1,-1):
        actual=table.locator('thead tr').first.locator('th').nth(index).bounding_box()
        copy=floating.locator('thead tr').first.locator('th').nth(index).bounding_box()
        assert abs(actual['x']-copy['x']) < 2
        assert abs(actual['width']-copy['width']) < 2
    wrapper.evaluate('el=>{el.scrollLeft=0}')
    p.wait_for_function("""tab => document.querySelector(`.prep-floating-header[data-table="edit-table-${tab}"]`).scrollLeft === 0""", arg=tab)
    previous=p.evaluate('tab=>sortState[tab].direction',tab)
    floating.locator('th.sortable.sort-asc, th.sortable.sort-desc').first.click()
    p.wait_for_function('''({tab,previous})=>sortState[tab].direction!==previous''', arg={'tab':tab,'previous':previous})
    p.evaluate('window.scrollTo(0,0)')
    floating.wait_for(state='hidden')


@pytest.mark.parametrize('mod_rules,skill_rules', [
    ({'valid_skills':['NOTFALL']}, {}),
    ({'valid_skills':['notfall'],'hidden_skills':['NOTFALL']}, {}),
    ({'valid_skills':['notfall']}, {'valid_modalities':['XRAY']}),
    ({'valid_skills':['notfall']}, {'hidden_modalities':['XRAY']}),
])
def test_coverage_visibility_matches_live_buttons_exactly(page,monkeypatch,mod_rules,skill_rules):
    from unittest.mock import patch
    import routes
    from app import app
    p=page('/prep-today')
    p.evaluate('''({mod,skill})=>{
        Object.assign(MODALITY_SETTINGS.xray,mod);
        SKILL_SETTINGS.notfall=skill;
    }''', {'mod':mod_rules,'skill':skill_rules})
    monkeypatch.setitem(routes.MODALITY_SETTINGS,'xray', {**routes.MODALITY_SETTINGS['xray'],**mod_rules})
    monkeypatch.setitem(routes.SKILL_SETTINGS,'notfall', {**routes.SKILL_SETTINGS['notfall'],**skill_rules})
    with patch.object(routes,'is_access_protection_enabled',return_value=False):
        response=app.test_client().get('/?modality=xray')
    assert response.status_code==200
    visible='id="skill-btn-notfall"' in response.get_data(as_text=True)
    assert p.evaluate("isCoverageButtonVisible('notfall','xray')") == visible


@pytest.mark.parametrize('tab,path', [('today','/prep-today'), ('tomorrow','/prep-tomorrow')])
def test_floating_header_cannot_reorder_worker_while_modal_is_open(page,tab,path):
    p=page(path)
    seed_schedule(p,tab)
    p.evaluate('() => {updatePrepOverlayTop(); window.scrollTo(0,600);}')
    floating=p.locator(f'.prep-floating-header[data-table="edit-table-{tab}"]')
    floating.wait_for(state='visible')
    p.evaluate('tab=>openEditModal(tab,15)',tab)
    assert p.locator('#edit-modal').is_visible()
    p.wait_for_function("getComputedStyle(document.getElementById('edit-modal')).top === '0px'")
    assert not floating.is_visible()
    expected=p.evaluate('editPlanDraft.worker')
    p.evaluate("tab=>{sortEntries(tab,'worker');sortEntries(tab,'worker');}",tab)
    assert p.evaluate('tab=>entriesData[tab][currentEditEntry.groupIdx].worker',tab)==expected
    p.evaluate('''async () => {window.confirm=()=>false; await deleteShiftFromModal(0);}''')
    assert p.evaluate('editPlanDraft.worker')==expected
    assert p.evaluate('editPlanDraft.shifts.length')==1
    p.evaluate('closeModal(true)')
    floating.wait_for(state='visible')
    p.evaluate("document.getElementById('break-popup').classList.add('show')")
    assert not floating.is_visible()
    p.evaluate("tab=>{sortEntries(tab,'worker');sortEntries(tab,'worker');}",tab)
    assert p.evaluate('tab=>entriesData[tab][0].worker',tab).startswith('Synthetic 00')
    p.evaluate("document.getElementById('break-popup').classList.remove('show')")
    floating.wait_for(state='visible')
    p.evaluate("tab=>{sortEntries(tab,'worker');sortEntries(tab,'worker');}",tab)
    assert p.evaluate('tab=>entriesData[tab][0].worker',tab).startswith('Synthetic 34')


@pytest.mark.parametrize('tab,path', [('today','/prep-today'), ('tomorrow','/prep-tomorrow')])
def test_dialog_masks_body_controls_when_opened_immediately_after_scroll(page,tab,path):
    p=page(path)
    seed_schedule(p,tab)
    top=p.evaluate('''tab=>{
      window.scrollTo(0,0); updatePrepOverlayTop();
      window.scrollTo(0,600); openEditModal(tab,15);
      return getComputedStyle(document.getElementById('edit-modal')).top;
    }''',tab)
    assert top=='0px'
    hit_tests=p.locator(f'#edit-table-{tab} tbody .row-action').evaluate_all('''buttons=>{
      const visible=buttons.filter(button=>{const r=button.getBoundingClientRect();
        return r.top+r.height/2>=0 && r.top+r.height/2<innerHeight;});
      return {checked:visible.length,exposed:visible.filter(button=>{const r=button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}).length};
    }''')
    assert hit_tests['checked']>0
    assert hit_tests['exposed']==0


@pytest.mark.parametrize('tab,path', [('today','/prep-today'), ('tomorrow','/prep-tomorrow')])
def test_header_resynchronizes_after_modal_resize_and_cancel(page,tab,path):
    p=page(path)
    seed_schedule(p,tab)
    table=p.locator(f'#edit-table-{tab}')
    wrapper=table.locator('..')
    wrapper.evaluate("el=>{el.style.maxWidth='400px';el.scrollLeft=100;}")
    p.evaluate('window.scrollTo(0,600)')
    floating=p.locator(f'.prep-floating-header[data-table="edit-table-{tab}"]')
    floating.wait_for(state='visible')
    p.evaluate('tab=>openEditModal(tab,15)',tab)
    floating.wait_for(state='hidden')
    p.set_viewport_size({'width':900,'height':900})
    p.evaluate('closeModal(true)')
    floating.wait_for(state='visible')
    p.wait_for_function('''tab=>{
      const source=document.getElementById('edit-table-'+tab).parentElement;
      const clone=document.querySelector('.prep-floating-header[data-table="edit-table-'+tab+'"]');
      return source.scrollLeft>0 && source.scrollLeft===clone.scrollLeft;
    }''',arg=tab)
    first=table.locator('thead th').first.bounding_box()
    cloned=floating.locator('thead th').first.bounding_box()
    assert abs(first['x']-cloned['x'])<2


@pytest.mark.parametrize('tab,path', [('today', '/prep-today'), ('tomorrow', '/prep-tomorrow')])
def test_quick_edit_draft_matches_save_after_filter_and_sort(page, tab, path):
    p = page(path)
    seed_schedule(p, tab, 2)
    p.evaluate('tab => toggleEditMode(tab)', tab)
    cell = p.locator(f'input[data-tab="{tab}"][data-mod="ct"][data-row="0"][data-skill="aou"]')
    cell.press('Tab')
    assert p.evaluate('tab => getPendingChangeCount(tab)', tab) == 0
    cell.fill('1')
    cell.press('Enter')
    p.evaluate('''tab => {
        entriesData[tab].reverse();
        tableFilters[tab] = {modality:'ct', hideZero:true};
        renderTable(tab);
    }''', tab)
    assert cell.input_value(timeout=2500) == '1'
    modifier = p.locator(f'.grid-mod-input[data-tab="{tab}"][data-gidx="1"]')
    for raw, expected in [('1,5', '1.5'), ('1,25', '1.25'), ('1', '1')]:
        modifier.fill(raw)
        modifier.press('Tab')
        assert modifier.input_value() == expected
        assert p.evaluate('tab => getPendingChangeCount(tab)', tab) == (1 if raw == '1' else 2)
    cell.fill('0')
    cell.press('Enter')
    assert p.evaluate('tab => getPendingChangeCount(tab)', tab) == 0
    cell.fill('1')
    cell.press('Enter')
    saved = p.evaluate('''async tab => {
        const requests = [];
        postJsonWithSnapshot = async (_, url, body) => {requests.push(body); return {};};
        loadData = async () => {};
        await saveInlineChanges(tab);
        return requests;
    }''', tab)
    assert len(saved) == 1
    assert saved[0]['verify_ppl'] == 'Synthetic 00 (T0)'
    assert saved[0]['updates'] == {'aou': 1}


def test_workload_sorts_visible_totals_and_filters_exact_cell(page):
    p = page('/worker-load')
    result = p.evaluate('''() => {
        SKILL_MODALITY_WEIGHTS.ct = {aou: 2};
        SKILL_MODALITY_WEIGHTS.mr = {aou: 2};
        workersData = [[5,10],[6,0],[0,9]].map(([ct,mr]) => ({
            modalities:{ct:{assignment_total:ct+1,skill_counts:{aou:ct,gyn:1}},
                        mr:{assignment_total:mr,skill_counts:{aou:mr}}},
            skills:{aou:ct+mr}
        }));
        filters.modality = 'ct';
        filters.skill = 'aou';
        return ['advancedCount','advancedWeight'].map(mode =>
            sortWorkers(getFilteredWorkers(), mode).map(w => getCellCount(w,'ct','aou')));
    }''')
    assert result == [[6, 5], [6, 5]]


def test_new_modality_inherits_modifier_and_successful_edits_survive_partial_save(page):
    p = page('/prep-today')
    seed_schedule(p, 'today', 2)
    result = p.evaluate('''async () => {
        delete entriesData.today[0].tableShiftsArray[0].modalities.ct;
        await toggleEditMode('today');
        onInlineSkillChange('today', 'ct', -1, 'aou', 1, 0, 0);
        onInlineShiftModifierChange('today', 0, 0, 1.5);
        onInlineSkillChange('today', 'mr', 0, 'gyn', 1, 0, 0);
        onInlineSkillChange('today', 'mr', 1, 'gyn', 1, 1, 0);
        let plan;
        postJsonWithSnapshot = async (_, url, body) => {
            if (body.row_index === 1) throw Error('failed');
            if (body.shifts) plan = body;
            return {};
        };
        await saveInlineChanges('today');
        renderTable('today');
        return [plan.modalities, plan.shifts[0].modifier, getPendingChangeCount('today')];
    }''')
    assert result == [['ct'], 1.5, 1]
    assert p.locator('input[data-tab="today"][data-mod="mr"][data-row="0"][data-skill="gyn"]').input_value() == '1'


def test_shift_help_follows_language_in_all_shift_forms(page):
    p = page('/prep-today')
    seed_schedule(p, 'today', 1)
    p.evaluate("openEditModal('today', 0)")
    labels = p.locator('.shift-field-label')
    assert labels.count() == 8
    for language, words in [('de', ['Aufgabe', 'Arbeitslast', 'Dienstzeit', 'ausgeschlossen']),
                            ('en', ['task', 'workload', 'shift hours', 'excludes'])]:
        p.evaluate('lang => RadimoI18n.setLanguage(lang)', language)
        titles = labels.evaluate_all('labels => labels.map(label => label.title)')
        assert all(word in title for word, title in zip(words * 2, titles))
        assert p.locator('#edit-shift-0-training').evaluate('el => el.parentElement.title') == titles[3]
    p.evaluate("openAddWorkerModal('today')")
    p.evaluate("RadimoI18n.setLanguage('de')")
    assert labels.count() == 4
    assert 'ausgeschlossen' in labels.last.get_attribute('title')


@pytest.mark.parametrize('tab,path', [('today', '/prep-today'), ('tomorrow', '/prep-tomorrow')])
def test_last_shift_delete_opens_replacement_inside_same_popup(page, tab, path):
    p = page(path)
    seed_schedule(p, tab, 1)
    p.evaluate('''tab => {
        window.confirm = () => true;
        window.saved = [];
        postJsonWithSnapshot = async (_, url, body) => { saved.push(body); return {}; };
        loadData = async () => {};
        fetchTaskPreview = async () => ({
            task:'Dienst', row_type:'shift', start_time:'10:00', end_time:'18:00',
            modifier:1, training:true, counts_for_hours:true, skills_by_modality:{ct:{aou:1}}
        });
        const shifts = entriesData[tab][0].tableShiftsArray;
        shifts.push({...shifts[0], start_time:'16:00', end_time:'18:00'});
        openEditModal(tab, 0);
    }''', tab)
    modal = p.locator('#edit-modal.show')
    delete = modal.locator('button[onclick^="deleteShiftFromModal"]')
    delete.last.click()
    assert modal.locator('.edit-modal-add-shift[open]').count() == 0
    delete.first.click()
    assert modal.locator('.edit-empty-plan').is_visible()
    empty_slot = modal.locator('.edit-modal-add-shift').bounding_box()
    assert empty_slot['x'] + empty_slot['width'] < p.viewport_size['width'] / 2
    assert modal.locator('#modal-add-task').is_visible()
    assert p.evaluate('document.activeElement.id') == 'modal-add-task'
    modal.locator('#modal-add-submit').click(timeout=3000)
    assert modal.locator('.edit-shift-card').count() == 1
    assert modal.locator('.edit-empty-plan').count() == 0
    assert p.evaluate('saved') == []
    modal.locator('#modal-save-button').click()
    saved = p.evaluate('saved')
    assert len(saved) == 1
    assert saved[0]['worker'] == 'Synthetic 00 (T0)'
    assert [s['start_time'] for s in saved[0]['shifts']] == ['10:00']


@pytest.mark.parametrize('path', ['/?modality=ct', '/by-skill?skill=gyn'])
def test_live_history_columns_align_with_longer_worker_codes(page, path):
    p = page(path)
    p.evaluate('''() => {
        const people = ['Dr. Olivia Brandt (OB22)', 'Gynarzt (GYNDOC)', 'Kinderarzt (KDOC)'];
        localStorage.setItem('radimo.live.history', JSON.stringify(people.map(person => ({
            createdAt:Date.now(), time:'13:01', context:'Gyn · CT', person, abbreviation:LiveHistory.abbreviationOf(person)
        }))));
        LiveHistory.render();
    }''')
    for width in (1366, 1920, 3440):
        p.set_viewport_size({'width': width, 'height': 900})
        columns = p.locator('.live-history__row').evaluate_all('''rows => rows.map(row =>
            Array.from(row.children, cell => {
                const rect = cell.getBoundingClientRect();
                return [rect.x, rect.width];
            }))''')
        assert len(columns) == 3
        assert columns[0] == columns[1] == columns[2]
        assert p.locator('.live-history__copy').evaluate_all(
            'buttons => buttons.every(button => button.scrollWidth <= button.clientWidth)')


@pytest.mark.parametrize('width,height', [(1366, 768), (1920, 1080), (3440, 1440)])
def test_shift_editor_stays_in_place_while_adding_and_removing_a_shift(page, width, height):
    p = page('/prep-today')
    p.set_viewport_size({'width': width, 'height': height})
    seed_schedule(p, 'today', 1)
    p.evaluate('''() => {
        window.confirm = () => true;
        fetchTaskPreview = async () => ({
            task:'Dienst', row_type:'shift', start_time:'16:00', end_time:'18:00',
            modifier:1, training:true, counts_for_hours:true, skills_by_modality:{ct:{aou:1}}
        });
        openEditModal('today', 0);
    }''')
    popup = p.locator('#edit-modal .modal')
    first = popup.locator('#edit-shift-0-task')
    initial = popup.bounding_box()
    task = first.bounding_box()
    assert initial['width'] == pytest.approx(min(1480, width * .96), abs=1)
    popup.locator('.edit-modal-add-shift summary').click()
    assert popup.bounding_box() == initial
    assert first.bounding_box() == task
    assert popup.locator('#modal-add-task').bounding_box()['x'] > width / 2
    popup.locator('#modal-add-submit').click(timeout=3000)
    assert popup.locator('.edit-shift-card').count() == 2
    assert popup.bounding_box() == initial
    assert first.bounding_box() == task
    cards = popup.locator('.edit-shift-card')
    add = popup.locator('.edit-modal-add-shift')
    left, right = [card.bounding_box() for card in cards.all()]
    slot = add.bounding_box()
    assert slot['x'] == left['x']
    assert slot['width'] == left['width']
    assert slot['y'] >= left['y'] + left['height']
    add.locator('summary').click()
    assert add.bounding_box()['width'] == pytest.approx(left['width'], abs=10)
    popup.locator('#modal-add-start').fill('18:00')
    popup.locator('#modal-add-end').fill('20:00')
    popup.locator('#modal-add-submit').click()
    assert cards.count() == 3
    third = cards.last.bounding_box()
    assert add.bounding_box()['y'] == third['y']
    assert add.bounding_box()['x'] == pytest.approx(right['x'], abs=10)
    assert add.bounding_box()['width'] == pytest.approx(third['width'], abs=1)
    remove = popup.locator('button[onclick^="deleteShiftFromModal"]')
    remove.last.click()
    remove.last.click()
    assert popup.bounding_box() == initial
    assert first.bounding_box() == task


@pytest.mark.parametrize('path,tab', [('/prep-today', 'today'), ('/prep-tomorrow', 'tomorrow')])
def test_add_worker_picker_stays_under_input_and_scrolls_full_roster(page, path, tab):
    p = page(path)
    p.set_viewport_size({'width': 1366, 'height': 768})
    p.evaluate('''() => {
        const roster = document.getElementById('worker-list-datalist');
        roster.replaceChildren(...Array.from({length:80}, (_, i) =>
            new Option('', 'Example, Person ' + i + ' (P' + i + ')')));
        window.lookups = [];
        fetchTaskPreview = async (_, body) => {
            lookups.push(body.worker);
            return {start_time:'08:00', end_time:'16:00', modifier:1, training:true,
                    counts_for_hours:true, skills_by_modality:{ct:{aou:1}}};
        };
    }''')
    p.evaluate('tab => openAddWorkerModal(tab)', tab)
    field = p.locator('#add-worker-name-input')
    menu = p.locator('#worker-options')
    options = menu.locator('[role=option]')
    field.click()
    assert options.count() == 80
    box, below = field.bounding_box(), menu.bounding_box()
    assert box['x'] == below['x'] and box['width'] == below['width']
    assert 0 <= below['y'] - box['y'] - box['height'] <= 4
    menu.hover()
    p.mouse.wheel(0, 5000)
    p.wait_for_function('document.getElementById("worker-options").scrollTop > 0')
    assert p.locator('#modal-content').evaluate('el => el.scrollTop') == 0
    options.last.click()
    assert field.input_value() == 'Example, Person 79 (P79)'
    assert menu.is_hidden()
    field.click()
    assert options.count() == 80
    field.press('Escape')
    assert menu.is_hidden() and field.is_visible()
    field.fill('p36')
    assert options.count() == 1
    field.press('ArrowDown')
    field.press('Enter')
    assert field.input_value() == 'Example, Person 36 (P36)'
    assert p.evaluate('lookups') == ['Example, Person 79 (P79)', 'Example, Person 36 (P36)']
    field.fill('New Person (NEW)')
    assert menu.is_hidden()
    field.press('Tab')
    assert p.evaluate('lookups.at(-1)') == 'New Person (NEW)'
