"""Check the real Schedule timer against its rendered time axis."""
from datetime import datetime
from pathlib import Path

import pytest

playwright = pytest.importorskip('playwright.sync_api')
ROOT = Path(__file__).resolve().parents[2]


def test_schedule_clock_tracks_time_and_responsive_name_column():
    with playwright.sync_playwright() as driver:
        browser = driver.chromium.launch()
        page = browser.new_page(viewport={"width": 1400, "height": 800})
        page.clock.install(time=datetime(2026, 11, 12, 10, 0, 0))
        page.set_content('<div id="timeline-grid" class="timeline-grid">'
                         '<div id="time-header"></div></div>')
        page.add_style_tag(path=str(ROOT / 'static/styles.css'))
        page.add_style_tag(content='.timeline-grid {--worker-col-width:clamp(250px,20vw,310px)}')
        for name in ('worker_name_utils.js', 'timeline.js', 'timeline_feed.js', 'timetable.js'):
            page.add_script_tag(path=str(ROOT / 'static/js' / name))
        page.evaluate("""() => {
            initTimetableConfig({modalities:{ct:{}},skillColumns:['aou'],
                dataByModality:{ct:[{PPL:'Synthetic',row_index:0,
                    start_time:'08:00',end_time:'16:00',aou:1}]}});
            buildTimeline();
        }""")

        def position():
            return page.evaluate("""() => {
                const axis=document.getElementById('time-header').getBoundingClientRect();
                const line=document.getElementById('current-time-line').getBoundingClientRect();
                return (line.x-axis.x)/axis.width;
            }""")

        assert position() == pytest.approx(4/14, abs=0.00003)
        before = position()
        page.clock.fast_forward(10000)
        assert position() - before == pytest.approx(10/(14*3600), abs=0.00003)
        page.set_viewport_size({"width": 900, "height": 800})
        assert position() == pytest.approx((4+10/3600)/14, abs=0.00003)
        page.clock.fast_forward(60000)
        assert position() == pytest.approx((4+70/3600)/14, abs=0.00003)
        page.clock.fast_forward(11*3600*1000)
        assert page.locator('#current-time-line').count() == 0
        browser.close()


def test_timetable_refresh_preserves_filters_and_marks_failed_refresh():
    with playwright.sync_playwright() as driver:
        browser = driver.chromium.launch()
        page = browser.new_page()
        page.clock.install(time=datetime(2026, 11, 12, 10, 0, 0))
        page.route('http://schedule.test/**', lambda route: route.fulfill(content_type='text/html', body=(
            '<span id="presentNowCount"></span><span id="scheduleFreshness"></span>'
            '<div id="timeline-grid"><div id="time-header"></div></div>')))
        page.goto('http://schedule.test/timetable')
        for name in ('worker_name_utils.js', 'timeline.js', 'timeline_feed.js', 'timetable.js'):
            page.add_script_tag(path=str(ROOT / 'static/js' / name))
        page.evaluate('''() => {
            const rows = ['One','Two'].map((PPL,i) => ({PPL,row_index:i,
                start_time:'08:00', end_time:'16:00', aou:1-i, gyn:i}));
            initTimetableConfig({modalities:{ct:{}},skillColumns:['aou','gyn'],
                skillSlugMap:{aou:'aou',gyn:'gyn'}, dataByModality:{ct:rows}});
            handleDomReady();
            filterBySkill('aou');
            togglePresentNow(true);
            window.fetch = async () => ({ok:true,json:async () => ({dataByModality:{
                ct:[...rows,{PPL:'One',row_index:2,start_time:'09:45',end_time:'10:30',row_type:'gap'}]
            }})});
        }''')
        count = page.locator('#presentNowCount')
        assert count.inner_text().startswith('1 ')
        page.clock.fast_forward(65000)
        assert count.inner_text().startswith('0 ')
        assert page.locator('#timeline-grid.only-present[data-filter="aou"]').count() == 1
        status = page.locator('#scheduleFreshness')
        previous = status.inner_text()
        page.evaluate('window.fetch = async () => ({ok:false})')
        page.clock.fast_forward(65000)
        assert status.inner_text() != previous
        assert status.inner_text().endswith(previous.split()[-1])
        browser.close()
