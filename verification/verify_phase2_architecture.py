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
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_arch_verify')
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
    time.sleep(1.5)
    cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
    dist = ((cam['playerX'] - x) ** 2 + (cam['playerZ'] - z) ** 2) ** 0.5
    assert dist < 1.5, f"Teleport failed: wanted ({x}, {z}), got ({cam['playerX']:.2f}, {cam['playerZ']:.2f})"
    print(f"  Teleported player to ({cam['playerX']:.1f}, {cam['playerZ']:.1f}), zoom={cam['distance']:.1f}")


def wait_frames(page, count=6):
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


def capture(page, filename, x, z, zoom):
    teleport_player(page, x, z, zoom)
    wait_frames(page, 6)
    path = os.path.join(OUT_DIR, filename)
    page.screenshot(path=path)
    print(f"Saved {path}")
    return path


def run_verification():
    print("=== Phase 2 Sculpted Fantasy Architecture Verifier (844x390) ===")
    os.makedirs(OUT_DIR, exist_ok=True)
    if not os.path.isdir(DIST_DIR):
        raise FileNotFoundError(f"dist directory missing: {DIST_DIR}. Run npm run build first.")

    server, port = start_server(DIST_DIR)
    url = f"http://127.0.0.1:{port}"
    print(f"Serving {DIST_DIR} at {url}")
    print(f"Output dir: {OUT_DIR}")

    console_errors = []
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
                    console_errors.append(m.text)
                    print(f"[Console Error]: {m.text}")
                elif m.type == 'warning':
                    text_l = m.text.lower()
                    if any(k in text_l for k in ('webgl', 'shader', 'glsl', 'texture', 'program', 'compile', 'link')):
                        console_warnings.append(m.text)
                        print(f"[Console WebGL Warning]: {m.text}")

            page.on('console', on_console)
            page.on('pageerror', lambda e: (uncaught_errors.append(str(e)), print(f"[Page Error]: {e}")))
            page.on('response', lambda r: (http_errors.append(f"HTTP {r.status}: {r.url}"), print(f"[HTTP {r.status}]: {r.url}")) if r.status >= 400 else None)

            page.goto(url, wait_until='domcontentloaded', timeout=60000)
            time.sleep(1.0)
            new_char_btn = page.locator('button[data-action="create-new"]').first
            if new_char_btn.count() > 0 and new_char_btn.is_visible():
                new_char_btn.click()
            page.wait_for_selector('[data-role="hud-root"]', timeout=60000)
            page.wait_for_selector('canvas.scene-canvas', timeout=60000)
            time.sleep(3.5)

            fallback_count = page.locator('.scene-fallback').count()
            assert fallback_count == 0, f"Expected no .scene-fallback, found {fallback_count}"
            canvas_count = page.locator('canvas.scene-canvas').count()
            assert canvas_count >= 1, "Expected active canvas.scene-canvas"

            # Dismiss character creation modal directly into gameplay
            create_btn = page.locator('button[data-action="save-char-create"]').first
            if create_btn.count() > 0 and create_btn.is_visible():
                create_btn.click()
                time.sleep(1.0)

            # Collapse right HUD drawer so 3D viewport is unobstructed
            close_drawer = page.locator('button[data-action="close-drawer"]').first
            if close_drawer.count() > 0 and close_drawer.is_visible():
                close_drawer.click()
                time.sleep(0.5)
            is_open = page.evaluate("() => window.__ELDORIA_DEBUG__.isDrawerOpen()")
            assert not is_open, "Right drawer should be closed before scenic verification shots"

            # Capture required Phase 2 architecture scenic locations
            capture(page, '01_oakhaven_north_gatehouse.png', 0.0, -7.0, 12.5)
            capture(page, '02_oakhaven_bank_market_stalls.png', -9.5, -3.5, 10.5)
            capture(page, '03_oakhaven_blacksmith_forge.png', 8.8, 5.2, 6.8)
            capture(page, '04_oakhaven_south_gatehouse.png', 0.0, 21.5, 12.5)
            capture(page, '05_dawnport_harbor_plaza.png', 102.0, 6.0, 13.5)
            capture(page, '06_dawnport_upper_terrace_keep.png', 102.0, -45.0, 13.5)
            capture(page, '07_dawnport_blast_furnace.png', 109.5, -2.8, 7.5)

            # Re-verify no fallback mounted after traveling across the world
            fallback_after = page.locator('.scene-fallback').count()
            assert fallback_after == 0, f"Expected no .scene-fallback after travel, found {fallback_after}"

            browser.close()
    finally:
        server.shutdown()

    print(
        f"Console errors: {len(console_errors)}, "
        f"WebGL warnings: {len(console_warnings)}, "
        f"Page errors: {len(uncaught_errors)}, "
        f"HTTP errors: {len(http_errors)}"
    )
    if console_errors or uncaught_errors or http_errors:
        raise SystemExit(1)
    if console_warnings:
        print("FAIL: WebGL/shader warnings detected.")
        raise SystemExit(1)
    print("PASS: All Phase 2 sculpted fantasy architecture WebGL checks succeeded.")


if __name__ == '__main__':
    run_verification()
