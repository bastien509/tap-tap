"""Records fresh demo footage from the local Tap-Tap build (mock server on :8787).
Phone-sized viewport, light theme, a visible finger dot for every touch.
usage: py record.py            -> raw/*.webm"""
import asyncio, json, pathlib, shutil
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).parent
RAW = HERE / "raw"
BASE = "http://localhost:8787"
DAY = "2026-12-04"
R = json.loads((RAW / "routes.json").read_text())
W, H = 390, 844

FINGER = """
(() => {
  const d = document.createElement('div');
  d.id = '__finger';
  Object.assign(d.style, { position: 'fixed', width: '44px', height: '44px', margin: '-22px 0 0 -22px', borderRadius: '50%',
    background: 'rgba(20,20,30,.28)', border: '3px solid rgba(255,255,255,.9)', boxShadow: '0 4px 14px rgba(0,0,0,.25)',
    pointerEvents: 'none', zIndex: 99999, opacity: '0', transition: 'opacity .15s, transform .12s' });
  const add = () => document.body && !document.getElementById('__finger') && document.body.appendChild(d);
  document.addEventListener('DOMContentLoaded', add); add();
  addEventListener('pointermove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true);
  addEventListener('pointerdown', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; d.style.opacity = '1'; d.style.transform = 'scale(.85)'; }, true);
  addEventListener('pointerup', () => { d.style.opacity = '0'; d.style.transform = 'scale(1)'; }, true);
})();
"""


async def cell_xy(pg, cell):
    box = await pg.evaluate("(() => { const r = document.querySelector('#root svg').getBoundingClientRect(); return [r.left, r.top, r.width]; })()")
    left, top, width = box
    u = width / (R["w"] * 100 + 12)
    col, row = cell % R["w"], cell // R["w"]
    return left + (6 + col * 100 + 50) * u, top + (6 + row * 100 + 50) * u


async def drag(pg, cells, step=0.26):
    x, y = await cell_xy(pg, R["depot"])
    await pg.mouse.move(x, y)
    await pg.mouse.down()
    for c in cells:
        nx, ny = await cell_xy(pg, c)
        await pg.mouse.move(nx, ny, steps=6)
        await pg.wait_for_timeout(int(step * 1000))
    await pg.mouse.up()


async def clip(browser, name, fn):
    ctx = await browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=2, color_scheme="light",
                                    has_touch=False, record_video_dir=str(RAW / "_tmp"), record_video_size={"width": W * 2, "height": H * 2})
    await ctx.add_init_script(FINGER)
    pg = await ctx.new_page()
    await fn(pg)
    path = await pg.video.path()
    await ctx.close()
    shutil.move(path, RAW / f"{name}.webm")
    print("recorded", name)


async def tap(pg, text, wait=700):
    el = pg.get_by_text(text, exact=False).first
    b = await el.bounding_box()
    await pg.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2, steps=8)
    await pg.wait_for_timeout(250)
    await el.click()
    await pg.wait_for_timeout(wait)


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel="chrome")

        async def splash(pg):
            await pg.goto(f"{BASE}/splash.html?mock&day={DAY}&user=lovely2")
            await pg.wait_for_selector("text=Start driving", timeout=60000)
            await pg.wait_for_timeout(3500)
            await tap(pg, "Start driving", 400)

        async def play(pg):
            await pg.goto(f"{BASE}/game.html?mock&day={DAY}&user=lovely2")
            await pg.wait_for_selector("#root svg", timeout=60000)
            await pg.wait_for_timeout(1800)
            await drag(pg, R["best"])
            await pg.wait_for_selector("text=City routes", timeout=20000)
            await pg.wait_for_timeout(3500)
            await tap(pg, "My route", 1800)
            await tap(pg, "City routes", 1200)
            for _ in range(10):
                await pg.mouse.wheel(0, 90)
                await pg.wait_for_timeout(120)
            await pg.wait_for_timeout(1800)
            await tap(pg, "Share my result", 2200)

        async def full(pg):
            await pg.goto(f"{BASE}/game.html?mock&day={DAY}&user=rosefull2")
            await pg.wait_for_selector("#root svg", timeout=60000)
            await pg.wait_for_timeout(1000)
            await drag(pg, R["full"], 0.22)
            await pg.wait_for_timeout(2500)

        async def stall(pg):
            await pg.goto(f"{BASE}/game.html?mock&day={DAY}&user=mannostall2")
            await pg.wait_for_selector("#root svg", timeout=60000)
            await pg.wait_for_timeout(800)
            a, bb = R["depot"], R["best"][0]
            await drag(pg, [bb, a] * 24, 0.05)
            await pg.wait_for_timeout(2200)
            await tap(pg, "Fill up and try again", 1500)

        async def editor(pg):
            await pg.goto(f"{BASE}/editor.html?mock&user=builder3")
            await pg.wait_for_selector("#root svg")
            await pg.wait_for_timeout(1000)
            R["w"] = 6
            R_save = R["depot"]
            R["depot"] = 0

            async def paint(cells):
                for c in cells:
                    x, y = await cell_xy(pg, c)
                    await pg.mouse.move(x, y, steps=5)
                    await pg.mouse.down(); await pg.mouse.up()
                    await pg.wait_for_timeout(180)

            await paint([7, 8, 13, 14, 9, 21, 22, 27, 28, 16])
            async def tool(name):
                el = pg.get_by_role("button", name=name, exact=True)
                bx = await el.bounding_box()
                await pg.mouse.move(bx["x"] + bx["width"] / 2, bx["y"] + bx["height"] / 2, steps=6)
                await el.click(); await pg.wait_for_timeout(250)
            await tool("🌴 Palms"); await paint([10, 33])
            await tool("🚏 Stop"); await paint([35])
            await tool("🧍 Rider"); await paint([5, 30])
            await pg.get_by_role("radio", name="Blue").click(); await pg.wait_for_timeout(200)
            await tool("🚏 Stop"); await paint([18])
            await tool("🧍 Rider"); await paint([24, 11])
            await pg.wait_for_timeout(1200)
            await pg.get_by_placeholder("Name your route").click()
            await pg.keyboard.type("Rush hour on Rue Pavée", delay=60)
            await pg.wait_for_timeout(1500)
            R["w"] = 7; R["depot"] = R_save

        async def splash_done(pg):
            await pg.goto(f"{BASE}/splash.html?mock&day={DAY}&user=lovely2")
            await pg.wait_for_selector("text=See the city", timeout=60000)
            await pg.wait_for_timeout(3500)

        import sys
        only = sys.argv[1:]
        for name, fn in [("splash", splash), ("play", play), ("full", full), ("stall", stall), ("editor", editor), ("splash_done", splash_done)]:
            if only and name not in only: continue
            await clip(b, name, fn)
        await b.close()

asyncio.run(main())
