import functools
import http.server
import math
import os
import sys
import threading
import time
import warnings
from playwright.sync_api import sync_playwright

warnings.filterwarnings('ignore', category=DeprecationWarning)

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(REPO_ROOT, 'dist')
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_cleanup_verify')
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


def wait_frames(page, count=2):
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
        wait_frames(page, 1)


def orbit_camera(page, dx_pixels, dy_pixels=0, settle_frames=2):
    dismiss_context_menu(page)
    page.evaluate(
        """([dx, dy]) => {
            const canvas = document.querySelector('canvas.scene-canvas');
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            const sx = rect.left + rect.width * 0.5;
            const sy = rect.top + rect.height * 0.45;
            const init = {
                pointerId: 91,
                pointerType: 'mouse',
                button: 0,
                buttons: 1,
                bubbles: true,
                cancelable: true,
                clientX: sx,
                clientY: sy,
            };
            canvas.dispatchEvent(new PointerEvent('pointerdown', init));
            const jumpX = dx === 0 ? 10 : Math.sign(dx) * Math.min(Math.abs(dx), 14);
            const jumpY = dy === 0 ? 0 : Math.sign(dy) * Math.min(Math.abs(dy), 14);
            canvas.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: sx + jumpX, clientY: sy + jumpY }));
            canvas.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: sx + dx, clientY: sy + dy }));
            canvas.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0, clientX: sx + dx, clientY: sy + dy }));
        }""",
        [dx_pixels, dy_pixels],
    )
    wait_frames(page, settle_frames)
    return page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")


def angle_diff(target, current):
    d = (target - current) % (2.0 * math.pi)
    if d > math.pi:
        d -= 2.0 * math.pi
    return d


def set_camera_yaw(page, target_yaw=0.0, pitch_dy=0):
    """Adjusts camera yaw in at most 2 fast drag steps (no slow pitch clamp retries)."""
    cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
    yaw_sens = -0.0055
    for _ in range(2):
        dyaw = angle_diff(target_yaw, cam['yaw'])
        if abs(dyaw) < 0.08 and pitch_dy == 0:
            break
        dx = max(-320.0, min(320.0, dyaw / yaw_sens))
        prev_yaw = cam['yaw']
        cam = orbit_camera(page, dx, pitch_dy, settle_frames=2)
        pitch_dy = 0
        actual_dyaw = angle_diff(cam['yaw'], prev_yaw)
        if abs(dx) > 15 and abs(actual_dyaw) > 0.02:
            yaw_sens = actual_dyaw / dx
    return cam


def teleport(page, x, z, zoom=10.0, settle_frames=2):
    page.evaluate(
        """([tx, tz, zm]) => {
            const dbg = window.__ELDORIA_DEBUG__;
            dbg.setPlayerPosition(tx, tz);
            dbg.setZoom(zm, true);
        }""",
        [x, z, zoom],
    )
    wait_frames(page, settle_frames)
    return page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")


def save_shot(page, filename, note=""):
    dismiss_context_menu(page)
    path = os.path.join(OUT_DIR, filename)
    page.screenshot(path=path)
    cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
    print(
        f"Saved {filename} (pos=({cam['playerX']:.1f},{cam['playerZ']:.1f}) "
        f"zoom={cam['distance']:.2f} yaw={cam['yaw']:.2f} pitch={cam['pitch']:.2f}) {note}",
        flush=True,
    )
    return path


def run_verification():
    part2_only = '--part2' in sys.argv
    fishmonger_only = '--fishmonger-only' in sys.argv
    print("=== World & Merchant Cleanup WebGL Verifier (844x390) ===", flush=True)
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
            time.sleep(0.8)
            new_char_btn = page.locator('button[data-action="create-new"]').first
            if new_char_btn.count() > 0 and new_char_btn.is_visible():
                new_char_btn.click()
            page.wait_for_selector('[data-role="hud-root"]', timeout=60000)
            page.wait_for_selector('canvas.scene-canvas', timeout=60000)
            time.sleep(1.5)

            assert page.locator('.scene-fallback').count() == 0, "Unexpected .scene-fallback"
            assert page.locator('canvas.scene-canvas').count() >= 1, "Missing canvas.scene-canvas"

            hair_btn = page.locator('button[data-action="set-headgear"][data-id="hair"]').first
            if hair_btn.count() > 0 and hair_btn.is_visible():
                hair_btn.click()
            create_btn = page.locator('button[data-action="save-char-create"]').first
            if create_btn.count() > 0 and create_btn.is_visible():
                create_btn.click()
                wait_frames(page, 2)

            close_drawer = page.locator('button[data-action="close-drawer"]').first
            if close_drawer.count() > 0 and close_drawer.is_visible():
                close_drawer.click()

            # Programmatic live-scene livestock verification
            livestock = page.evaluate(
                """() => window.__ELDORIA_DEBUG__.getMonsters()
                    .filter(m => m.enemyId === 'chicken' || m.enemyId === 'meadow_cow')
                    .map(m => ({
                        spawnId: m.spawnId,
                        enemyId: m.enemyId,
                        homeX: m.homeX,
                        homeZ: m.homeZ,
                    }))"""
            )
            print(f"Live livestock count: {len(livestock)}", flush=True)
            for m in livestock:
                in_keep = abs(m['homeX']) < 20.5 and -15.0 <= m['homeZ'] <= 14.0
                assert not in_keep, f"Livestock {m['spawnId']} still inside Oakhaven Keep at ({m['homeX']}, {m['homeZ']})"
            print("Verified: zero chickens/cows in Oakhaven Keep.", flush=True)

            if fishmonger_only:
                set_camera_yaw(page, target_yaw=0.0)
                teleport(page, 89.0, 10.3, zoom=3.9, settle_frames=3)
                save_shot(page, '05e_dawnport_stall_fishmonger.png', 'Dawnport fishmonger stall (relocated to 89.0, 11.2)')
                teleport(page, 89.0, 11.2, zoom=8.0, settle_frames=2)
                save_shot(page, '05e2_dawnport_fishmonger_clearance.png', 'Dawnport fishmonger clearance vs pavilion awning')
            else:
                if not part2_only:
                    set_camera_yaw(page, target_yaw=0.0, pitch_dy=80)
                    teleport(page, 0.0, 0.5, zoom=14.0, settle_frames=3)
                    save_shot(page, '01_oakhaven_keep_courtyard.png', 'Oakhaven Keep courtyard overview')

                    teleport(page, 13.5, -7.8, zoom=8.5, settle_frames=2)
                    save_shot(page, '01b_oakhaven_training_yard.png', 'NE training dummy yard')

                    teleport(page, -12.0, -7.8, zoom=9.0, settle_frames=2)
                    save_shot(page, '02_oakhaven_market_overview.png', 'NW Market Square overview')

                    set_camera_yaw(page, target_yaw=-0.25)
                    teleport(page, -8.0, -7.8, zoom=3.5, settle_frames=2)
                    save_shot(page, '02c_oakhaven_stall_apothecary.png', 'Oakhaven apothecary stall')

                    set_camera_yaw(page, target_yaw=0.0, pitch_dy=80)
                    teleport(page, -43.0, 0.5, zoom=16.0, settle_frames=2)
                    save_shot(page, '03_farmstead_pens_overview.png', 'Rural Farmstead overview')

                    teleport(page, -42.0, -6.8, zoom=9.5, settle_frames=2)
                    save_shot(page, '03b_farmstead_cow_pen.png', 'Farmstead cow pen')

                # Unobstructed close-up of Oakhaven general stall (angled past wizard NPC)
                set_camera_yaw(page, target_yaw=0.58)
                teleport(page, -12.0, -8.6, zoom=3.7, settle_frames=2)
                save_shot(page, '02b_oakhaven_stall_general.png', 'Oakhaven general stall close-up')

                # Unobstructed close-up of Oakhaven provisions stall (from +X, inside gap before red stall)
                set_camera_yaw(page, target_yaw=1.45)
                teleport(page, -15.6, -8.0, zoom=2.35, settle_frames=2)
                save_shot(page, '02d_oakhaven_stall_provisions.png', 'Oakhaven provisions stall close-up')

                # Farmstead chicken pen (6 chickens)
                set_camera_yaw(page, target_yaw=0.0, pitch_dy=80)
                teleport(page, -42.0, 8.5, zoom=9.5, settle_frames=2)
                save_shot(page, '03c_farmstead_chicken_pen.png', 'Farmstead chicken pen (6 chickens)')

                # King's Road wooden bridge & removed westGateway arch site (44, 6)
                set_camera_yaw(page, target_yaw=-0.95)
                teleport(page, 52.0, -3.5, zoom=13.0, settle_frames=3)
                save_shot(page, '04_kings_road_bridge.png', "King's Road wooden bridge & approach")

                set_camera_yaw(page, target_yaw=-1.35)
                teleport(page, 44.0, 4.0, zoom=12.0, settle_frames=2)
                save_shot(page, '04b_kings_road_west_approach.png', 'Former westGateway arch site (44, 6) clear')

                # Dawnport West Avenue (blue magic_tree at 72,-2.5 & dawnportWestArch at 82,6 removed)
                set_camera_yaw(page, target_yaw=-1.3)
                teleport(page, 76.0, 3.0, zoom=13.0, settle_frames=2)
                save_shot(page, '05_dawnport_west_avenue.png', 'Dawnport West Ave (no blue tree or west arch)')

                # Dawnport cobblestone plaza
                set_camera_yaw(page, target_yaw=0.0, pitch_dy=60)
                teleport(page, 102.0, 8.0, zoom=14.0, settle_frames=2)
                save_shot(page, '05b_dawnport_plaza_center.png', 'Dawnport cobblestone plaza & stalls')

                # Dawnport stalls close-ups (hero placed behind counter so wares stay unobstructed!)
                set_camera_yaw(page, target_yaw=0.0)
                teleport(page, 114.2, 14.9, zoom=3.8, settle_frames=2)
                save_shot(page, '05c_dawnport_stall_armory.png', 'Dawnport armory stall (swords/shield/helmet)')

                teleport(page, 108.5, 14.9, zoom=3.8, settle_frames=2)
                save_shot(page, '05d_dawnport_stall_chandlery.png', 'Dawnport chandlery stall (general wares)')

                teleport(page, 89.0, 10.3, zoom=3.9, settle_frames=2)
                save_shot(page, '05e_dawnport_stall_fishmonger.png', 'Dawnport fishmonger stall (fish & ice bucket)')

                teleport(page, 122.0, -4.9, zoom=3.8, settle_frames=2)
                save_shot(page, '05f_dawnport_stall_artisan.png', 'Dawnport artisan stall (lantern/ingots/cloth/hammer)')

            assert page.locator('.scene-fallback').count() == 0, "Unexpected .scene-fallback at end"
            browser.close()
    finally:
        server.shutdown()

    print(
        f"New console errors: {len(console_errors)}, "
        f"Pre-existing NaN notes: {len(preexisting_nan_notes)}, "
        f"WebGL warnings: {len(console_warnings)}, "
        f"Page errors: {len(uncaught_errors)}, "
        f"HTTP errors: {len(http_errors)}",
        flush=True,
    )
    if console_errors or uncaught_errors or http_errors or console_warnings:
        raise SystemExit(1)
    print("PASS: World & merchant cleanup WebGL verification completed cleanly.", flush=True)


if __name__ == '__main__':
    run_verification()
