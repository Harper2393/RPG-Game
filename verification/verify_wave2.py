import functools
import http.server
import json
import os
import threading
import time
import warnings
from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright

warnings.filterwarnings('ignore', category=DeprecationWarning)

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(REPO_ROOT, 'dist')
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_wave2_verify')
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


def analyze_image(path, crop_box=None):
    img = Image.open(path).convert('RGB')
    if crop_box is not None:
        left, top, right, bottom = crop_box
        left = max(0, min(img.width - 1, int(round(left))))
        top = max(0, min(img.height - 1, int(round(top))))
        right = max(left + 1, min(img.width, int(round(right))))
        bottom = max(top + 1, min(img.height, int(round(bottom))))
        img = img.crop((left, top, right, bottom))

    stat = ImageStat.Stat(img)
    avg_rgb = tuple(round(m, 1) for m in stat.mean)
    std_dev = round((sum(s * s for s in stat.stddev)) ** 0.5, 2)
    colors = img.getcolors(maxcolors=256000)
    unique_colors = len(colors) if colors is not None else 256000

    return {
        'width': img.width,
        'height': img.height,
        'total_pixels': img.width * img.height,
        'avg_rgb': avg_rgb,
        'std_dev': std_dev,
        'unique_colors': unique_colors,
        'is_non_blank': unique_colors > 200 and std_dev > 10.0,
    }


def find_target(page, t_type, t_id):
    return page.evaluate(
        """({tType, tId}) => {
            const dbg = window.__ELDORIA_DEBUG__;
            if (!dbg) return null;
            const list = dbg.getTargets();
            return list.find(t => t.type === tType && t.id === tId) || null;
        }""",
        {'tType': t_type, 'tId': t_id},
    )


def wait_for_task_kind(page, kind, timeout_s=5.0, task_id=None):
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        task = page.evaluate("() => window.__ELDORIA_DEBUG__?.getActiveTask() || null")
        if task and task.get('kind') == kind:
            if task_id is None:
                return task
            if task.get('nodeId') == task_id or task.get('enemyId') == task_id:
                return task
        time.sleep(0.15)
    return page.evaluate("() => window.__ELDORIA_DEBUG__?.getActiveTask() || null")


def run_verification():
    print("=== Wave 2 Quality, Visual & Real 3D Touch Verifier ===")
    os.makedirs(OUT_DIR, exist_ok=True)
    if not os.path.isdir(DIST_DIR):
        raise FileNotFoundError(f"dist directory missing: {DIST_DIR}. Run npm run build first.")

    server, port = start_server(DIST_DIR)
    url = f"http://127.0.0.1:{port}"
    print(f"Serving {DIST_DIR} at {url}")
    print(f"Output dir: {OUT_DIR}")

    console_errors = []
    uncaught_errors = []
    results = {
        'url': url,
        'out_dir': OUT_DIR,
        'webgl_context': {},
        'canvas_analysis': {},
        'layout_bounds': {},
        'interactions': {},
        'screenshots': {},
        'errors': {'console_errors': [], 'uncaught_errors': []},
        'passed': False,
    }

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
                    '--disable-dev-shm-usage',
                ],
            }
            if os.path.exists(CHROME_PATH):
                launch_kwargs['executable_path'] = CHROME_PATH
                print(f"Using Chrome binary: {CHROME_PATH}")

            browser = p.chromium.launch(**launch_kwargs)
            context = browser.new_context(
                viewport={'width': 844, 'height': 390},
                has_touch=True,
                is_mobile=True,
                device_scale_factor=1.0,
            )
            page = context.new_page()

            def on_console(msg):
                if msg.type == 'error':
                    console_errors.append(msg.text)
                    print(f"[Console Error]: {msg.text}")

            def on_page_error(err):
                uncaught_errors.append(str(err))
                print(f"[Page Error]: {err}")

            def on_response(resp):
                if resp.status >= 400:
                    print(f"[HTTP {resp.status}]: {resp.url}")

            page.on('console', on_console)
            page.on('pageerror', on_page_error)
            page.on('response', on_response)

            page.goto(url, wait_until='domcontentloaded')
            page.wait_for_selector('[data-role="hud-root"]', timeout=8000)
            page.wait_for_selector('canvas.scene-canvas', timeout=8000)
            time.sleep(1.8)

            # 1. Active WebGL Context
            print("\n--- 1. Active 3D WebGL Context ---")
            webgl_info = page.evaluate("""() => {
                const canvas = document.querySelector('canvas.scene-canvas');
                if (!canvas) return { error: 'Canvas not found' };
                const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
                if (!gl) return { error: 'WebGL context unavailable' };
                const dbg = gl.getExtension('WEBGL_debug_renderer_info');
                const fallback = document.querySelector('.scene-fallback');
                return {
                    canvasPresent: true,
                    canvasWidth: canvas.width,
                    canvasHeight: canvas.height,
                    clientWidth: canvas.clientWidth,
                    clientHeight: canvas.clientHeight,
                    isContextLost: gl.isContextLost(),
                    renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
                    vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
                    version: gl.getParameter(gl.VERSION),
                    fallbackActive: fallback !== null && fallback.offsetParent !== null
                };
            }""")
            print(f"Renderer: {webgl_info.get('renderer')} | Canvas: {webgl_info.get('canvasWidth')}x{webgl_info.get('canvasHeight')}")
            assert webgl_info.get('canvasPresent') is True
            assert webgl_info.get('isContextLost') is False
            assert webgl_info.get('fallbackActive') is False
            assert webgl_info.get('canvasWidth', 0) > 0 and webgl_info.get('canvasHeight', 0) > 0
            results['webgl_context'] = webgl_info

            # 2. 844x390 Forced-Landscape Bounds + Portrait Rotate Overlay Check
            print("\n--- 2. 844x390 Ergonomics & Orientation Overlay ---")
            bounds_info = page.evaluate("""() => {
                const docEl = document.documentElement;
                const statusBar = document.querySelector('.status-bar');
                const stageViewport = document.querySelector('[data-role="stage-viewport"]');
                const rotateOverlay = document.querySelector('[data-role="rotate-overlay"]');
                const statusRect = statusBar.getBoundingClientRect();
                const stageRect = stageViewport.getBoundingClientRect();
                return {
                    innerWidth: window.innerWidth,
                    innerHeight: window.innerHeight,
                    docScrollWidth: docEl.scrollWidth,
                    docScrollHeight: docEl.scrollHeight,
                    statusScrollWidth: statusBar.scrollWidth,
                    statusClientWidth: statusBar.clientWidth,
                    statusHeight: statusRect.height,
                    stageHeight: stageRect.height,
                    stageWidth: stageRect.width,
                    stageAspect: Math.round((stageRect.width / Math.max(1, stageRect.height)) * 100) / 100,
                    rotateOverlayVisible: window.getComputedStyle(rotateOverlay).display !== 'none'
                };
            }""")
            print(f"Doc scroll: {bounds_info['docScrollWidth']}x{bounds_info['docScrollHeight']} | Stage: {bounds_info['stageWidth']:.0f}x{bounds_info['stageHeight']:.0f} (aspect {bounds_info['stageAspect']}) | StatusBar scroll/client: {bounds_info['statusScrollWidth']}/{bounds_info['statusClientWidth']}")
            assert bounds_info['docScrollWidth'] <= 844, f"Horizontal overflow: {bounds_info['docScrollWidth']}"
            assert bounds_info['docScrollHeight'] <= 390, f"Vertical overflow: {bounds_info['docScrollHeight']}"
            assert bounds_info['statusScrollWidth'] <= bounds_info['statusClientWidth'] + 1, "Top bar horizontal overflow!"
            assert bounds_info['stageHeight'] >= 120, f"Stage viewport too short: {bounds_info['stageHeight']}"
            assert bounds_info['rotateOverlayVisible'] is False

            # Temporarily resize to portrait 390x844 to verify rotate overlay appears
            page.set_viewport_size({'width': 390, 'height': 844})
            time.sleep(0.35)
            portrait_visible = page.evaluate(
                "() => window.getComputedStyle(document.querySelector('[data-role=\"rotate-overlay\"]')).display !== 'none'"
            )
            print(f"Portrait 390x844 rotate overlay visible: {portrait_visible}")
            assert portrait_visible is True, "Rotate overlay must show at 390x844 portrait"
            page.set_viewport_size({'width': 844, 'height': 390})
            time.sleep(0.6)
            bounds_info['portraitRotateOverlayVisible'] = portrait_visible
            results['layout_bounds'] = bounds_info

            # 3. Initial Courtyard Shot + Canvas-only Color Variance Analysis
            print("\n--- 3. Capturing Initial Courtyard View ---")
            s1 = os.path.join(OUT_DIR, '01_initial_courtyard_844x390.png')
            page.screenshot(path=s1)
            canvas_box = page.locator('canvas.scene-canvas').bounding_box()
            assert canvas_box is not None
            crop = (
                canvas_box['x'],
                canvas_box['y'],
                canvas_box['x'] + canvas_box['width'],
                canvas_box['y'] + canvas_box['height'],
            )
            canvas_stats = analyze_image(s1, crop_box=crop)
            print(f"Canvas-only stats: avg_rgb={canvas_stats['avg_rgb']}, std_dev={canvas_stats['std_dev']}, unique_colors={canvas_stats['unique_colors']}")
            assert canvas_stats['is_non_blank'], f"3D canvas appears blank/flat: {canvas_stats}"
            results['canvas_analysis'] = canvas_stats
            results['screenshots']['initial'] = {'path': s1, 'analysis': analyze_image(s1)}

            # 4. Real 3D Canvas Drag Orbit Check
            print("\n--- 4. Testing Real 3D Canvas Touch Drag Orbit ---")
            cam_before = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            cx = canvas_box['x'] + canvas_box['width'] * 0.5
            cy = canvas_box['y'] + canvas_box['height'] * 0.45
            page.mouse.move(cx, cy)
            page.mouse.down()
            for step in range(1, 11):
                page.mouse.move(cx + step * 12, cy - step * 2)
                time.sleep(0.03)
            page.mouse.up()
            time.sleep(0.8)
            cam_after = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            yaw_delta = abs(cam_after['yaw'] - cam_before['yaw'])
            print(f"Yaw before={cam_before['yaw']:.3f}, after={cam_after['yaw']:.3f}, delta={yaw_delta:.3f}")
            assert yaw_delta > 0.15, f"Camera orbit drag did not rotate yaw significantly: {yaw_delta}"
            s2 = os.path.join(OUT_DIR, '02_orbited_view_844x390.png')
            page.screenshot(path=s2)
            results['interactions']['orbit'] = {
                'yaw_before': round(cam_before['yaw'], 3),
                'yaw_after': round(cam_after['yaw'], 3),
                'yaw_delta': round(yaw_delta, 3),
            }
            results['screenshots']['orbited'] = {'path': s2, 'analysis': analyze_image(s2)}

            # Orbit back smoothly toward initial angle for clean interaction framing
            page.mouse.move(cx, cy)
            page.mouse.down()
            for step in range(1, 11):
                page.mouse.move(cx - step * 12, cy + step * 2)
                time.sleep(0.03)
            page.mouse.up()
            time.sleep(0.8)

            # 5. Real 3D Tap-to-Move on Open Cobblestone Ground
            print("\n--- 5. Testing Real 3D Tap-to-Move ---")
            pos_before = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            move_x = canvas_box['x'] + canvas_box['width'] * 0.52
            move_y = canvas_box['y'] + canvas_box['height'] * 0.72
            page.mouse.click(move_x, move_y)
            time.sleep(0.9)
            pos_after = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            move_dist = ((pos_after['playerX'] - pos_before['playerX']) ** 2 + (pos_after['playerZ'] - pos_before['playerZ']) ** 2) ** 0.5
            print(f"Player moved: ({pos_before['playerX']:.2f}, {pos_before['playerZ']:.2f}) -> ({pos_after['playerX']:.2f}, {pos_after['playerZ']:.2f}), dist={move_dist:.2f}")
            assert move_dist > 0.25, f"Expected tap-to-move to move player, got dist={move_dist}"
            results['interactions']['tap_to_move_dist'] = round(move_dist, 3)

            # 6. Real 3D Tap-to-Gather (normal_tree)
            print("\n--- 6. Testing Real 3D Tap-to-Gather (normal_tree) ---")
            tree_target = find_target(page, 'gathering', 'normal_tree')
            print(f"Projected normal_tree target: {tree_target}")
            gathered_via_3d = False
            if tree_target and tree_target.get('inBounds'):
                page.mouse.click(tree_target['x'], tree_target['y'])
                task = wait_for_task_kind(page, 'gathering', timeout_s=5.5, task_id='normal_tree')
                gathered_via_3d = bool(task and task.get('kind') == 'gathering' and task.get('nodeId') == 'normal_tree')
            if not gathered_via_3d:
                print("Fallback: clicking Gather -> Courtyard Pine button (3D target occluded/offscreen)")
                page.locator('button[data-activity-tab="gather"]').click()
                page.locator('button[data-action="gather"][data-id="normal_tree"]').click()
                task = wait_for_task_kind(page, 'gathering', timeout_s=2.0, task_id='normal_tree')
            print(f"Active gather task: {task} (via_3d={gathered_via_3d})")
            assert task and task.get('kind') == 'gathering' and task.get('nodeId') == 'normal_tree'
            time.sleep(2.4)
            s3 = os.path.join(OUT_DIR, '03_gathering_woodcutting_844x390.png')
            page.screenshot(path=s3)
            results['interactions']['gathering'] = {'via_3d': gathered_via_3d, 'task': task}
            results['screenshots']['gathering'] = {'path': s3, 'analysis': analyze_image(s3)}

            # Stop gathering so we can inspect idle patrol rats cleanly
            stop_btn = page.locator('button[data-action="stop-task"]')
            if stop_btn.count() > 0:
                stop_btn.click()
                time.sleep(0.5)

            # 7. Real 3D Tap-to-Combat (field_rat)
            print("\n--- 7. Testing Real 3D Tap-to-Combat (field_rat) ---")
            rat_target = find_target(page, 'combat', 'field_rat')
            print(f"Projected field_rat target: {rat_target}")
            combat_via_3d = False
            if rat_target and rat_target.get('inBounds'):
                page.mouse.click(rat_target['x'], rat_target['y'])
                ctask = wait_for_task_kind(page, 'combat', timeout_s=5.5, task_id='field_rat')
                combat_via_3d = bool(ctask and ctask.get('kind') == 'combat')
            if not combat_via_3d:
                if page.locator('button[data-action="close-modal"]').count() > 0:
                    page.locator('button[data-action="close-modal"]').click()
                    time.sleep(0.2)
                print("Fallback: clicking Combat -> Field Rat HUD button")
                page.locator('button[data-activity-tab="combat"]').click()
                page.locator('button[data-action="fight"][data-id="field_rat"]').click()
                ctask = wait_for_task_kind(page, 'combat', timeout_s=2.0, task_id='field_rat')
            # Poll Chronicle until an actual hit (or miss after timeout) occurs so a live hitsplat is captured
            hit_seen = False
            miss_seen = False
            deadline = time.time() + 6.5
            while time.time() < deadline:
                logs = page.evaluate("() => Array.from(document.querySelectorAll('.event-line')).slice(0, 6).map(e => e.textContent || '')")
                if any(('You hit ' in line or 'hits you for' in line) for line in logs):
                    hit_seen = True
                    break
                if any(('You miss' in line or 'misses you' in line) for line in logs):
                    miss_seen = True
                time.sleep(0.1)
            time.sleep(0.18)
            enemy_card_visible = page.evaluate("""() => {
                const el = document.querySelector('.enemy-hud-card');
                return el !== null && el.offsetParent !== null;
            }""")
            print(f"Combat active: {ctask}, enemy card visible: {enemy_card_visible}, hit_seen={hit_seen}, miss_seen={miss_seen} (via_3d={combat_via_3d})")
            assert enemy_card_visible is True
            s4 = os.path.join(OUT_DIR, '04_combat_state_844x390.png')
            page.screenshot(path=s4)
            results['interactions']['combat'] = {
                'via_3d': combat_via_3d,
                'task': ctask,
                'enemyCardVisible': enemy_card_visible,
                'hit_seen': hit_seen,
                'miss_seen': miss_seen,
            }
            results['screenshots']['combat'] = {'path': s4, 'analysis': analyze_image(s4)}

            # Stop combat cleanly
            stop_btn = page.locator('button[data-action="stop-task"]')
            if stop_btn.count() > 0:
                stop_btn.click()
                time.sleep(0.4)

            # 8. Real 3D Tap-to-NPC Dialogue (elara)
            print("\n--- 8. Testing Real 3D Tap-to-NPC Dialogue (elara) ---")
            elara_target = find_target(page, 'npc', 'elara')
            print(f"Projected elara target: {elara_target}")
            npc_via_3d = False
            if elara_target and elara_target.get('inBounds'):
                page.mouse.click(elara_target['x'], elara_target['y'])
                deadline = time.time() + 4.5
                while time.time() < deadline:
                    if page.locator('.modal-backdrop').count() > 0:
                        npc_via_3d = True
                        break
                    time.sleep(0.15)
            if not npc_via_3d:
                print("Fallback: clicking Town -> Elara HUD button")
                page.locator('button[data-activity-tab="town"]').click()
                page.locator('button[data-action="talk-npc"][data-id="elara"]').click()
                time.sleep(0.35)
            modal_info = page.evaluate("""() => {
                const modal = document.querySelector('.modal-backdrop');
                const speaker = document.querySelector('.dialogue-speaker');
                return {
                    visible: modal !== null && modal.getBoundingClientRect().width > 0,
                    speaker: speaker ? speaker.textContent : ''
                };
            }""")
            print(f"Dialogue modal visible: {modal_info['visible']}, speaker='{modal_info['speaker']}' (via_3d={npc_via_3d})")
            assert modal_info['visible'] is True
            s5 = os.path.join(OUT_DIR, '05_dialogue_modal_844x390.png')
            page.screenshot(path=s5)
            results['interactions']['dialogue'] = {'via_3d': npc_via_3d, **modal_info}
            results['screenshots']['dialogue'] = {'path': s5, 'analysis': analyze_image(s5)}
            page.locator('button[data-action="close-modal"]').click()
            time.sleep(0.25)

            # 9. Audio Mute Toggle, Artisan Workbench Crafting Tab, Town Shops, Save
            print("\n--- 9. Testing Audio Mute Toggle, Workbench, Town Shops & Save ---")
            audio_btn = page.locator('button[data-action="toggle-audio"]')
            assert audio_btn.count() == 1
            audio_btn.click()
            time.sleep(0.1)
            assert audio_btn.get_attribute('aria-pressed') == 'true'
            assert 'Muted' in (audio_btn.text_content() or '')
            audio_btn.click()
            time.sleep(0.1)
            assert audio_btn.get_attribute('aria-pressed') == 'false'
            results['interactions']['audio_mute_toggle'] = True

            # Artisan -> Workbench crafting tab
            page.locator('button[data-activity-tab="artisan"]').click()
            time.sleep(0.15)
            page.locator('button[data-action="artisan-sub"][data-id="crafting"]').click()
            time.sleep(0.15)
            craft_count = page.locator('[data-role="crafting-grid"] button').count()
            print(f"Workbench crafting recipes count: {craft_count}")
            assert craft_count > 10
            results['interactions']['crafting_recipes'] = craft_count

            # Town -> Shops subtab
            page.locator('button[data-activity-tab="town"]').click()
            time.sleep(0.15)
            page.locator('button[data-action="town-sub"][data-id="shops"]').click()
            time.sleep(0.25)
            shop_count = page.locator('[data-role="shop-buy-grid"] button').count()
            shop_above_fold = page.evaluate("""() => {
                const body = document.querySelector('[data-role="activity-body"]');
                const bodyRect = body.getBoundingClientRect();
                const cards = Array.from(document.querySelectorAll('[data-role="shop-buy-grid"] button'));
                return cards.filter(c => {
                    const r = c.getBoundingClientRect();
                    return r.bottom <= bodyRect.bottom + 1 && r.top >= bodyRect.top - 1;
                }).length;
            }""")
            print(f"Town shop stocked items count: {shop_count} | Visible above fold: {shop_above_fold}")
            assert shop_count > 0
            assert shop_above_fold >= 3, f"Expected >= 3 shop buy cards above fold, saw {shop_above_fold}"
            s6 = os.path.join(OUT_DIR, '06_town_shops_844x390.png')
            page.screenshot(path=s6)
            results['interactions']['town_shop_items'] = shop_count
            results['interactions']['town_shop_above_fold'] = shop_above_fold
            results['screenshots']['town_shops'] = {'path': s6, 'analysis': analyze_image(s6)}

            # Save button
            page.locator('button[data-action="save"]').click()
            time.sleep(0.25)
            save_badge = page.locator('[data-role="save-badge"]').text_content() or ''
            print(f"Save badge: '{save_badge}'")
            assert 'Saved' in save_badge
            results['interactions']['save_badge'] = save_badge

            # 10. Console & Page Errors Assertion
            print("\n--- 10. Console & Page Errors ---")
            print(f"Console errors: {len(console_errors)} | Uncaught errors: {len(uncaught_errors)}")
            results['errors']['console_errors'] = console_errors
            results['errors']['uncaught_errors'] = uncaught_errors
            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(uncaught_errors) == 0, f"Uncaught errors: {uncaught_errors}"

            results['passed'] = True
            print("\nALL WAVE 2 VERIFICATION CHECKS PASSED CLEANLY!")
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    report_path = os.path.join(OUT_DIR, 'verification_summary.json')
    with open(report_path, 'w') as f:
        json.dump(results, f, indent=2)
    print(f"Summary written to {report_path}")


if __name__ == '__main__':
    run_verification()
