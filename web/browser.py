"""Browser tests against the real server. From the project root: npm --prefix web run build:test && npm start, then python3 web/browser.py"""
import json, os, sys
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'shots'); os.makedirs(OUT, exist_ok=True)
BASE = 'http://127.0.0.1:4599'; MAP = json.load(open(os.path.join(HERE, 'public', 'base-map.json'))); ID = {s['title']: s['id'] for s in reversed(MAP['shows'])}
fails = []
def ok(n, c, x=''):
    print(('PASS ' if c else 'FAIL ') + n, x)
    if not c: fails.append(n)
def ready(pg, url=BASE + '/'): pg.goto(url); pg.wait_for_selector('[data-ready]', timeout=20000)
def until(pg, js):                                   # wait_for_function needs eval, which the page's security policy blocks
    for _ in range(60):
        if pg.evaluate(js): return
        pg.wait_for_timeout(100)
def add(pg, q):
    pg.fill('#q', q); pg.locator('.hits button').first.click(); pg.click('text=Add favourite'); pg.wait_for_selector('text=Remove favourite')
SEL = 'section[aria-label="Selected show"]'
CONTRAST = '''()=>{const l=c=>{const v=c.match(/[\\d.]+/g).slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};const bg=e=>{for(;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;if(!/, 0\\)|transparent/.test(c))return c}return "rgb(255,255,255)"};return [...document.querySelectorAll("main p, main h2, main button, main label")].filter(e=>e.offsetParent&&!e.disabled).map(e=>{const a=l(getComputedStyle(e).color),b=l(bg(e));return [(Math.max(a,b)+.05)/(Math.min(a,b)+.05),e.className||e.localName]}).sort((a,b)=>a[0]-b[0])[0]}'''
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-proxy-server']); pg = b.new_page(viewport=dict(width=1280, height=800), device_scale_factor=1.5); logs = []
    pg.on('console', lambda m: m.type in ('error', 'warning') and logs.append(m.text)); pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)))
    ready(pg); ok('map draws under the strict security policy', not [l for l in logs if 'Content Security' in l or 'PAGEERROR' in l], logs[:3])
    at = lambda t, page=pg: page.evaluate('i=>galaxy.at(i)', ID[t])
    pg.fill('#q', 'monster'); pg.locator('.hits button:text-is("Monster")').click(); pg.wait_for_timeout(150); a = at('Monster'); pg.click('.whole'); pg.wait_for_timeout(100)
    ok('search centres the map on the show', abs(a['x'] - pg.evaluate('document.querySelector("canvas").clientWidth') / 2) < 2)
    for q, want in (('shippuden', 'Naruto'), ('brotherhood', 'Fullmetal Alchemist'), ('pokémon', 'Pokemon'), ('re zero', 'Re:ZERO'), ('shingeki', 'Attack on Titan'), ('bebop', 'Cowboy Bebop'), ('one piece', 'One Piece')):
        pg.fill('#q', q); pg.wait_for_timeout(120); t = pg.locator('.hits button').first.inner_text(); ok(f'searching "{q}" finds {want}', t.startswith(want), t.replace('\n', ' / '))
    pg.fill('#q', ''); star = MAP['shows'][1]; s = pg.evaluate('i=>galaxy.at(i)', star['id']); pg.mouse.click(s['x'], s['y']); pg.locator(SEL).wait_for(); ok('clicking a star selects a show at that spot', True, pg.locator(SEL + ' h2').inner_text())
    for q in ('attack on titan', 'haikyuu', 'monster'): add(pg, q)
    pg.wait_for_selector('text=Watch next'); recs = pg.locator('.next li'); pg.wait_for_timeout(300)
    ok('10 explained recommendations', recs.count() == 10 and all('Because you like' in t for t in recs.all_inner_texts()), recs.first.inner_text().replace('\n', ' / ')[:160])
    ok('every recommendation is described', all(len(t) > 25 for t in pg.locator('.next .about').all_inner_texts()) and pg.locator('.next .about').count() == 10)
    pg.wait_for_selector('.next .why:has-text("its fans also liked this")'); w = pg.locator('.next .why').all_inner_texts(); fan = sum('its fans also liked' in t for t in w); ok('most suggestions come from what fans also liked, and some are newer shows', 7 <= fan <= 9 and len(w) == 10, fan)
    ok('the page says where that comes from', 'up to 2025, in the User Animelist Dataset by Ramazan Turan (CC BY-NC 4.0)' in pg.locator('.credit').inner_text() and pg.locator('.credit a[href*="by-nc/4.0"]').count() == 1)
    leads = pg.evaluate('[...document.querySelectorAll(".next li .why")].map(p=>p.textContent.split(":")[0])'); ok('recommendations draw on several favourites', len(set(leads)) >= 2, sorted(set(leads)))
    hidden = [MAP['features'][i] for i in MAP['hidden']]; tags = {s['id']: s for s in MAP['shows']}
    text = ' '.join(pg.locator('.next li .why').all_inner_texts() + pg.locator('.themes').all_inner_texts()).lower(); ok('spoiler themes are never shown', not [h for h in hidden if h in text], hidden)
    con = pg.evaluate(CONTRAST)
    ok('all text is readable against its background (4.5 or more)', con[0] >= 4.5, con)
    pg.click('.whole') if pg.locator('.whole').is_visible() else None; pg.wait_for_timeout(100); x0 = at('Monster'); pg.mouse.move(400, 300); pg.mouse.down(); pg.mouse.move(500, 360, steps=5); pg.mouse.up(); x1 = at('Monster')
    ok('dragging moves the map with the pointer', abs(x1['x'] - x0['x'] - 100) < 1 and abs(x1['y'] - x0['y'] - 60) < 1); pg.click('.whole'); pg.wait_for_timeout(200)
    pg.evaluate('document.querySelector(".sheet").scrollTop=0'); pg.screenshot(path=OUT + '/galaxy.png')
    cdp = pg.context.new_cdp_session(pg); cdp.send('Performance.enable'); script = lambda: next(m['value'] for m in cdp.send('Performance.getMetrics')['metrics'] if m['name'] == 'ScriptDuration'); s0 = script()
    f = pg.evaluate('''()=>new Promise(r=>{const c=document.querySelector("canvas"),t=[];let n=0,l=performance.now();(function go(){c.dispatchEvent(new WheelEvent("wheel",{deltaY:n%40<20?-60:60,clientX:400,clientY:300,cancelable:true}));requestAnimationFrame(()=>{const k=performance.now();t.push(k-l);l=k;++n<90?go():r(t.slice(5).sort((a,b)=>a-b))})})()})'''); print(f'   frame time while zooming: median {f[len(f)//2]:.0f} ms, slowest 5% {f[int(len(f)*.95)]:.0f} ms (software rendering, no GPU); our own code: {(script() - s0) / 90 * 1000:.1f} ms a frame')
    st = []
    for _ in range(4): pg.click('text=Create share link'); pg.wait_for_timeout(400); st.append(pg.locator('.link').inner_text())
    ok('share links work, then the limit shows a clear message', st[0].startswith('http') and 'Too many' in st[3], st[3])
    o = b.new_page(); ready(o, st[0]); ok('opening a share link shows that map', o.locator('.own').count() == 3 and o.locator("text=Guest's map").count() == 1); ready(o, BASE + '/m/' + 'A' * 22); ok('expired link explains itself', o.locator('text=expired or was deleted').count() == 1); o.close()
    ok('the test handle is only in test builds', os.environ.get('SOLO') is None or 'galaxy=' not in open(os.environ['SOLO']).read())
    # ---- lists, filters, friends, covers and the extension
    XML = '<myanimelist>' + ''.join(f'<anime><series_animedb_id>{m}</series_animedb_id><series_title><![CDATA[{t}]]></series_title><my_score>{n}</my_score><my_status>{st}</my_status></anime>' for m, t, n, st in ((19, 'Monster', 10, 'Completed'), (38524, 'Shingeki no Kyojin Season 3 Part 2', 9, 'Completed'), (1535, 'Death Note', 8, 'Completed'), (20, 'Naruto', 5, 'Dropped'), (21, 'One Piece', 0, 'Plan to Watch'), (999999, 'Not A Real Show', 7, 'Completed'))) + '</myanimelist>'
    import gzip
    n = b.new_page(viewport=dict(width=1280, height=900), device_scale_factor=1.5); nl = []; n.on('pageerror', lambda e: nl.append(str(e))); n.on('console', lambda m: 'Content Security' in m.text and nl.append(m.text)); ready(n); n.click('#bring > summary')
    n.set_input_files('#mal', dict(name='list.xml.gz', mimeType='application/gzip', buffer=gzip.compress(XML.encode()))); n.wait_for_selector('text=Found 4'); own = n.locator('.own').all_inner_texts()
    ok('a MyAnimeList export brings favourites, best first, and folds seasons', own == ['Monster', 'Attack on Titan', 'Death Note', 'Naruto'] and '1 not on this chart' in n.locator('#bring').inner_text(), own)
    n.set_input_files('#mal', dict(name='photo.xml', mimeType='text/xml', buffer=b'<html>no</html>')); n.wait_for_selector("text=isn't a MyAnimeList export"); n.fill('#titles', 'Haikyuu!! 9/10\nFrieren\nqqqq'); n.click('text=Add these'); n.wait_for_selector('text=Found 2'); ok('pasted titles join them, and a wrong file explains itself', n.locator('.own').count() == 6)
    n.route('https://graphql.anilist.co/', lambda r: r.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*'}, json=dict(data=dict(MediaListCollection=dict(lists=[dict(entries=[dict(mediaId=i, status='COMPLETED', score=sc, media=dict(title=dict(romaji='x', english=None))) for i, sc in ((1, 95), (20, 40), (131573, 80), (20583, 70), (21459, 72), (101922, 60), (5114, 99), (9253, 90))])]))))); n.fill('#ani', 'someone'); n.click('#bring button:text-is("Import")'); n.wait_for_selector('text=count as seen'); n.wait_for_timeout(200)
    ok('an AniList name fills the ten and files the rest as seen', n.locator('.own').count() == 10 and 'more seen' in n.locator('main').inner_text(), n.locator('#bring [role=status]').inner_text())
    lit = lambda q=n: q.locator('.next .title').all_inner_texts(); n.wait_for_timeout(500); before = lit(); n.locator('.next li .quiet').first.click(); n.wait_for_timeout(500); ok('"Already seen it" swaps in another suggestion', before[0] not in lit() and len(lit()) == 10)
    facts = {s['title']: s for s in MAP['shows']}; n.select_option('.tune select >> nth=0', 'short'); n.select_option('.tune select >> nth=1', '2010'); n.check('.tune .tick input >> nth=0'); n.wait_for_timeout(600); f = [facts[t] for t in lit()]
    ok('filters hold: up to 13 episodes, 2010 or later, finished', len(f) == 10 and all(s['eps'] <= 13 and s['year'] >= 2010 and not s.get('on') and not s.get('film') for s in f), [(s['title'], s['eps'], s['year']) for s in f][:3])
    n.select_option('.tune select >> nth=0', 'any'); n.select_option('.tune select >> nth=1', '0'); n.uncheck('.tune .tick input >> nth=0'); n.wait_for_timeout(500); near = lit(); n.locator('.slide input').fill('100'); n.wait_for_timeout(600); far = lit(); ok('"Surprise me" changes the list and still explains it', len(set(near) & set(far)) < 6 and all('Because' in t for t in n.locator('.next .why').all_inner_texts()), far[:4]); n.locator('.slide input').fill('0')
    ok('every suggestion has a cover', n.locator('.next svg.cover').count() == 10)
    # friends
    fr = b.new_page(); ready(fr); [add(fr, q) for q in ('nana', 'fruits basket', 'monster')]; fr.click('button:text-is("Copy my code")'); code = fr.input_value('.code'); fr.close()
    n.click('text=Add a friend'); n.fill('#friend', 'Sam'); n.fill('#code', code[:-9]); n.click('text="Add friend"'); n.wait_for_timeout(200); bad = n.locator('.company [role=status]').inner_text(); n.fill('#friend', 'Sam'); n.fill('#code', code); n.click('text="Add friend"'); n.wait_for_selector('text=% alike'); n.wait_for_timeout(600)
    ok("a friend's code adds them, compares you and suggests for both", 'you both picked Monster' in n.locator('.friends').inner_text() and 'For you and Sam' in n.locator('.next').inner_text() and all('For Sam' in t for t in n.locator('.next .why').all_inner_texts()), (bad, n.locator('.friends').inner_text().replace('\n', ' ')))
    n.click('text=Add a friend') if not n.locator('#friend').is_visible() else None; n.fill('#friend', 'Jo'); n.click('text="Add friend"'); n.wait_for_selector('text=Add a favourite for Jo'); add(n, 'haikyuu'); n.wait_for_timeout(500); ok('or you can pick for them', "Jo's constellation" in n.locator('main').inner_text() and 'Sam' in n.locator('.next').inner_text() and n.locator('.who button').count() == 3)
    con = n.evaluate(CONTRAST); ok('the new parts are readable too (4.5 or more)', con[0] >= 4.5, con); n.click('.whole') if n.locator('.whole').is_visible() else None; n.evaluate('document.querySelector(".sheet").scrollTop=0'); n.wait_for_timeout(200); n.screenshot(path=OUT + '/together.png')
    n.reload(); n.wait_for_selector('[data-ready]'); n.wait_for_timeout(300); ok('everything is still there after a reload', n.locator('.who button').count() == 3 and n.locator('.own').count() == 10)
    # real covers
    n.unroute('https://graphql.anilist.co/'); asked = []
    def art(r):
        q = json.loads(r.request.post_data); asked.append(q); r.fulfill(headers={'Access-Control-Allow-Origin': '*'}, json=dict(data={k.replace('v', 'm'): dict(media=[dict(coverImage=dict(large='https://s4.anilist.co/file/x/1.png' if i % 2 else 'https://evil.example/1.png'))]) for i, k in enumerate(q['variables'])}))
    n.route('https://graphql.anilist.co/', art); n.route('https://s4.anilist.co/**', lambda r: r.fulfill(content_type='image/svg+xml', body='<svg xmlns="http://www.w3.org/2000/svg" width="80" height="114"><rect width="80" height="114" fill="red"/></svg>')); n.check('text=Real covers'); n.wait_for_selector('img.cover', state='attached'); n.wait_for_timeout(400)
    ok('real covers come from AniList in one request, and no other address is trusted', len(asked) == 1 and n.locator('img.cover').count() == 5 and n.evaluate('[...document.querySelectorAll("img.cover")].every(i=>i.src.startsWith("https://s4.anilist.co/"))'), (len(asked), n.locator('img.cover').count()))
    ok('none of it breaks the security policy', nl == [], nl[:2]); n.close()
    # where to read, and the extension
    e = b.new_page(); e.add_init_script('window.sent=[];const shows=[{id:145064,title:"Jujutsu Kaisen",season:2,episode:5,progress:29,out:59,done:false,chapter:0}];const say=()=>postMessage({from:"spoiler-shield",type:"list",shows},location.origin);addEventListener("message",ev=>{const m=ev.data;if(m?.to!=="spoiler-shield")return;sent.push(m);if(m.type==="watched"){shows[0].progress+=m.by;shows[0].episode+=m.by}say()})')
    ready(e); e.wait_for_selector('.watching'); e.wait_for_timeout(300); e.click('.watching .one'); e.wait_for_selector('text=Season 2, episode 6'); ok('with the extension, an episode marked here goes to the shared list', e.evaluate('sent.some(m=>m.type==="watched"&&m.id===145064&&m.by===1)')); e.click('.watching .inline'); e.wait_for_selector('.read')
    ok('the card says where the manga carries on', 'After season 2: chapter 138' in e.locator('.read').inner_text() and e.locator('text=Track in Spoiler Shield').count() == 0, e.locator('.read').inner_text().replace('\n', ' ')[:200]); add(e, 'haikyuu'); e.click('text=Track in Spoiler Shield'); e.wait_for_timeout(200); ok('and any show can be sent to it', e.evaluate("i=>sent.some(m=>m.type===\"track\"&&m.id===i)", ID["Haikyuu!!"])); e.close()
    # ---- not for me
    x = b.new_page(viewport=dict(width=1280, height=800), device_scale_factor=1.5); xl = []; x.on('pageerror', lambda e: xl.append(str(e))); ready(x); add(x, 'haikyuu'); add(x, 'monster'); x.wait_for_selector('.next .why:has-text("its fans also liked this")'); names = lambda: x.locator('.next .title').all_inner_texts(); first = names()
    x.locator('.next li >> nth=0 >> text=Not for me').click(); x.wait_for_selector('.turned'); x.wait_for_timeout(500); ok('"Not for me" takes a suggestion away and says so', first[0] not in names() and len(names()) == 10 and x.locator('.turned').inner_text().startswith('Keeping away from ' + first[0]), x.locator('.turned').inner_text())
    x.reload(); x.wait_for_selector('.turned'); x.wait_for_selector('.next .why:has-text("its fans also liked this")'); x.wait_for_timeout(300); ok("it's remembered after a reload", first[0] not in names()); x.fill('#q', first[0]); x.locator('.hits button').first.click(); ok("the show's card can undo it", x.locator('text=Give it another chance').count() == 1)
    x.click('.turned .inline'); x.wait_for_timeout(500); ok('forgetting it brings the show back', x.locator('.turned').count() == 0 and first[0] in names() and xl == [], xl[:2]); x.close()
    # ---- the route finder
    t = b.new_page(viewport=dict(width=1280, height=800), device_scale_factor=1.5); tl = []; t.on('pageerror', lambda e: tl.append(str(e))); ready(t); add(t, 'haikyuu'); t.fill('#q', 'berserk'); t.locator('.hits button').first.click(); t.click('text=Route to here'); t.wait_for_selector('.stops'); t.wait_for_timeout(1500)
    way = t.locator('.stops .title').all_inner_texts(); ok('a route runs from a favourite to a show, with a reason for every step', way[0] == 'Haikyuu!!' and way[-1] == 'Berserk' and len(way) > 2 and all('Fans of' in x for x in t.locator('.stops p').all_inner_texts()) and t.locator('.stops p').count() == len(way) - 1, way)
    spots = [at(x, t) for x in way]; ok('the whole route is on screen', all(0 < s['x'] < t.evaluate('document.querySelector("canvas").clientWidth') and 0 < s['y'] < 800 for s in spots)); t.screenshot(path=OUT + '/route.png')
    t.click('text=Swap them'); until(t, 'document.querySelector(".stops .title")?.textContent === "Berserk"'); back = t.locator('.stops .title').all_inner_texts(); ok('it can be swapped round', back[-1] == 'Haikyuu!!', back)
    t.locator('#route input >> nth=1').fill('clevatess'); t.locator('#route .hits button').first.click(); until(t, '[...document.querySelectorAll(".stops .title")].at(-1)?.textContent.startsWith("Clevatess")'); ok('a show too new for the ratings can be reached too', 'Close to' in t.locator('.stops p').last.inner_text(), t.locator('.stops .title').all_inner_texts())
    con = t.evaluate(CONTRAST); ok('the route is readable (4.5 or more)', con[0] >= 4.5, con); t.click('text=Clear the route'); t.wait_for_timeout(200); ok('clearing it puts the chart back', t.locator('.stops').count() == 0 and t.evaluate('document.querySelector(".sky").dataset.moved') == 'false' and tl == [], tl[:2]); t.close()
    # ---- the taste card
    k = b.new_page(viewport=dict(width=1280, height=900)); kl = []; k.on('pageerror', lambda e: kl.append(str(e))); k.on('console', lambda m: 'Content Security' in m.text and kl.append(m.text)); ready(k); [add(k, q) for q in ('haikyuu', 'monster', 'mushishi')]; k.wait_for_selector('.next .why:has-text("its fans also liked this")')
    k.click('#card > summary'); k.fill('#cardname', 'Abdi'); k.wait_for_selector(".tastecard[alt^=\"Abdi's constellation\"]"); alt = k.get_attribute('.tastecard', 'alt'); size = k.evaluate('new Promise(r=>{const i=document.querySelector(".tastecard"),go=()=>r([i.naturalWidth,i.naturalHeight]);i.complete?go():i.onload=go})')
    ok('the taste card is drawn, with your name, themes and rarest pick', size == [1080, 1350] and 'Mostly ' in alt and 'Rarest pick: Mushishi, liked by about 1 in' in alt, alt)
    with k.expect_download() as d: k.click('text=Save the picture')
    path = d.value.path(); ok('it saves as a picture', d.value.suggested_filename == 'taste-map-anime.png' and open(path, 'rb').read(8) == b'\x89PNG\r\n\x1a\n' and os.path.getsize(path) > 100_000 and kl == [], (os.path.getsize(path) // 1024, 'KB', kl[:1])); k.close()
    # ---- things going wrong
    w = b.new_page(); w.route('**/score.worker*', lambda r: r.abort()); ready(w); w.fill('#q', 'haikyuu'); w.locator('.hits button').first.click(); w.click('text=Add favourite'); w.wait_for_timeout(300); ok('if scoring fails, the page says so', w.locator("text=Suggestions didn't load").count() == 1); w.close()
    for name, kind in (('a missing map file', dict(status=404, body='{}')), ('an older map file', dict(status=200, body='{"version":1,"shows":[]}')), ('a half-downloaded map file', dict(status=200, body='{"version":2,"sho'))):
        w = b.new_page(); w.route('**/base-map.json', (lambda k: lambda r: r.fulfill(**k))(kind)); w.goto(BASE); w.wait_for_timeout(500); ok(f'{name} gives a clear message', w.locator("text=The chart didn't load").count() == 1); w.close()
    m = b.new_page(viewport=dict(width=390, height=780), has_touch=True, is_mobile=True, device_scale_factor=2); ready(m); m.wait_for_timeout(400); ok('no sideways scroll on a phone', m.evaluate('document.documentElement.scrollWidth') <= 390)
    t = at('Frieren: Beyond Journey\'s End', m); m.touchscreen.tap(t['x'], t['y']); m.wait_for_selector(SEL); m.click('text=Add favourite'); m.wait_for_selector('text=Watch next'); ok('tapping a star works', True); m.evaluate('document.querySelector(".sheet").scrollTop=0'); m.wait_for_timeout(300); m.screenshot(path=OUT + '/phone.png')
    # ---- the manga page
    BOOK = json.load(open(os.path.join(HERE, 'public', 'manga-map.json'))); CARD = 'section[aria-label="Selected manga"]'; sky = lambda q: q.evaluate('getComputedStyle(document.body).backgroundColor'); logs.clear()
    g = b.new_page(viewport=dict(width=1280, height=800), device_scale_factor=1.5); g.on('pageerror', lambda e: logs.append(str(e))); ready(g); night = sky(g); add(g, 'berserk'); add(g, 'steins;gate')
    g.click('nav a:text("Manga")'); g.wait_for_selector('[data-ready]'); ok('the manga page opens with its own colours', sky(g) != night and g.locator('nav a[aria-current=page]').inner_text() == 'Manga' and 'manga' in g.title().lower(), (night, sky(g)))
    g.click('text=Use my anime favourites'); ok('anime favourites that are also manga carry over', g.locator('.own').all_inner_texts() == ['Berserk'] and g.locator('.more').count() == 1)
    for q, want in (('vagabond', 'Vagabond'), ('kimetsu', 'Demon Slayer'), ('solo leveling', 'Solo Leveling'), ('punpun', 'Goodnight Punpun'), ('blade of the phantom', 'Shin Angyo Onshi')):
        g.fill('#q', q); g.wait_for_timeout(120); t = g.locator('.hits button').first.inner_text(); ok(f'searching manga for "{q}" finds {want}', t.startswith(want), t.replace('\n', ' / '))
    for q in ('vagabond', 'nana'): add(g, q)
    g.wait_for_selector('text=Read next'); g.wait_for_timeout(300); r = g.locator('.next li').all_inner_texts(); ok('10 explained manga suggestions', len(r) == 10 and all('Because you like' in t for t in r), r[0].replace('\n', ' / ')[:150])
    ok('the card names the creator', 'by Ai Yazawa, from 2000' in g.locator(CARD).inner_text()); con = g.evaluate(CONTRAST); ok('all manga text is readable (4.5 or more)', con[0] >= 4.5, con)
    g.evaluate('document.querySelector(".sheet").scrollTop=0'); g.click('.whole') if g.locator('.whole').is_visible() else None; g.wait_for_timeout(200); g.screenshot(path=OUT + '/manga.png')
    g.click(CARD + ' >> text=See the anime'); g.wait_for_selector('[data-ready]'); ok('a manga links to its anime, and each page keeps its own favourites', g.locator(SEL + ' h2').inner_text() == 'Nana' and sorted(g.locator('.own').all_inner_texts()) == ['Berserk', 'Steins;Gate'] and sky(g) == night)
    for _ in range(4): g.click('nav a:text("Manga")'); g.wait_for_selector('nav a[aria-current]:text("Manga")'); g.click('nav a:text("Anime")'); g.wait_for_selector('nav a[aria-current]:text("Anime")')
    g.go_back(); g.wait_for_selector('nav a[aria-current]:text("Manga")'); g.wait_for_selector('[data-ready]'); ok('switching quickly and the back button work', g.locator('.own').count() == 3 and g.locator('canvas').count() == 1 and not logs, logs[:2]); g.close()
    o = b.new_page(); o.route('**/api/shares/*', lambda r: r.fulfill(json=dict(version=1, kind='manga', nickname='Abdi', entries=[dict(id=next(s['id'] for s in BOOK['shows'] if s['title'] == t), status='COMPLETED', score=0) for t in ('Vagabond', 'Berserk')]))); ready(o, BASE + '/m/' + 'B' * 22); ok('a shared manga map opens on the manga page', o.locator('.own').all_inner_texts() == ['Vagabond', 'Berserk'] and o.locator("text=Abdi's map").count() == 1 and o.evaluate('document.documentElement.dataset.page') == 'manga'); o.close()
    vec = {s['title']: s for s in BOOK['shows']}; ok('every manga has a place, a theme and an ID of its own', len({s['id'] for s in BOOK['shows']}) == len(BOOK['shows']) and all(s['genres'] or s['tags'] for s in BOOK['shows']), len(vec))
    w = b.new_page(); w.route('**/manga-map.json', lambda r: r.fulfill(status=404, body='{}')); w.goto(BASE + '/#manga'); w.wait_for_timeout(500); ok('a missing manga chart gives a clear message', w.locator("text=The chart didn't load").count() == 1); w.close()
    m = b.new_page(viewport=dict(width=390, height=780), has_touch=True, is_mobile=True, device_scale_factor=2); ready(m, BASE + '/#manga'); m.wait_for_timeout(400); ok('the manga address opens it directly, with no sideways scroll on a phone', m.evaluate('document.documentElement.scrollWidth') <= 390 and m.locator('text=Start your line-up').count() == 1)
    m.screenshot(path=OUT + '/manga-phone.png'); m.close()
    b.close()
print(len(fails), 'failed', fails); sys.exit(bool(fails))
