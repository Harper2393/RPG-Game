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
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_tp_verify')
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

    pixels = img.getdata()
    total = len(pixels)
    blown_out = sum(1 for r, g, b in pixels if r >= 248 and g >= 248 and b >= 248)
    crushed_black = sum(1 for r, g, b in pixels if r <= 6 and g <= 6 and b <= 6)
    blown_out_pct = round(100.0 * blown_out / max(1, total), 2)
    crushed_black_pct = round(100.0 * crushed_black / max(1, total), 2)

    return {
        'width': img.width,
        'height': img.height,
        'total_pixels': img.width * img.height,
        'avg_rgb': avg_rgb,
        'std_dev': std_dev,
        'unique_colors': unique_colors,
        'blown_out_pct': blown_out_pct,
        'crushed_black_pct': crushed_black_pct,
        'is_non_blank': unique_colors > 200 and std_dev > 10.0,
    }


def get_clickable_targets(page, t_types):
    return page.evaluate(
        """(tTypes) => {
            const dbg = window.__ELDORIA_DEBUG__;
            if (!dbg) return [];
            const typeSet = new Set(tTypes);
            const list = dbg.getTargets();
            return list
              .filter(t => typeSet.has(t.type) && t.inBounds)
              .map(t => {
                const el = document.elementFromPoint(t.x, t.y);
                return {
                  ...t,
                  hitTag: el ? el.tagName : null,
                  hitClass: el ? String(el.className || '') : '',
                  isCanvasUnobstructed: !!(el && el.tagName === 'CANVAS' && el.classList.contains('scene-canvas'))
                };
              });
        }""",
        t_types,
    )


def wait_for_camera_distance(page, predicate, timeout_s=35.0):
    deadline = time.time() + timeout_s
    last = None
    while time.time() < deadline:
        last = page.evaluate("() => window.__ELDORIA_DEBUG__?.getCameraState() || null")
        if last and predicate(last):
            return last
        time.sleep(0.2)
    return last


def wait_for_task_kind(page, kind, timeout_s=10.0, task_id=None):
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
    print("=== Twilight Princess Overhaul & Camera Zoom Verifier (844x390) ===")
    os.makedirs(OUT_DIR, exist_ok=True)
    if not os.path.isdir(DIST_DIR):
        raise FileNotFoundError(f"dist directory missing: {DIST_DIR}. Run npm run build first.")

    server, port = start_server(DIST_DIR)
    url = f"http://127.0.0.1:{port}"
    print(f"Serving {DIST_DIR} at {url}")
    print(f"Output dir: {OUT_DIR}")

    console_errors = []
    console_warnings = []
    webgl_warnings = []
    uncaught_errors = []
    http_errors = []
    results = {
        'url': url,
        'out_dir': OUT_DIR,
        'webgl_context': {},
        'viewport_bounds': {},
        'hud_invariants': {},
        'camera_checks': {},
        'character_creation': {},
        'npc_dialogue': {},
        'combat': {},
        'artisan_workbench': {},
        'screenshots': {},
        'errors': {
            'console_errors': [],
            'console_warnings': [],
            'webgl_warnings': [],
            'uncaught_errors': [],
            'http_errors': [],
        },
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
                txt = msg.text
                if msg.type == 'error':
                    console_errors.append(txt)
                    print(f"[Console Error]: {txt}")
                elif msg.type == 'warning':
                    console_warnings.append(txt)
                    low = txt.lower()
                    if any(k in low for k in ('webgl', 'shader', 'three', 'gl_', 'program', 'glsl', 'twilight')):
                        webgl_warnings.append(txt)
                        print(f"[WebGL Warning]: {txt}")

            def on_page_error(err):
                uncaught_errors.append(str(err))
                print(f"[Page Error]: {err}")

            def on_response(resp):
                if resp.status >= 400:
                    entry = f"HTTP {resp.status}: {resp.url}"
                    http_errors.append(entry)
                    print(f"[{entry}]")

            page.on('console', on_console)
            page.on('pageerror', on_page_error)
            page.on('response', on_response)

            t_nav = time.time()
            page.goto(url, wait_until='domcontentloaded', timeout=60000)
            page.wait_for_selector('[data-role="hud-root"]', timeout=60000)
            page.wait_for_selector('canvas.scene-canvas', timeout=60000)
            startup_s = round(time.time() - t_nav, 2)
            print(f"Startup hud-root & canvas visible in {startup_s}s")
            results['startup_seconds'] = startup_s
            # Let SwiftShader compile 1024x1024 procedural textures + custom TwilightShader + bloom
            time.sleep(3.5)

            # 1. Active WebGL 2.0 Context & GLSL Error Check
            print("\n--- 1. Active WebGL 2.0 Context ---")
            webgl_info = page.evaluate("""() => {
                const canvas = document.querySelector('canvas.scene-canvas');
                if (!canvas) return { error: 'Canvas not found' };
                const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
                if (!gl) return { error: 'WebGL context unavailable' };
                const dbg = gl.getExtension('WEBGL_debug_renderer_info');
                const fallback = document.querySelector('.scene-fallback');
                const isWebGL2 = (typeof WebGL2RenderingContext !== 'undefined') && (gl instanceof WebGL2RenderingContext);
                return {
                    canvasPresent: true,
                    isWebGL2,
                    canvasWidth: canvas.width,
                    canvasHeight: canvas.height,
                    clientWidth: canvas.clientWidth,
                    clientHeight: canvas.clientHeight,
                    contextLost: gl.isContextLost(),
                    renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
                    vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
                    version: gl.getParameter(gl.VERSION),
                    shadingLanguageVersion: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
                    glError: gl.getError(),
                    fallbackActive: fallback !== null && fallback.offsetParent !== null
                };
            }""")
            print(
                f"WebGL2={webgl_info.get('isWebGL2')} | Renderer={webgl_info.get('renderer')} | "
                f"Canvas={webgl_info.get('canvasWidth')}x{webgl_info.get('canvasHeight')} | "
                f"contextLost={webgl_info.get('contextLost')} | fallbackActive={webgl_info.get('fallbackActive')} | "
                f"glError={webgl_info.get('glError')}"
            )
            assert webgl_info.get('canvasPresent') is True
            assert webgl_info.get('isWebGL2') is True
            assert webgl_info.get('contextLost') is False
            assert webgl_info.get('fallbackActive') is False
            assert webgl_info.get('glError') == 0, f"Unexpected GL error: {webgl_info.get('glError')}"
            results['webgl_context'] = webgl_info

            # 2. Exact 844x390 Edge-to-Edge Viewport & Zero Bottom Menus
            print("\n--- 2. Edge-to-Edge 844x390 Viewport & HUD Invariants ---")
            bounds_info = page.evaluate("""() => {
                const docEl = document.documentElement;
                const stage = document.querySelector('.stage-viewport');
                const canvas = document.querySelector('canvas.scene-canvas');
                const rotateOverlay = document.querySelector('[data-role="rotate-overlay"]');
                const sRect = stage ? stage.getBoundingClientRect() : null;
                const cRect = canvas ? canvas.getBoundingClientRect() : null;
                return {
                    innerWidth: window.innerWidth,
                    innerHeight: window.innerHeight,
                    scrollWidth: docEl.scrollWidth,
                    scrollHeight: docEl.scrollHeight,
                    stageRect: sRect ? { left: sRect.left, top: sRect.top, width: sRect.width, height: sRect.height } : null,
                    canvasRect: cRect ? { left: cRect.left, top: cRect.top, width: cRect.width, height: cRect.height } : null,
                    rotateOverlayVisible: rotateOverlay ? window.getComputedStyle(rotateOverlay).display !== 'none' : false,
                };
            }""")
            print(f"scroll={bounds_info['scrollWidth']}x{bounds_info['scrollHeight']} | canvas={bounds_info['canvasRect']}")
            assert bounds_info['scrollWidth'] == 844 and bounds_info['scrollHeight'] == 390
            for key in ('stageRect', 'canvasRect'):
                r = bounds_info[key]
                assert r and r['width'] == 844 and r['height'] == 390 and r['left'] == 0 and r['top'] == 0
            assert bounds_info['rotateOverlayVisible'] is False
            results['viewport_bounds'] = bounds_info

            hud_invariants = page.evaluate("""() => ({
                fightBtnCount: document.querySelectorAll('button[data-action="fight"]').length,
                gatherBtnCount: document.querySelectorAll('button[data-action="gather"]').length,
                lowerStripPresent: document.querySelector('.lower-strip') !== null,
                drawerOpenInitial: window.__ELDORIA_DEBUG__?.isDrawerOpen() ?? null,
                rightRailTabCount: document.querySelectorAll('.right-rail button[data-tab]').length,
                heroNameBtnText: document.querySelector('button[data-role="hero-name-btn"]')?.textContent?.trim() || '',
                startupTick: document.querySelector('[data-role="tick-label"]')?.textContent || '',
            })""")
            print(f"HUD invariants: {hud_invariants}")
            assert hud_invariants['fightBtnCount'] == 0
            assert hud_invariants['gatherBtnCount'] == 0
            assert hud_invariants['lowerStripPresent'] is False
            assert hud_invariants['drawerOpenInitial'] is False
            assert hud_invariants['rightRailTabCount'] == 6
            results['hud_invariants'] = hud_invariants

            # 3. Zoom-out clamp (14.0 units) + scroll wheel out test
            print("\n--- 3. Zoom-Out Clamp (14.0u) ---")
            page.evaluate("() => window.__ELDORIA_DEBUG__.setFocusMode('gameplay', undefined, true)")
            page.mouse.move(422, 195)
            for _ in range(8):
                page.mouse.wheel(0, 600)
                time.sleep(0.06)
            wheel_out_state = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            page.evaluate("() => window.__ELDORIA_DEBUG__.setZoom(20, true)")
            time.sleep(0.6)
            wide_state = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print(f"After wheel out: targetDistance={wheel_out_state['targetDistance']:.3f}, dist={wheel_out_state['distance']:.3f}")
            print(f"After setZoom(20, true): dist={wide_state['distance']:.3f}, pitch={wide_state['pitch']:.3f}, lookAtY={wide_state['lookAtY']:.3f}")
            assert abs(wheel_out_state['targetDistance'] - 14.0) <= 0.05, f"Wheel out did not clamp to 14.0: {wheel_out_state}"
            assert abs(wide_state['distance'] - 14.0) <= 0.05, f"Expected distance 14.0, got {wide_state}"

            s1 = os.path.join(OUT_DIR, '01_wide_tactical_14u_844x390.png')
            page.screenshot(path=s1)
            s1_stats = analyze_image(s1)
            print(f"01_wide stats: avg_rgb={s1_stats['avg_rgb']}, std={s1_stats['std_dev']}, colors={s1_stats['unique_colors']}, blown={s1_stats['blown_out_pct']}%, black={s1_stats['crushed_black_pct']}%")
            assert s1_stats['is_non_blank']
            results['screenshots']['01_wide_tactical_14u'] = {'path': s1, 'analysis': s1_stats}
            results['camera_checks']['wheel_out'] = wheel_out_state
            results['camera_checks']['wide_14u'] = wide_state

            # 4. Smooth wheel zoom-in + Dual-PointerEvent pinch + pinchZoom + clamp 2.2u
            print("\n--- 4. Wheel Zoom-In, Pinch-to-Zoom & Clamp (2.2u) ---")
            page.mouse.move(422, 195)
            for _ in range(18):
                page.mouse.wheel(0, -450)
                time.sleep(0.05)
            wheel_in_state = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print(f"After wheel zoom-in: targetDistance={wheel_in_state['targetDistance']:.3f}, pitch={wheel_in_state['pitch']:.3f}")
            assert abs(wheel_in_state['targetDistance'] - 2.2) <= 0.05, f"Wheel zoom-in expected ~2.2, got {wheel_in_state}"

            # Reset to 8.0 and test synthetic dual-PointerEvent pinch inward/outward
            page.evaluate("() => window.__ELDORIA_DEBUG__.setZoom(8.0, true)")
            time.sleep(0.2)
            pointer_pinch_state = page.evaluate("""() => {
                const c = document.querySelector('canvas.scene-canvas');
                const mk = (type, id, x, y) => new PointerEvent(type, {
                    pointerId: id,
                    pointerType: 'touch',
                    clientX: x,
                    clientY: y,
                    bubbles: true,
                    cancelable: true
                });
                c.dispatchEvent(mk('pointerdown', 11, 360, 195));
                c.dispatchEvent(mk('pointerdown', 12, 480, 195));
                // Spread fingers from 120px apart to 240px apart -> zoom in by 2x (8.0 -> 4.0)
                c.dispatchEvent(mk('pointermove', 11, 300, 195));
                c.dispatchEvent(mk('pointermove', 12, 540, 195));
                const mid = window.__ELDORIA_DEBUG__.getCameraState();
                // Release both
                c.dispatchEvent(mk('pointerup', 11, 300, 195));
                c.dispatchEvent(mk('pointerup', 12, 540, 195));
                return mid;
            }""")
            print(f"After dual-PointerEvent pinch spread 2x: targetDistance={pointer_pinch_state['targetDistance']:.3f}")
            assert 3.5 <= pointer_pinch_state['targetDistance'] <= 4.5, f"Dual-pointer pinch unexpected: {pointer_pinch_state}"

            # Also verify debug pinchZoom(scale)
            page.evaluate("() => window.__ELDORIA_DEBUG__.pinchZoom(2.0)")
            dbg_pinch_state = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print(f"After pinchZoom(2.0): targetDistance={dbg_pinch_state['targetDistance']:.3f}")
            assert abs(dbg_pinch_state['targetDistance'] - 2.2) <= 0.05

            # Hard clamp test setZoom(1.0, true) -> 2.2u
            page.evaluate("() => window.__ELDORIA_DEBUG__.setZoom(1.0, true)")
            time.sleep(0.7)
            close_state = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print(f"Close 2.2u: dist={close_state['distance']:.3f}, pitch={close_state['pitch']:.3f}, lookAtY={close_state['lookAtY']:.3f}")
            assert abs(close_state['distance'] - 2.2) <= 0.05
            assert close_state['pitch'] < wide_state['pitch'], f"Expected lowered pitch at 2.2u ({close_state['pitch']}) < wide ({wide_state['pitch']})"
            assert close_state['lookAtY'] >= 1.3, f"Expected lookAtY focused on upper torso/head (>=1.3), got {close_state['lookAtY']}"

            s2 = os.path.join(OUT_DIR, '02_hero_closeup_2_2u_844x390.png')
            page.screenshot(path=s2)
            s2_stats = analyze_image(s2)
            print(f"02_closeup stats: avg_rgb={s2_stats['avg_rgb']}, std={s2_stats['std_dev']}, colors={s2_stats['unique_colors']}, blown={s2_stats['blown_out_pct']}%")
            assert s2_stats['is_non_blank']
            results['screenshots']['02_hero_closeup_2_2u'] = {'path': s2, 'analysis': s2_stats}
            results['camera_checks']['wheel_in'] = wheel_in_state
            results['camera_checks']['pointer_pinch'] = pointer_pinch_state
            results['camera_checks']['dbg_pinch'] = dbg_pinch_state
            results['camera_checks']['close_2_2u'] = close_state

            # 5. Character Creation auto close-up & custom naming (Hood + Helm + Hair check)
            print("\n--- 5. Character Creation Auto Close-Up & Custom Naming ---")
            page.evaluate("() => window.__ELDORIA_DEBUG__.setZoom(12.2, true)")
            time.sleep(0.35)
            if page.locator('[data-role="char-create-modal"]').count() == 0:
                page.locator('button[data-action="open-char-create"]').click(timeout=5000)
            else:
                page.evaluate("() => window.__ELDORIA_DEBUG__.setFocusMode('character_creation', undefined, true)")
            cc_state = wait_for_camera_distance(
                page,
                lambda s: s.get('focusMode') == 'character_creation' and s.get('distance', 99) <= 2.7,
                timeout_s=15.0,
            )
            # Let pitch/yaw/lookAt finish settling cleanly
            time.sleep(1.5)
            cc_state = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print(f"Char Create camera settled: focusMode={cc_state['focusMode']}, dist={cc_state['distance']:.3f}, pitch={cc_state['pitch']:.3f}, yaw={cc_state['yaw']:.3f}, lookAtY={cc_state['lookAtY']:.3f}")
            assert cc_state['focusMode'] == 'character_creation'
            assert cc_state['distance'] <= 2.7, f"Expected char-create distance <= 2.7, got {cc_state}"

            # Capture default HOOD from front before switching to HELM
            page.locator('input[data-role="hero-name-input"]').fill('Rowan')
            s3_hood = os.path.join(OUT_DIR, '03a_char_create_hood_front_844x390.png')
            page.screenshot(path=s3_hood)
            results['screenshots']['03a_char_create_hood_front'] = {'path': s3_hood, 'analysis': analyze_image(s3_hood)}

            # Switch to HELM and capture required screenshot 03
            page.locator('button[data-action="set-headgear"][data-id="helm"]').click(timeout=5000)
            time.sleep(0.45)
            s3 = os.path.join(OUT_DIR, '03_character_creation_closeup_844x390.png')
            page.screenshot(path=s3)
            s3_stats = analyze_image(s3)
            print(f"03_char_create (helm) stats: avg_rgb={s3_stats['avg_rgb']}, std={s3_stats['std_dev']}, colors={s3_stats['unique_colors']}, blown={s3_stats['blown_out_pct']}%")
            results['screenshots']['03_character_creation_closeup'] = {'path': s3, 'analysis': s3_stats}

            # Also peek at HAIR style + navy tunic dye to verify cloth weave & face cleanly
            page.locator('button[data-action="set-hair-style"]').first.click(timeout=5000)
            page.locator('button[data-action="set-tunic"][data-id="#244c8a"]').click(timeout=5000)
            time.sleep(0.45)
            s3_hair = os.path.join(OUT_DIR, '03b_char_create_hair_front_844x390.png')
            page.screenshot(path=s3_hair)
            results['screenshots']['03b_char_create_hair_front'] = {'path': s3_hair, 'analysis': analyze_image(s3_hair)}

            # Switch back to helm + forest green tunic and confirm save
            page.locator('button[data-action="set-headgear"][data-id="helm"]').click(timeout=5000)
            page.locator('button[data-action="set-tunic"][data-id="#2d5a36"]').click(timeout=5000)
            time.sleep(0.2)
            page.locator('button[data-action="save-char-create"]').click(timeout=5000)
            time.sleep(0.5)
            name_after = page.locator('button[data-role="hero-name-btn"]').text_content() or ''
            after_cc_cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print(f"Nameplate after save: '{name_after}' | focusMode={after_cc_cam['focusMode']} | targetDistance={after_cc_cam['targetDistance']:.2f}")
            assert 'Rowan' in name_after, f"Expected nameplate to contain 'Rowan', got '{name_after}'"
            assert after_cc_cam['focusMode'] == 'gameplay'
            results['character_creation'] = {
                'camera_settled': cc_state,
                'name_after_save': name_after,
                'camera_after_save': after_cc_cam,
            }

            # 6. NPC Dialogue Auto Close-Up (Unblurred hero + NPC above compact bottom card)
            print("\n--- 6. NPC Dialogue Auto Close-Up ---")
            page.evaluate("() => window.__ELDORIA_DEBUG__.setZoom(12.2, true)")
            time.sleep(0.45)
            npc_targets = get_clickable_targets(page, ['npc'])
            elara_candidates = [t for t in npc_targets if t.get('id') == 'elara']
            print(f"In-bounds NPCs: {[(t.get('id'), round(t['x']), round(t['y']), t['isCanvasUnobstructed']) for t in npc_targets]}")
            npc_clicked_real = False
            if elara_candidates and elara_candidates[0]['isCanvasUnobstructed']:
                ec = elara_candidates[0]
                print(f"Tapping Elara at ({ec['x']:.1f}, {ec['y']:.1f})")
                page.mouse.click(ec['x'], ec['y'])
                dl_deadline = time.time() + 6.5
                while time.time() < dl_deadline:
                    if page.locator('.modal-backdrop.is-dialogue').count() > 0:
                        npc_clicked_real = True
                        break
                    time.sleep(0.2)
            if not npc_clicked_real:
                print("Elara tap did not open dialogue directly; invoking open-modal via setFocusMode('npc_dialogue', 'elara')")
                page.evaluate("() => window.__ELDORIA_DEBUG__.setFocusMode('npc_dialogue', 'elara')")

            dlg_state = wait_for_camera_distance(
                page,
                lambda s: s.get('focusMode') == 'npc_dialogue' and s.get('distance', 99) <= 2.7,
                timeout_s=15.0,
            )
            time.sleep(1.5)
            dlg_state = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            dlg_style = page.evaluate("""() => {
                const bd = document.querySelector('.modal-backdrop.is-dialogue');
                if (!bd) return { present: false };
                const cs = window.getComputedStyle(bd);
                const modal = bd.querySelector('.dialogue-modal');
                const mr = modal ? modal.getBoundingClientRect() : null;
                return {
                    present: true,
                    backdropFilter: cs.backdropFilter || cs.webkitBackdropFilter || 'none',
                    modalRect: mr ? { top: Math.round(mr.top), height: Math.round(mr.height), width: Math.round(mr.width) } : null,
                };
            }""")
            print(f"NPC dialogue realTap={npc_clicked_real} | cam={dlg_state['focusMode']} dist={dlg_state['distance']:.3f} pitch={dlg_state['pitch']:.3f} lookAtY={dlg_state['lookAtY']:.3f} | style={dlg_style}")
            assert dlg_state['focusMode'] == 'npc_dialogue'
            assert dlg_state['distance'] <= 2.7, f"Expected npc_dialogue distance <= 2.7, got {dlg_state}"
            if dlg_style.get('present'):
                assert dlg_style.get('backdropFilter') in ('none', ''), f"Expected no backdrop blur during dialogue, got {dlg_style}"

            s4 = os.path.join(OUT_DIR, '04_npc_dialogue_closeup_844x390.png')
            page.screenshot(path=s4)
            s4_stats = analyze_image(s4)
            print(f"04_npc_dialogue stats: avg_rgb={s4_stats['avg_rgb']}, std={s4_stats['std_dev']}, colors={s4_stats['unique_colors']}")
            results['screenshots']['04_npc_dialogue_closeup'] = {'path': s4, 'analysis': s4_stats}

            if page.locator('button[data-action="close-modal"]').count() > 0:
                page.locator('button[data-action="close-modal"]').click(timeout=5000)
                time.sleep(0.35)
            else:
                page.evaluate("() => window.__ELDORIA_DEBUG__.setFocusMode('gameplay')")
                time.sleep(0.35)
            after_dlg_cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print(f"Camera focusMode after dialogue close: {after_dlg_cam['focusMode']}")
            assert after_dlg_cam['focusMode'] == 'gameplay'
            results['npc_dialogue'] = {
                'real_tap_opened': npc_clicked_real,
                'camera_settled': dlg_state,
                'dialogue_style': dlg_style,
                'camera_after_close': after_dlg_cam,
            }

            # 7. Artisan Workbench Check + Direct-World OSRS Combat
            print("\n--- 7. Artisan Workbench & Direct-World OSRS Combat ---")
            page.evaluate("() => window.__ELDORIA_DEBUG__.setZoom(12.2, true)")
            time.sleep(1.2)

            wb_targets = get_clickable_targets(page, ['crafting'])
            pine_targets = get_clickable_targets(page, ['gathering'])
            print(f"Artisan Workbench targets: {wb_targets}")
            wb_check = {'found': len(wb_targets) > 0, 'targets': wb_targets, 'opened': False}
            if wb_targets and wb_targets[0]['isCanvasUnobstructed']:
                wt = wb_targets[0]
                print(f"Tapping Artisan Workbench at ({wt['x']:.1f}, {wt['y']:.1f})")
                page.mouse.click(wt['x'], wt['y'])
                wdl = time.time() + 35.0
                while time.time() < wdl:
                    if page.locator('[data-role="station-modal"]').count() > 0:
                        wb_check['opened'] = True
                        break
                    time.sleep(0.2)
                if wb_check['opened']:
                    s6 = os.path.join(OUT_DIR, '06_workbench_modal_844x390.png')
                    page.screenshot(path=s6)
                    results['screenshots']['06_workbench_modal'] = {'path': s6, 'analysis': analyze_image(s6)}
                    page.locator('button[data-action="close-modal"]').click(timeout=5000)
                    time.sleep(0.25)
                    if page.locator('button[data-action="stop-task"]').count() > 0:
                        page.locator('button[data-action="stop-task"]').click(timeout=5000)
                        time.sleep(0.25)
                else:
                    wb_check['task_after_wait'] = page.evaluate("() => window.__ELDORIA_DEBUG__?.getActiveTask() || null")
                    wb_check['cam_after_wait'] = page.evaluate("() => window.__ELDORIA_DEBUG__?.getCameraState() || null")
            # Check pine/yew canopy screen separation note
            wb_check['gathering_nearby'] = [
                {'id': p.get('id'), 'x': p['x'], 'y': p['y']}
                for p in pine_targets if p.get('id') in ('normal_tree', 'yew_tree')
            ]
            print(f"Workbench check: opened={wb_check['opened']} | nearby_pines={wb_check['gathering_nearby']}")
            results['artisan_workbench'] = wb_check
            assert wb_check['opened'] is True, f"Expected Artisan Workbench tap to open modal; got {wb_check}"

            # Combat tap on visible field_rat
            page.evaluate("() => window.__ELDORIA_DEBUG__.setZoom(12.2, true)")
            time.sleep(0.8)
            combat_targets = get_clickable_targets(page, ['combat'])
            unobstructed = [t for t in combat_targets if t['isCanvasUnobstructed']]
            print(f"In-bounds combat targets: {[(t.get('id'), round(t['x']), round(t['y']), t['isCanvasUnobstructed']) for t in combat_targets[:6]]}")
            pool = unobstructed if unobstructed else combat_targets
            pool.sort(key=lambda t: (0 if t.get('id') == 'field_rat' else 1, (t['x'] - 422) ** 2 + (t['y'] - 195) ** 2))
            chosen = pool[0] if pool else None
            ctask = None
            combat_via_3d = False
            if chosen:
                print(f"Clicking 3D monster '{chosen.get('id')}' at ({chosen['x']:.1f}, {chosen['y']:.1f})")
                page.mouse.click(chosen['x'], chosen['y'])
                ctask = wait_for_task_kind(page, 'combat', timeout_s=9.0)
                combat_via_3d = bool(ctask and ctask.get('kind') == 'combat')
                if not combat_via_3d:
                    fresh = [t for t in get_clickable_targets(page, ['combat']) if t['isCanvasUnobstructed']]
                    fresh.sort(key=lambda t: (0 if t.get('id') == 'field_rat' else 1, (t['x'] - 422) ** 2 + (t['y'] - 195) ** 2))
                    if fresh:
                        chosen = fresh[0]
                        print(f"Retry click '{chosen.get('id')}' at ({chosen['x']:.1f}, {chosen['y']:.1f})")
                        page.mouse.click(chosen['x'], chosen['y'])
                        ctask = wait_for_task_kind(page, 'combat', timeout_s=9.0)
                        combat_via_3d = bool(ctask and ctask.get('kind') == 'combat')

            # Advance slightly to catch hitsplats/bar/red target ring
            hit_seen = False
            deadline = time.time() + 14.0
            while time.time() < deadline:
                logs = page.evaluate("() => Array.from(document.querySelectorAll('.event-line')).slice(0, 8).map(e => e.textContent || '')")
                if any(('You hit ' in l or 'hits you for' in l or 'You miss' in l or 'misses you' in l) for l in logs):
                    hit_seen = True
                    time.sleep(0.25)
                    break
                time.sleep(0.18)

            target_state = page.evaluate("() => window.__ELDORIA_DEBUG__.getTargetState()")
            enemy_hud = page.evaluate("""() => {
                const el = document.querySelector('[data-role="enemy-hud"]');
                if (!el) return { visible: false };
                const r = el.getBoundingClientRect();
                return { visible: r.width > 0 && r.height > 0, text: (el.textContent || '').replace(/\\s+/g, ' ').trim() };
            }""")
            s5 = os.path.join(OUT_DIR, '05_direct_combat_tp_844x390.png')
            page.screenshot(path=s5)
            s5_stats = analyze_image(s5)
            print(f"combat_via_3d={combat_via_3d} | hit_seen={hit_seen} | targetState={target_state} | enemyHud={enemy_hud}")
            print(f"05_combat stats: avg_rgb={s5_stats['avg_rgb']}, std={s5_stats['std_dev']}, colors={s5_stats['unique_colors']}")
            assert combat_via_3d is True, f"Expected combat to start via 3D tap, got {ctask}"
            assert enemy_hud.get('visible') is True, f"Expected enemy-hud visible, got {enemy_hud}"
            assert target_state and target_state.get('targetRingVisible') is True, f"Expected red targetRingVisible===true, got {target_state}"
            results['screenshots']['05_direct_combat_tp'] = {'path': s5, 'analysis': s5_stats}
            results['combat'] = {
                'chosen_enemy': chosen,
                'combat_via_3d': combat_via_3d,
                'hit_seen': hit_seen,
                'task': ctask,
                'target_state': target_state,
                'enemy_hud': enemy_hud,
            }

            # 7b. Bugfix & 128x128 World Expansion Verification (844x390)
            print("\n--- 7b. Touch Protection, Long-Press Menu, Coastal Cove, North Woods & Chase HP ---")
            touch_styles = page.evaluate("""() => {
                const check = (sel) => {
                    const el = document.querySelector(sel);
                    if (!el) return null;
                    const cs = getComputedStyle(el);
                    return {
                        userSelect: cs.userSelect || cs.webkitUserSelect,
                        touchAction: cs.touchAction
                    };
                };
                return {
                    html: check('html'),
                    body: check('body'),
                    app: check('#app'),
                    canvas: check('canvas.scene-canvas')
                };
            }""")
            print("touch_styles:", touch_styles)
            for k in ('html', 'body', 'app', 'canvas'):
                assert touch_styles[k] is not None, f"Missing element for {k}"
                assert touch_styles[k]['userSelect'] == 'none', f"{k} userSelect != none: {touch_styles[k]}"
                assert touch_styles[k]['touchAction'] == 'none', f"{k} touchAction != none: {touch_styles[k]}"

            # Simulate ~400ms long-press on canvas to open OSRS Choose Option menu
            page.mouse.move(420, 200)
            page.mouse.down()
            time.sleep(0.42)
            page.mouse.up()
            time.sleep(0.15)
            ctx_info = page.evaluate("""() => {
                const sel = window.getSelection ? window.getSelection().toString() : '';
                const menu = document.querySelector('.osrs-context-menu');
                const open = !!(menu && getComputedStyle(menu).display !== 'none');
                return {
                    selection: sel,
                    open,
                    text: menu ? (menu.textContent || '') : ''
                };
            }""")
            print("long_press_ctx:", ctx_info)
            assert ctx_info['selection'] == '', f"Expected empty selection after long press, got {ctx_info['selection']!r}"
            assert ctx_info['open'] is True, f"Expected Choose Option menu open after 400ms long press, got {ctx_info}"
            assert 'Choose Option' in ctx_info['text'] and 'Walk here' in ctx_info['text'], f"Unexpected menu text: {ctx_info['text']}"
            s6 = os.path.join(OUT_DIR, '06_choose_option_844x390.png')
            page.screenshot(path=s6)
            results['screenshots']['06_choose_option'] = {'path': s6, 'analysis': analyze_image(s6)}
            # Dismiss menu
            page.evaluate("""() => {
                const btn = document.querySelector('.osrs-context-menu .is-cancel');
                if (btn) btn.click();
            }""")
            time.sleep(0.15)

            # Verify fleeing chase preserves enemy HP while monster keeps pursuing/attacking
            flee_check = page.evaluate("""() => {
                const dbg = window.__ELDORIA_DEBUG__;
                const state = dbg.getState();
                const combat = state.combat;
                if (combat) {
                    combat.enemyHp = Math.max(1, combat.enemyMaxHp - 2);
                }
                const targetKey = combat ? (combat.spawnId || combat.enemyId) : 'rat_1';
                const beforeHp = combat ? combat.enemyHp : null;
                dbg.moveToPosition(0.0, 2.0);
                return { targetKey, beforeHp };
            }""")
            time.sleep(0.9)
            flee_after = page.evaluate("""(key) => {
                const dbg = window.__ELDORIA_DEBUG__;
                const state = dbg.getState();
                const we = state.worldEnemies ? state.worldEnemies[key] : null;
                const monster = dbg.getMonsterInstance(key);
                return {
                    taskKind: state.activeTask.kind,
                    enemyHp: we ? we.currentHp : null,
                    enemyMaxHp: we ? we.maxHp : null,
                    aggroed: we ? !!we.aggroed : false,
                    aiState: monster ? monster.aiState : null
                };
            }""", flee_check['targetKey'])
            print("flee_check:", flee_check, "->", flee_after)
            if flee_check['beforeHp'] is not None:
                assert flee_after['enemyHp'] == flee_check['beforeHp'], f"Enemy HP reset on flee! {flee_check} -> {flee_after}"
            s9 = os.path.join(OUT_DIR, '09_flee_chase_hp_844x390.png')
            page.screenshot(path=s9)
            results['screenshots']['09_flee_chase_hp'] = {'path': s9, 'analysis': analyze_image(s9)}

            # Walk south through Keep exit archway (real movement check), then inspect Saltmere Cove & docks
            page.evaluate("() => window.__ELDORIA_DEBUG__.moveToPosition(0, 44)")
            time.sleep(2.5)
            walked_south = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print("walked_south_cam:", walked_south)
            assert walked_south and walked_south.get('playerZ', 0) > 2.2, f"Expected south walk progress, got {walked_south}"
            page.evaluate("() => { window.__ELDORIA_DEBUG__.setPlayerPosition(0, 42); window.__ELDORIA_DEBUG__.setZoom(12.5, true); }")
            time.sleep(0.8)
            south_cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print("south_cove_cam:", south_cam)
            assert south_cam and south_cam.get('playerZ', 0) > 36, f"Expected playerZ > 36 in Coastal Cove, got {south_cam}"
            s7 = os.path.join(OUT_DIR, '07_coastal_cove_844x390.png')
            page.screenshot(path=s7)
            results['screenshots']['07_coastal_cove'] = {'path': s7, 'analysis': analyze_image(s7)}

            # Inspect North Zone: Whisperwood & Ironcrag Ridge (z < -36)
            page.evaluate("() => { window.__ELDORIA_DEBUG__.setPlayerPosition(0, -40); window.__ELDORIA_DEBUG__.setZoom(13.0, true); }")
            time.sleep(0.8)
            north_cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print("north_woods_cam:", north_cam)
            assert north_cam and north_cam.get('playerZ', 0) < -36, f"Expected playerZ < -36 in North Woods, got {north_cam}"
            s8 = os.path.join(OUT_DIR, '08_north_woods_ironcrag_844x390.png')
            page.screenshot(path=s8)
            results['screenshots']['08_north_woods_ironcrag'] = {'path': s8, 'analysis': analyze_image(s8)}

            # Live boardwalk side-rail collision check in WebGL scene
            page.evaluate("() => { window.__ELDORIA_DEBUG__.setPlayerPosition(0, 38); window.__ELDORIA_DEBUG__.moveToPosition(-6, 38); }")
            time.sleep(1.0)
            rail_cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            print("rail_block_cam:", rail_cam)
            assert rail_cam['playerX'] > -2.1, f"Player clipped through dock side-rail! {rail_cam}"

            # Return to enlarged Oakhaven Keep courtyard plaza & capture overview
            page.evaluate("() => { window.__ELDORIA_DEBUG__.setPlayerPosition(0, 5.2); window.__ELDORIA_DEBUG__.setZoom(14.0, true); }")
            time.sleep(0.6)
            s12 = os.path.join(OUT_DIR, '12_keep_courtyard_overview_844x390.png')
            page.screenshot(path=s12)
            results['screenshots']['12_keep_courtyard_overview'] = {'path': s12, 'analysis': analyze_image(s12)}

            # Open Backpack tab and assert every occupied .inv-slot renders a visible >=16px <svg> icon
            page.click('button[data-tab="inventory"]')
            time.sleep(0.4)
            inv_icon_stats = page.evaluate("""() => {
                const slots = Array.from(document.querySelectorAll('.inv-slot:not(.empty)'));
                return slots.map(el => {
                    const svg = el.querySelector('svg');
                    const rect = svg ? svg.getBoundingClientRect() : { width: 0, height: 0 };
                    return { hasSvg: !!svg, w: rect.width, h: rect.height };
                });
            }""")
            print("inv_icon_stats:", inv_icon_stats)
            assert len(inv_icon_stats) >= 1, "Expected at least 1 occupied backpack slot"
            for st in inv_icon_stats:
                assert st['hasSvg'] and st['w'] >= 16, f"Missing/tiny backpack SVG icon: {st}"
            s10 = os.path.join(OUT_DIR, '10_backpack_item_icons_844x390.png')
            page.screenshot(path=s10)
            results['screenshots']['10_backpack_item_icons'] = {'path': s10, 'analysis': analyze_image(s10)}

            # Open Equipment tab and assert every .equip-slot renders a visible >=16px <svg> icon
            page.click('button[data-tab="equipment"]')
            time.sleep(0.4)
            eq_icon_stats = page.evaluate("""() => {
                const slots = Array.from(document.querySelectorAll('.equip-slot'));
                return slots.map(el => {
                    const svg = el.querySelector('svg');
                    const rect = svg ? svg.getBoundingClientRect() : { width: 0, height: 0 };
                    return { hasSvg: !!svg, w: rect.width, h: rect.height };
                });
            }""")
            print("eq_icon_stats:", eq_icon_stats)
            assert len(eq_icon_stats) == 8, f"Expected 8 equipment slots, got {len(eq_icon_stats)}"
            for st in eq_icon_stats:
                assert st['hasSvg'] and st['w'] >= 16, f"Missing/tiny equipment SVG icon: {st}"
            s11 = os.path.join(OUT_DIR, '11_equipment_item_icons_844x390.png')
            page.screenshot(path=s11)
            results['screenshots']['11_equipment_item_icons'] = {'path': s11, 'analysis': analyze_image(s11)}

            # 8. Errors & WebGL Warnings Check
            print("\n--- 8. Errors & WebGL Warnings Check ---")
            print(
                f"Console errors: {len(console_errors)} | Uncaught errors: {len(uncaught_errors)} | "
                f"HTTP errors: {len(http_errors)} | WebGL warnings: {len(webgl_warnings)} | Total warnings: {len(console_warnings)}"
            )
            results['errors'] = {
                'console_errors': console_errors,
                'console_warnings': console_warnings,
                'webgl_warnings': webgl_warnings,
                'uncaught_errors': uncaught_errors,
                'http_errors': http_errors,
            }
            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(uncaught_errors) == 0, f"Uncaught errors: {uncaught_errors}"
            assert len(http_errors) == 0, f"HTTP errors: {http_errors}"
            assert len(webgl_warnings) == 0, f"WebGL warnings: {webgl_warnings}"

            results['passed'] = True
            print("\nALL TWILIGHT PRINCESS & CAMERA ZOOM VERIFICATION CHECKS PASSED!")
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
