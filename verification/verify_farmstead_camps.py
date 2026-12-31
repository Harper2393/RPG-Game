import functools
import http.server
import math
import os
import threading
import time
import warnings
from playwright.sync_api import sync_playwright

warnings.filterwarnings('ignore', category=DeprecationWarning)

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(REPO_ROOT, 'dist')
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_eco_verify')
CHROME_PATH = '/usr/bin/google-chrome'

EXPECTED_SPAWN_IDS = [
    # Oakhaven Rural Farmstead (6)
    'farm_cow_1', 'farm_cow_2', 'farm_cow_3',
    'farm_chicken_1', 'farm_chicken_2', 'farm_chicken_3',
    # Goblin Encampment (3)
    'camp_goblin_1', 'camp_goblin_2', 'camp_goblin_3',
    # Ruined Barrow / Watchtower (2)
    'barrow_skeleton_1', 'barrow_skeleton_2',
    # Whisperwood Wolf Den (3)
    'den_wolf_1', 'den_wolf_2', 'den_wolf_3',
    # Rat Warren (3)
    'warren_rat_1', 'warren_rat_2', 'warren_rat_3',
    # King's Road Ambush (2)
    'ambush_highwayman_1', 'ambush_highwayman_2',
    # Dawnport Smuggler's Cove (2)
    'cove_smuggler_1', 'cove_smuggler_2',
    # Sandy Tide Flats (3)
    'flats_crab_1', 'flats_crab_2', 'flats_crab_3',
]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server(directory):
    handler = functools.partial(QuietHandler, directory=directory)
    httpd = http.server.HTTPServer(('127.0.0.1', 0), handler)
    port = httpd.server_port
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def wait_frames(page, count=5):
    page.evaluate(
        """(n) => new Promise((resolve) => {
            let i = 0;
            function step() {
                if (++i >= n) resolve();
                else requestAnimationFrame(step);
            }
            requestAnimationFrame(step);
        })""",
        count,
    )


def dismiss_context_menu(page):
    menu = page.locator('.context-menu, [data-role="context-menu"]').first
    if menu.count() > 0 and menu.is_visible():
        cancel_btn = menu.locator('button:has-text("Cancel")').first
        if cancel_btn.count() > 0:
            cancel_btn.click()
        else:
            page.keyboard.press('Escape')
        time.sleep(0.15)


def close_right_drawer(page):
    close_drawer = page.locator('button[data-action="close-drawer"]').first
    if close_drawer.count() > 0 and close_drawer.is_visible():
        close_drawer.click()
        time.sleep(0.25)


def teleport_and_capture(page, filename, px, pz, zoom=12.0, settle_s=0.35, yaw=None):
    dismiss_context_menu(page)
    close_right_drawer(page)
    if yaw is not None:
        page.evaluate(
            """([tx, tz, zm, y]) => {
                const dbg = window.__ELDORIA_DEBUG__;
                dbg.setPlayerPosition(tx, tz);
                dbg.setZoom(zm, true);
                if (typeof dbg.setYaw === 'function') dbg.setYaw(y);
            }""",
            [px, pz, zoom, yaw],
        )
    else:
        page.evaluate(
            """([tx, tz, zm]) => {
                const dbg = window.__ELDORIA_DEBUG__;
                dbg.setPlayerPosition(tx, tz);
                dbg.setZoom(zm, true);
            }""",
            [px, pz, zoom],
        )
    time.sleep(settle_s)
    wait_frames(page, 6)
    cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
    path = os.path.join(OUT_DIR, filename)
    page.screenshot(path=path)
    print(
        f"Saved {path} (player=({cam['playerX']:.2f}, {cam['playerZ']:.2f}), "
        f"zoom={cam['distance']:.2f}, yaw={cam['yaw']:.2f})",
        flush=True,
    )
    return path


def run_verification():
    print("=== Farmstead, Inland Camps & Dawnport Coast Verifier (844x390) ===", flush=True)
    os.makedirs(OUT_DIR, exist_ok=True)
    if not os.path.isdir(DIST_DIR):
        raise FileNotFoundError(f"dist directory missing: {DIST_DIR}. Run npm run build first.")

    server, port = start_server(DIST_DIR)
    url = f"http://127.0.0.1:{port}"
    print(f"Serving {DIST_DIR} at {url}", flush=True)

    console_errors = []
    preexisting_nan_notes = []
    console_warnings = []
    uncaught_errors = []
    http_errors = []

    try:
        with sync_playwright() as p:
            launch_kwargs = {
                'headless': True,
                'args': [
                    '--use-gl=angle',
                    '--use-angle=swiftshader',
                    '--enable-webgl',
                    '--ignore-gpu-blocklist',
                    '--no-sandbox',
                ],
            }
            if os.path.exists(CHROME_PATH):
                launch_kwargs['executable_path'] = CHROME_PATH

            browser = p.chromium.launch(**launch_kwargs)
            context = browser.new_context(
                viewport={'width': 844, 'height': 390},
                has_touch=True,
                is_mobile=True,
                device_scale_factor=1.0,
            )
            page = context.new_page()

            def on_console(m):
                if m.type == 'error':
                    # Pre-existing willow frond geometry in src/world/fantasyAssets.ts:350
                    if ('computeBoundingSphere(): Computed radius is NaN' in m.text
                            or 'computeBoundingBox(): Computed min/max have NaN values' in m.text):
                        preexisting_nan_notes.append(m.text)
                    else:
                        console_errors.append(m.text)
                        print(f"[Console Error]: {m.text}", flush=True)
                elif m.type == 'warning':
                    text_l = m.text.lower()
                    if any(k in text_l for k in ('webgl', 'shader', 'glsl', 'texture', 'program', 'compile', 'link')):
                        console_warnings.append(m.text)
                        print(f"[Console WebGL Warning]: {m.text}", flush=True)

            page.on('console', on_console)
            page.on('pageerror', lambda e: (uncaught_errors.append(str(e)), print(f"[Page Error]: {e}", flush=True)))
            page.on('response', lambda r: (http_errors.append(f"HTTP {r.status}: {r.url}"), print(f"[HTTP {r.status}]: {r.url}", flush=True)) if r.status >= 400 else None)

            page.goto(url, wait_until='domcontentloaded', timeout=60000)
            time.sleep(0.9)
            new_char_btn = page.locator('button[data-action="create-new"]').first
            if new_char_btn.count() > 0 and new_char_btn.is_visible():
                new_char_btn.click()
            page.wait_for_selector('[data-role="hud-root"]', timeout=60000)
            page.wait_for_selector('canvas.scene-canvas', timeout=60000)
            time.sleep(2.4)

            assert page.locator('.scene-fallback').count() == 0, "Unexpected .scene-fallback"
            assert page.locator('canvas.scene-canvas').count() >= 1, "Missing canvas.scene-canvas"

            # Enter gameplay
            hair_btn = page.locator('button[data-action="set-headgear"][data-id="hair"]').first
            if hair_btn.count() > 0 and hair_btn.is_visible():
                hair_btn.click()
                time.sleep(0.15)
            create_btn = page.locator('button[data-action="save-char-create"]').first
            if create_btn.count() > 0 and create_btn.is_visible():
                create_btn.click()
                time.sleep(0.7)

            close_right_drawer(page)

            # Audit mounted monsters in live WebGL scene
            live_monsters = page.evaluate(
                """() => window.__ELDORIA_DEBUG__.getMonsters().map(m => ({
                    spawnId: m.spawnId,
                    enemyId: m.enemyId,
                    isDead: m.isDead,
                    x: m.curX ?? m.rig?.root?.position?.x ?? 0,
                    y: m.rig?.root?.position?.y ?? 0,
                    z: m.curZ ?? m.rig?.root?.position?.z ?? 0,
                }))"""
            )
            by_id = {m['spawnId']: m for m in live_monsters}
            missing = [sid for sid in EXPECTED_SPAWN_IDS if sid not in by_id]
            print(f"Live monsters total: {len(live_monsters)}, expected camp/farm spawns missing: {missing}", flush=True)
            assert not missing, f"Missing live camp/farm spawns: {missing}"
            for sid in EXPECTED_SPAWN_IDS:
                m = by_id[sid]
                assert not m['isDead'], f"Expected {sid} alive at start"
                assert math.isfinite(m['x']) and math.isfinite(m['y']) and math.isfinite(m['z']), f"Non-finite pos for {sid}: {m}"

            # 1) Oakhaven Rural Farmstead (overview + cows pen + chickens/coop/trough + farmhouse/hay)
            teleport_and_capture(page, '01_farmstead_overview.png', -48.5, 1.0, zoom=14.0, settle_s=0.4)
            teleport_and_capture(page, '01b_farmstead_cows_gate.png', -45.5, -6.5, zoom=11.0, settle_s=0.35)
            teleport_and_capture(page, '01c_farmstead_chickens_coop.png', -43.5, 17.8, zoom=11.5, settle_s=0.35)
            teleport_and_capture(page, '01d_farmstead_farmhouse_hay.png', -56.0, 0.5, zoom=11.5, settle_s=0.35)

            # 2) Goblin Encampment
            teleport_and_capture(page, '02_goblin_camp.png', -44.0, -39.0, zoom=12.5, settle_s=0.4)

            # 4) Whisperwood Wolf Den
            teleport_and_capture(page, '04_wolf_den.png', -62.0, -29.0, zoom=12.5, settle_s=0.4)

            # 5) Rat Warren (offset SE so barrel, planks, L-wall & all 3 mounds are unobstructed)
            teleport_and_capture(page, '05_rat_warren.png', -55.5, 29.8, zoom=12.5, settle_s=0.4)

            # 6) King's Road Ambush (verify clear road center)
            teleport_and_capture(page, '06_kings_road_ambush.png', 40.5, -5.0, zoom=11.5, settle_s=0.4)

            # 7) Dawnport Smuggler's Cove
            teleport_and_capture(page, '07_smugglers_cove.png', 152.0, -52.0, zoom=11.5, settle_s=0.4)

            # 8) Sandy Tide Flats
            teleport_and_capture(page, '08_tide_flats.png', 151.5, 30.2, zoom=11.0, settle_s=0.4)

            # 3) Ruined Barrow / Watchtower (visited last so Lv 22 Skeleton Archer aggro doesn't overlay other shots)
            teleport_and_capture(page, '03_ruined_barrow.png', 36.0, -44.5, zoom=13.0, settle_s=0.4)

            # Verify fallback still absent
            assert page.locator('.scene-fallback').count() == 0, "Unexpected .scene-fallback after travel"
            browser.close()
    finally:
        server.shutdown()

    print(
        f"New console errors: {len(console_errors)}, "
        f"Pre-existing NaN notes (fantasyAssets willow fronds): {len(preexisting_nan_notes)}, "
        f"WebGL warnings: {len(console_warnings)}, "
        f"Page errors: {len(uncaught_errors)}, "
        f"HTTP errors: {len(http_errors)}",
        flush=True,
    )
    if console_errors or uncaught_errors or http_errors or console_warnings:
        raise SystemExit(1)
    print("PASS: All 8 farmstead/camp/coast WebGL checks succeeded with zero new errors/warnings.", flush=True)


if __name__ == '__main__':
    run_verification()
