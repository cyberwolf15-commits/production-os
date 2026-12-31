import asyncio, pathlib, json
from playwright.async_api import async_playwright
TEST = pathlib.Path(__file__).parent
FAKE = (TEST/'sample.js').read_text() + (TEST/'fakefs3.js').read_text()
async def mkpage(ctx, errs, tag):
    page = await ctx.new_page()
    page.on('pageerror', lambda e: errs.append(f'{tag}: {e}'))
    page.on('console', lambda m: errs.append(f'{tag} console: {m.text}') if m.type=='error' else None)
    async def route(r):
        u=r.request.url
        if 'gstatic.com/firebasejs' in u:
            await r.fulfill(body=FAKE if 'app-compat' in u else '', content_type='application/javascript')
        elif u.startswith('http://127.0.0.1'): await r.continue_()
        else: await r.fulfill(body='{}', status=200)
    await page.route('**/*', route)
    return page
async def main():
  async with async_playwright() as pw:
    b = await pw.chromium.launch(args=['--no-sandbox'])
    ctx = await b.new_context(viewport={'width':1440,'height':900})
    errs=[]; R={}
    A = await mkpage(ctx, errs, 'A')
    await A.goto('http://127.0.0.1:8765/v3/'); await A.wait_for_timeout(1500)
    R['migrated'] = await A.evaluate("(() => { const db = __fakeDb.load(); return { meta: !!db.v3_meta, keys: (db.v3_meta||{}).keys && db.v3_meta.keys.length, projects: db.v3_projects && db.v3_projects.v.length, mainProjects: db.main_state.projects.length, status: cloud.status }; })()")
    # NL
    R['nl'] = await A.evaluate("(() => { const r = parseNatural('завтра в 15:00 созвон с Арамом по Nor Avan'); return [r.kind, r.date === addDaysIso(todayIso(),1), r.time, r.clientId, r.projectId, r.title]; })()")
    R['nl2'] = await A.evaluate("[parseNatural('расход 15000 аренда света'), parseNatural('в пятницу смонтировать тизер'), parseNatural('25 января съёмка в 10')].map(r => [r.kind, r.amount, r.date, r.time, r.title])")
    await A.evaluate("nlCommit('завтра в 15:00 созвон с Арамом по Nor Avan'); nlCommit('в пятницу отправить смету Араму')")
    await A.wait_for_timeout(1200)
    B = await mkpage(ctx, errs, 'B')
    await B.set_viewport_size({'width':390,'height':844})
    await B.goto('http://127.0.0.1:8765/v3/'); await B.wait_for_timeout(1500)
    R['B_sees'] = await B.evaluate("[data.events.some(e => e.title.includes('Созвон') || e.title.includes('созвон')), (data.plannedTasks||[]).length]")
    # conflict: same key edited on both before sync
    await A.evaluate("__fakeTxDelay = 300; data.tasks[1].done = true; saveData();")
    await B.evaluate("__fakeTxDelay = 0; data.tasks.push({id:'tB', title:'Задача с телефона', done:false}); saveData();")
    await A.wait_for_timeout(2500)
    R['merge'] = await A.evaluate("JSON.stringify(data.tasks.map(t=>[t.id,t.done]))") + ' | ' + await B.evaluate("JSON.stringify(data.tasks.map(t=>[t.id,t.done]))")
    R['cloudTasks'] = await A.evaluate("JSON.stringify(__fakeDb.load().v3_tasks.v.map(t=>[t.id,t.done]))")
    # bot writes to main_state
    await A.evaluate("__fakeTxDelay = 0; const db=__fakeDb.load(); const m=db.main_state; m.inbox=[{id:'in_bot1', text:'Из Telegram', source:'telegram'}, ...(m.inbox||[])]; m._writeId='bot1'; __fakeDb.setDoc('main_state', m);")
    await A.wait_for_timeout(1500)
    R['botImport'] = await A.evaluate("data.inbox.some(i => i.id==='in_bot1')")
    await A.wait_for_timeout(4000)
    R['botInB'] = await B.evaluate("data.inbox.some(i => i.id==='in_bot1')")
    R['mirror'] = await A.evaluate("(() => { const m = __fakeDb.load().main_state; return [m._mirrorOf, m.inbox.filter(i=>i.id==='in_bot1').length, (m.plannedTasks||[]).length]; })()")
    # undo
    await A.evaluate("deleteProject('p2')"); await A.wait_for_timeout(200)
    R['undoVisible'] = await A.evaluate("document.getElementById('undoToast') && document.getElementById('undoToast').classList.contains('show')")
    await A.screenshot(path='v3-d-undo.png')
    await A.evaluate("runUndo()"); await A.wait_for_timeout(300)
    R['undone'] = await A.evaluate("data.projects.some(p=>p.id==='p2')")
    # backups
    R['backup'] = await A.evaluate("Object.keys(__fakeDb.load()).filter(k=>k.startsWith('v3bak_'))")
    # day plan & focus
    R['plan'] = await A.evaluate("Object.entries(buildDayPlan()).slice(0,6).map(([h,v])=>h+' '+v.text)")
    R['focus'] = await A.evaluate("(() => { ui.timerProjectId='p1'; const r = focusReclassify({apps:{'Adobe Premiere Pro 2025 - wedding':3000,'Дневник · Production OS':1200,'YouTube - Firefox':600,'Visual Studio Code':300}, currentApp:'Production OS', workSec:4500, distractSec:600}); return [r.workSec, r.neutralSec, r.distractSec, r.current]; })()")
    R['overdue'] = await A.evaluate("allTasksOverdueCount()")
    # morphdom: type in a field, re-render, value & focus kept
    await A.evaluate("setTab('alltasks')"); await A.wait_for_timeout(200)
    await A.fill('#at-add', 'в пятницу смонтировать тизер'); await A.evaluate("renderAll()"); 
    R['morph'] = await A.evaluate("[document.activeElement && document.activeElement.id, document.getElementById('at-add').value]")
    for t in ['dashboard','alltasks','today','settings','dev']:
        await A.evaluate(f"setTab('{t}')"); await A.wait_for_timeout(250); await A.screenshot(path=f'v3-d-{t}.png', full_page=True)
        await B.evaluate(f"setTab('{t}')"); await B.wait_for_timeout(250); await B.screenshot(path=f'v3-m-{t}.png')
    await B.evaluate("openQuickAdd()"); await B.fill('#nl-input','завтра в 15:00 созвон с Арамом по Nor Avan'); await B.wait_for_timeout(150); await B.screenshot(path='v3-m-smartadd.png')
    await B.evaluate("closeModal()")
    # askConfirm
    R['ask'] = await A.evaluate("(async () => { const p = askConfirm('Тест?', 'Да'); setTimeout(() => __askResolve(true), 50); return await p; })()")
    R['askClose'] = await A.evaluate("(async () => { const p = askConfirm('Тест?', 'Да'); setTimeout(() => closeModal(), 50); return await p; })()")
    # swipe on mobile today task
    await B.evaluate("setTab('dashboard')"); await B.wait_for_timeout(200)
    R['swipeBefore'] = await B.evaluate("data.tasks.find(t=>t.id==='t3').done")
    await B.evaluate("""(() => { const el = document.querySelector('[data-swipe-right*="t3"]'); const r = el.getBoundingClientRect(); const mk = (type, x) => { const t = new Touch({identifier:1, target: el, clientX: x, clientY: r.top+10}); el.dispatchEvent(new TouchEvent(type, {touches: type==='touchend'?[]:[t], changedTouches:[t], bubbles:true})); }; mk('touchstart', r.left+20); mk('touchmove', r.left+60); mk('touchmove', r.left+160); mk('touchend', r.left+160); })()""")
    await B.wait_for_timeout(300)
    R['swipeAfter'] = await B.evaluate("data.tasks.find(t=>t.id==='t3').done")
    R['errs'] = errs[:8]
    print(json.dumps(R, ensure_ascii=False, indent=1))
    await b.close()
asyncio.run(main())
