import functools
import http.server
import os
import threading
import time
import warnings
from playwright.sync_api import sync_playwright

warnings.filterwarnings('ignore', category=DeprecationWarning)

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(REPO_ROOT, 'dist')
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_dawnport_verify')
CHROME_PATH = '/usr/bin/google-chrome'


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


def teleport_player(page, x, z, zoom=10.5):
    page.evaluate(
        """([tx, tz, zm]) => {
            const dbg = window.__ELDORIA_DEBUG__;
            dbg.setPlayerPosition(tx, tz);
            dbg.setZoom(zm, true);
        }""",
        [x, z, zoom],
    )
    time.sleep(1.0)
    cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
    dist = ((cam['playerX'] - x) ** 2 + (cam['playerZ'] - z) ** 2) ** 0.5
    assert dist < 1.5, f"Teleport failed: wanted ({x}, {z}), got ({cam['playerX']:.2f}, {cam['playerZ']:.2f})"
    print(f"  Teleported player to ({cam['playerX']:.1f}, {cam['playerZ']:.1f}), zoom={cam['distance']:.1f}")


def run_verification():
    print("=== Dawnport Expansion & Skill Sync Verifier (844x390) ===")
    os.makedirs(OUT_DIR, exist_ok=True)
    if not os.path.isdir(DIST_DIR):
        raise FileNotFoundError(f"dist directory missing: {DIST_DIR}. Run npm run build first.")

    server, port = start_server(DIST_DIR)
    url = f"http://127.0.0.1:{port}"
    print(f"Serving {DIST_DIR} at {url}")
    print(f"Output dir: {OUT_DIR}")

    console_errors = []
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

            page.on('console', lambda m: (console_errors.append(m.text), print(f"[Console Error]: {m.text}")) if m.type == 'error' else None)
            page.on('pageerror', lambda e: (uncaught_errors.append(str(e)), print(f"[Page Error]: {e}")))
            page.on('response', lambda r: (http_errors.append(f"HTTP {r.status}: {r.url}"), print(f"[HTTP {r.status}]: {r.url}")) if r.status >= 400 else None)

            page.goto(url, wait_until='domcontentloaded', timeout=60000)
            page.wait_for_selector('[data-role="hud-root"]', timeout=60000)
            page.wait_for_selector('canvas.scene-canvas', timeout=60000)
            time.sleep(3.0)

            # Dismiss character creation modal directly into gameplay
            create_btn = page.locator('button[data-action="save-char-create"]').first
            if create_btn.count() > 0 and create_btn.is_visible():
                create_btn.click()
                time.sleep(1.0)

            # 1) Oakhaven Keep starter zone (chickens & cows)
            teleport_player(page, 11.2, -5.8, 10.5)
            p1 = os.path.join(OUT_DIR, '01_oakhaven_starters.png')
            page.screenshot(path=p1)
            print(f"Saved {p1}")

            # 2) Open Skills tab -> Attack Skill Guide modal
            skills_tab = page.locator('button[data-tab="skills"]').first
            if not skills_tab.is_visible():
                drawer_toggle = page.locator('button[data-role="drawer-toggle"]').first
                if drawer_toggle.count() > 0 and drawer_toggle.is_visible():
                    drawer_toggle.click()
                    time.sleep(0.4)
            skills_tab.click()
            time.sleep(0.4)
            page.locator('button.skill-row[data-skill="attack"]').click()
            time.sleep(0.4)
            atk_text = page.locator('.skill-guide-panel').inner_text()
            assert 'Iron' in atk_text and 'Steel' in atk_text, f"Attack guide missing expected tiers: {atk_text[:200]}"
            p2 = os.path.join(OUT_DIR, '02_skill_guide_attack.png')
            page.screenshot(path=p2)
            print(f"Saved {p2}")

            # 3) Ranged Skill Guide modal
            page.locator('button[data-action="close-skill-guide"]').click()
            time.sleep(0.3)
            page.locator('button.skill-row[data-skill="ranged"]').click()
            time.sleep(0.4)
            rng_text = page.locator('.skill-guide-panel').inner_text()
            assert 'Oak Shortbow' in rng_text and 'Willow Shortbow' in rng_text and 'Maple Shortbow' in rng_text, (
                f"Ranged guide missing expected bows: {rng_text[:200]}"
            )
            p3 = os.path.join(OUT_DIR, '03_skill_guide_ranged.png')
            page.screenshot(path=p3)
            print(f"Saved {p3}")
            page.locator('button[data-action="close-skill-guide"]').click()
            time.sleep(0.3)

            # Collapse drawer for scenic shots
            close_drawer = page.locator('button[data-action="close-drawer"]').first
            if close_drawer.count() > 0 and close_drawer.is_visible():
                close_drawer.click()
                time.sleep(0.4)
            is_open = page.evaluate("() => window.__ELDORIA_DEBUG__.isDrawerOpen()")
            assert not is_open, "Right drawer should be closed before scenic shots 04-06"

            # 4) Silverbrook railed river bridge
            teleport_player(page, 54.0, -4.0, 12.0)
            p4 = os.path.join(OUT_DIR, '04_silverbrook_bridge.png')
            page.screenshot(path=p4)
            print(f"Saved {p4}")

            # 5) Dawnport Harbor town plaza & lighthouse / docks
            teleport_player(page, 106.0, 6.0, 13.5)
            p5 = os.path.join(OUT_DIR, '05_dawnport_plaza.png')
            page.screenshot(path=p5)
            print(f"Saved {p5}")

            teleport_player(page, 126.0, 6.0, 13.5)
            p6 = os.path.join(OUT_DIR, '06_dawnport_docks.png')
            page.screenshot(path=p6)
            print(f"Saved {p6}")

            browser.close()
    finally:
        server.shutdown()

    print(f"Console errors: {len(console_errors)}, Page errors: {len(uncaught_errors)}, HTTP errors: {len(http_errors)}")
    if console_errors or uncaught_errors or http_errors:
        raise SystemExit(1)
    print("PASS: All Dawnport expansion & skill sync checks succeeded.")


if __name__ == '__main__':
    run_verification()
