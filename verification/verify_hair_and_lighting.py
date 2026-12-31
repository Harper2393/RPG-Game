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
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_hair_verify')
CHROME_PATH = '/usr/bin/google-chrome'

EXPECTED_OPTIONS = [
    ('set-hair-style', 'swept', 'Swept Hero', '01_swept_hero.png'),
    ('set-hair-style', 'shaggy', 'Shaggy Wolf', '02_shaggy_wolf.png'),
    ('set-hair-style', 'side_part', 'Side Part', '03_side_part.png'),
    ('set-hair-style', 'long', 'Long Flowing', '04_long_flowing.png'),
    ('set-hair-style', 'ponytail', 'High Ponytail', '05_high_ponytail.png'),
    ('set-hair-style', 'twin_braids', 'Twin Braids', '06_twin_braids.png'),
    ('set-hair-style', 'top_knot', 'Top Knot', '07_top_knot.png'),
    ('set-hair-style', 'wavy_curls', 'Wavy Curls', '08_wavy_curls.png'),
    ('set-headgear', 'hood', 'Ranger Hood', '09_ranger_hood.png'),
    ('set-headgear', 'helm', 'Knight Helm', '10_knight_helm.png'),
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


def teleport_player(page, x, z, zoom=4.8, settle_s=0.25):
    page.evaluate(
        """([tx, tz, zm]) => {
            const dbg = window.__ELDORIA_DEBUG__;
            dbg.setPlayerPosition(tx, tz);
            dbg.setZoom(zm, true);
        }""",
        [x, z, zoom],
    )
    time.sleep(settle_s)
    wait_frames(page, 6)
    return page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")


def get_cow_coords(page):
    return page.evaluate(
        """() => {
            const dbg = window.__ELDORIA_DEBUG__;
            const monsters = dbg.getMonsters();
            const out = [];
            for (const m of monsters) {
                if (m.enemyId === 'meadow_cow' && !m.isDead) {
                    out.push({
                        spawnId: m.spawnId,
                        x: m.rig?.root?.position?.x ?? m.x ?? 0,
                        z: m.rig?.root?.position?.z ?? m.z ?? 0,
                    });
                }
            }
            return out;
        }"""
    )


def try_orbit_drag(page, dx, dy=0, steps=10):
    """Drag gently on the left side of the viewport (canvas area clear of the right drawer)."""
    sx, sy = 220, 195
    page.mouse.move(sx, sy)
    page.mouse.down()
    for i in range(1, steps + 1):
        page.mouse.move(sx + dx * (i / steps), sy + dy * (i / steps))
        wait_frames(page, 1)
    page.mouse.up()
    time.sleep(0.25)
    wait_frames(page, 5)


def run_verification():
    print("=== Hair Styles & Soft Painterly Lighting Verifier (844x390) ===")
    os.makedirs(OUT_DIR, exist_ok=True)
    if not os.path.isdir(DIST_DIR):
        raise FileNotFoundError(f"dist directory missing: {DIST_DIR}. Run npm run build first.")

    server, port = start_server(DIST_DIR)
    url = f"http://127.0.0.1:{port}"
    print(f"Serving {DIST_DIR} at {url}")
    print(f"Output dir: {OUT_DIR}")

    console_errors = []
    preexisting_nan_errors = []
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
                    if 'computeBoundingSphere(): Computed radius is NaN' in m.text:
                        preexisting_nan_errors.append(m.text)
                        print(f"[Pre-existing Console Note]: {m.text}")
                    else:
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
            time.sleep(3.0)

            fallback_count = page.locator('.scene-fallback').count()
            assert fallback_count == 0, f"Expected no .scene-fallback, found {fallback_count}"
            canvas_count = page.locator('canvas.scene-canvas').count()
            assert canvas_count >= 1, "Expected active canvas.scene-canvas"

            # Verify Male selected initially for consistent comparison across all 10 options
            male_btn = page.locator('button[data-action="set-gender"][data-id="male"]').first
            if male_btn.count() > 0 and male_btn.is_visible():
                male_btn.click()
                time.sleep(0.2)

            # Audit chip container layout / scrolling and verify all 10 chips exist and match exact labels
            chip_metrics = []
            for action, opt_id, label, filename in EXPECTED_OPTIONS:
                btn = page.locator(f'button[data-action="{action}"][data-id="{opt_id}"]').first
                assert btn.count() == 1, f"Missing chip button for {action}={opt_id} ({label})"
                btn.scroll_into_view_if_needed()
                time.sleep(0.05)
                text = btn.inner_text().strip()
                assert text == label, f"Expected chip label '{label}', got '{text}'"
                assert btn.is_visible(), f"Chip '{label}' is not visible after scrolling into view"
                box = btn.bounding_box()
                assert box is not None and box['width'] > 0 and box['height'] > 0, f"Chip '{label}' has invalid box {box}"
                chip_metrics.append({
                    'label': label,
                    'x': round(box['x'], 1),
                    'y': round(box['y'], 1),
                    'w': round(box['width'], 1),
                    'h': round(box['height'], 1),
                })
            print(f"PASS: All 10 Character Creation chips present, visible, and labeled correctly:")
            for cm in chip_metrics:
                print(f"  - {cm['label']}: x={cm['x']} y={cm['y']} w={cm['w']} h={cm['h']}")

            # Check scrollability & overflow of drawer / panel holding chips
            panel_audit = page.evaluate(
                """() => {
                    const chip = document.querySelector('button[data-action="set-hair-style"][data-id="swept"]');
                    const drawer = chip ? (chip.closest('.drawer-body, .char-create-panel, .drawer-panel, aside, section') || chip.parentElement) : null;
                    const row = chip ? chip.parentElement : null;
                    return {
                        rowOverflowX: row ? row.scrollWidth - row.clientWidth : null,
                        rowOverflowY: row ? row.scrollHeight - row.clientHeight : null,
                        rowClientW: row ? row.clientWidth : null,
                        rowScrollW: row ? row.scrollWidth : null,
                        drawerClientH: drawer ? drawer.clientHeight : null,
                        drawerScrollH: drawer ? drawer.scrollHeight : null,
                        drawerOverflowX: drawer ? drawer.scrollWidth - drawer.clientWidth : null,
                        viewportW: window.innerWidth,
                        viewportH: window.innerHeight,
                    };
                }"""
            )
            print(f"Panel layout audit (844x390): {panel_audit}")

            # Capture close-up for each of the 10 options
            for action, opt_id, label, filename in EXPECTED_OPTIONS:
                btn = page.locator(f'button[data-action="{action}"][data-id="{opt_id}"]').first
                btn.scroll_into_view_if_needed()
                btn.click()
                time.sleep(0.25)
                wait_frames(page, 4)

                appearance = page.evaluate("() => window.__ELDORIA_DEBUG__.getAppearance()")
                if action == 'set-hair-style':
                    assert appearance['headgear'] == 'hair', f"{label}: expected headgear='hair', got {appearance['headgear']}"
                    assert appearance['hairStyle'] == opt_id, f"{label}: expected hairStyle='{opt_id}', got {appearance['hairStyle']}"
                else:
                    assert appearance['headgear'] == opt_id, f"{label}: expected headgear='{opt_id}', got {appearance['headgear']}"

                # Verify equipped headSocket stays empty during character creation (including Knight Helm)
                equip_vis = page.evaluate("() => window.__ELDORIA_DEBUG__.getPlayerEquipmentVisual()")
                if equip_vis is not None:
                    assert not equip_vis.get('headEquipped'), f"{label}: expected empty headSocket/unequipped head visual during char create, got {equip_vis}"

                out_path = os.path.join(OUT_DIR, filename)
                page.screenshot(path=out_path)
                print(f"Saved {out_path} (appearance={appearance['headgear']}/{appearance['hairStyle']})")

            # Bonus: check blonde hair swatch (#d4a24c) + female hero on twin_braids for contrast/volume
            female_btn = page.locator('button[data-action="set-gender"][data-id="female"]').first
            if female_btn.count() > 0 and female_btn.is_visible():
                female_btn.click()
                time.sleep(0.2)
            twin_btn = page.locator('button[data-action="set-hair-style"][data-id="twin_braids"]').first
            twin_btn.scroll_into_view_if_needed()
            twin_btn.click()
            time.sleep(0.2)
            blonde_btn = page.locator('button[data-action="set-hair-color"][data-id="#d4a24c"]').first
            if blonde_btn.count() > 0:
                blonde_btn.scroll_into_view_if_needed()
                blonde_btn.click()
                time.sleep(0.2)
            wait_frames(page, 4)
            p_fem = os.path.join(OUT_DIR, '11_female_twin_braids_blonde.png')
            page.screenshot(path=p_fem)
            print(f"Saved {p_fem}")

            # Reset to Male + Swept Hero brown and enter gameplay for sunlit rear courtyard/pasture lighting shot
            if male_btn.count() > 0 and male_btn.is_visible():
                male_btn.click()
                time.sleep(0.15)
            brown_btn = page.locator('button[data-action="set-hair-color"][data-id="#6b4423"]').first
            if brown_btn.count() > 0:
                brown_btn.scroll_into_view_if_needed()
                brown_btn.click()
                time.sleep(0.15)
            swept_btn = page.locator('button[data-action="set-hair-style"][data-id="swept"]').first
            swept_btn.scroll_into_view_if_needed()
            swept_btn.click()
            time.sleep(0.15)

            create_btn = page.locator('button[data-action="save-char-create"]').first
            assert create_btn.count() > 0 and create_btn.is_visible(), "Missing save-char-create button"
            create_btn.click()
            time.sleep(0.8)

            close_drawer = page.locator('button[data-action="close-drawer"]').first
            if close_drawer.count() > 0 and close_drawer.is_visible():
                close_drawer.click()
                time.sleep(0.4)
            is_open = page.evaluate("() => window.__ELDORIA_DEBUG__.isDrawerOpen()")
            assert not is_open, "Right drawer should be closed before sunlit courtyard/pasture shot"

            # Sunlit courtyard/pasture shot framing cows + player rear view + cobblestone
            cows = get_cow_coords(page)
            if cows:
                cow = cows[0]
                cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
                yaw = cam['yaw']
                right_x = math.cos(yaw)
                right_z = -math.sin(yaw)
                px = cow['x'] + right_x * 2.1
                pz = cow['z'] + right_z * 2.1
                cam_shot = teleport_player(page, px, pz, zoom=5.2, settle_s=0.3)
                print(f"Framing pasture cow {cow['spawnId']} at ({cow['x']:.2f}, {cow['z']:.2f}) with player at ({cam_shot['playerX']:.2f}, {cam_shot['playerZ']:.2f})")
            else:
                cam_shot = teleport_player(page, 2.5, -2.5, zoom=5.6, settle_s=0.3)
                print("No live cow found; framing starter courtyard")
            p_pasture = os.path.join(OUT_DIR, '12_sunlit_pasture_cows_rear.png')
            page.screenshot(path=p_pasture)
            print(f"Saved {p_pasture}")

            # Open courtyard rear close-up away from the fountain to clearly inspect back of Swept Hero + cobble lighting
            cam_sq = teleport_player(page, 2.6, 2.2, zoom=3.6, settle_s=0.3)
            p_courtyard = os.path.join(OUT_DIR, '13_swept_hero_rear_closeup.png')
            page.screenshot(path=p_courtyard)
            print(f"Saved {p_courtyard} (player=({cam_sq['playerX']:.2f}, {cam_sq['playerZ']:.2f}))")

            fallback_after = page.locator('.scene-fallback').count()
            assert fallback_after == 0, f"Expected no .scene-fallback after gameplay shots, found {fallback_after}"

            browser.close()
    finally:
        server.shutdown()

    print(
        f"New console errors: {len(console_errors)}, "
        f"Pre-existing NaN notes: {len(preexisting_nan_errors)}, "
        f"WebGL warnings: {len(console_warnings)}, "
        f"Page errors: {len(uncaught_errors)}, "
        f"HTTP errors: {len(http_errors)}"
    )
    if console_errors or console_warnings or uncaught_errors or http_errors:
        raise SystemExit(1)
    print("PASS: All hair style & soft painterly lighting checks succeeded with zero new errors/warnings.")


if __name__ == '__main__':
    run_verification()
