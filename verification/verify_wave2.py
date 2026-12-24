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

    # Check blown-out white ratio (>248 on all channels)
    pixels = img.getdata()
    total = len(pixels)
    blown_out = sum(1 for r, g, b in pixels if r >= 248 and g >= 248 and b >= 248)
    blown_out_pct = round(100.0 * blown_out / max(1, total), 2)

    return {
        'width': img.width,
        'height': img.height,
        'total_pixels': img.width * img.height,
        'avg_rgb': avg_rgb,
        'std_dev': std_dev,
        'unique_colors': unique_colors,
        'blown_out_pct': blown_out_pct,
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
    print("=== Wave 2 Full-Screen OSRS & Visual Art Verifier ===")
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
        'canvas_analysis': {},
        'interactions': {},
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
                txt = msg.text
                if msg.type == 'error':
                    console_errors.append(txt)
                    print(f"[Console Error]: {txt}")
                elif msg.type == 'warning':
                    console_warnings.append(txt)
                    low = txt.lower()
                    if any(k in low for k in ('webgl', 'shader', 'three', 'gl_', 'program')):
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

            page.goto(url, wait_until='domcontentloaded')
            page.wait_for_selector('[data-role="hud-root"]', timeout=10000)
            page.wait_for_selector('canvas.scene-canvas', timeout=10000)
            # Let SwiftShader compile shaders and render several animated twilight frames
            time.sleep(2.8)

            # 1. Active WebGL 2.0 Context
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
                f"WebGL2={webgl_info.get('isWebGL2')} | Version={webgl_info.get('version')} | "
                f"Renderer={webgl_info.get('renderer')} | Canvas={webgl_info.get('canvasWidth')}x{webgl_info.get('canvasHeight')} | "
                f"contextLost={webgl_info.get('contextLost')} | fallbackActive={webgl_info.get('fallbackActive')}"
            )
            assert webgl_info.get('canvasPresent') is True
            assert webgl_info.get('isWebGL2') is True, f"Expected WebGL 2.0, got {webgl_info.get('version')}"
            assert webgl_info.get('contextLost') is False
            assert webgl_info.get('fallbackActive') is False
            assert webgl_info.get('canvasWidth', 0) > 0 and webgl_info.get('canvasHeight', 0) > 0
            results['webgl_context'] = webgl_info

            # 2. Exact 844x390 Edge-to-Edge Viewport & Zero Bottom Menus & Closed Drawer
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
            print(f"scroll={bounds_info['scrollWidth']}x{bounds_info['scrollHeight']} | stage={bounds_info['stageRect']} | canvas={bounds_info['canvasRect']}")
            assert bounds_info['scrollWidth'] == 844, f"Expected scrollWidth === 844, got {bounds_info['scrollWidth']}"
            assert bounds_info['scrollHeight'] == 390, f"Expected scrollHeight === 390, got {bounds_info['scrollHeight']}"
            for key in ('stageRect', 'canvasRect'):
                r = bounds_info[key]
                assert r is not None, f"{key} missing"
                assert r['width'] == 844 and r['height'] == 390 and r['left'] == 0 and r['top'] == 0, f"{key} mismatch: {r}"
            assert bounds_info['rotateOverlayVisible'] is False
            results['viewport_bounds'] = bounds_info

            hud_invariants = page.evaluate("""() => {
                return {
                    fightBtnCount: document.querySelectorAll('button[data-action="fight"]').length,
                    gatherBtnCount: document.querySelectorAll('button[data-action="gather"]').length,
                    lowerStripPresent: document.querySelector('.lower-strip') !== null,
                    drawerOpenInitial: window.__ELDORIA_DEBUG__?.isDrawerOpen() ?? null,
                    drawerHasCollapsedClass: document.querySelector('[data-role="right-drawer"]')?.classList.contains('is-collapsed') ?? false,
                    rightRailTabCount: document.querySelectorAll('.right-rail button[data-tab]').length,
                    hpOrbPresent: document.querySelector('[data-role="hp-orb"]') !== null,
                    prayerOrbPresent: document.querySelector('[data-role="prayer-orb"]') !== null,
                    runOrbPresent: document.querySelector('[data-role="run-orb"]') !== null,
                    goldDisplay: document.querySelector('[data-role="gold-display"]')?.textContent || '',
                };
            }""")
            print(f"HUD invariants: {hud_invariants}")
            assert hud_invariants['fightBtnCount'] == 0
            assert hud_invariants['gatherBtnCount'] == 0
            assert hud_invariants['lowerStripPresent'] is False
            assert hud_invariants['drawerOpenInitial'] is False
            assert hud_invariants['drawerHasCollapsedClass'] is True
            assert hud_invariants['rightRailTabCount'] == 5
            results['hud_invariants'] = hud_invariants

            # 3. Initial Full-Screen Twilight Screenshot
            print("\n--- 3. Capturing 01_fullscreen_twilight_844x390.png ---")
            startup_tick = page.locator('[data-role="tick-label"]').text_content() or ''
            print(f"Startup tick label: '{startup_tick}'")
            hud_invariants['startupTick'] = startup_tick
            s1 = os.path.join(OUT_DIR, '01_fullscreen_twilight_844x390.png')
            page.screenshot(path=s1)
            s1_stats = analyze_image(s1)
            print(f"Initial frame stats: avg_rgb={s1_stats['avg_rgb']}, std_dev={s1_stats['std_dev']}, unique_colors={s1_stats['unique_colors']}, blown_out_pct={s1_stats['blown_out_pct']}%")
            assert s1_stats['is_non_blank'], f"Initial frame appears blank/flat: {s1_stats}"
            results['canvas_analysis'] = s1_stats
            results['screenshots']['01_initial_twilight'] = {'path': s1, 'analysis': s1_stats}

            # Check portrait rotate overlay briefly (then restore 844x390)
            page.set_viewport_size({'width': 390, 'height': 844})
            time.sleep(0.35)
            portrait_visible = page.evaluate(
                "() => window.getComputedStyle(document.querySelector('[data-role=\"rotate-overlay\"]')).display !== 'none'"
            )
            print(f"Portrait 390x844 rotate overlay visible: {portrait_visible}")
            assert portrait_visible is True
            results['viewport_bounds']['portraitRotateOverlayVisible'] = portrait_visible
            page.set_viewport_size({'width': 844, 'height': 390})
            time.sleep(0.8)

            # 4. Direct-World Combat: tap a visible roaming 3D monster via debug targets
            print("\n--- 4. Direct-World Combat Tap ---")
            combat_targets = get_clickable_targets(page, ['combat'])
            all_targets = page.evaluate("() => window.__ELDORIA_DEBUG__?.getTargets() || []")
            print(f"Total targets: {len(all_targets)} | In-bounds combat targets: {len(combat_targets)}")
            for ct in combat_targets[:6]:
                print(f"  candidate: id={ct.get('id')} label={ct.get('label')} ({ct['x']:.1f},{ct['y']:.1f}) unobstructed={ct['isCanvasUnobstructed']} hit={ct['hitTag']}.{ct['hitClass']}")

            unobstructed_combat = [t for t in combat_targets if t['isCanvasUnobstructed']]
            chosen_enemy = None
            if unobstructed_combat:
                # Prefer low-level field_rat so we can verify a kill & 3D ground loot drop cleanly
                unobstructed_combat.sort(
                    key=lambda t: (
                        0 if t.get('id') == 'field_rat' else 1,
                        (t['x'] - 422) ** 2 + (t['y'] - 195) ** 2,
                    )
                )
                chosen_enemy = unobstructed_combat[0]
            elif combat_targets:
                chosen_enemy = combat_targets[0]

            combat_via_3d = False
            ctask = None
            target_state_combat = None
            if chosen_enemy:
                print(f"Clicking 3D monster '{chosen_enemy.get('id')}' at ({chosen_enemy['x']:.1f}, {chosen_enemy['y']:.1f})")
                page.mouse.click(chosen_enemy['x'], chosen_enemy['y'])
                ctask = wait_for_task_kind(page, 'combat', timeout_s=8.5)
                combat_via_3d = bool(ctask and ctask.get('kind') == 'combat')
                if not combat_via_3d:
                    # Monster may have wandered during click frame — retry once with freshly projected coordinates
                    fresh_targets = [t for t in get_clickable_targets(page, ['combat']) if t['isCanvasUnobstructed']]
                    if fresh_targets:
                        fresh_targets.sort(
                            key=lambda t: (
                                0 if t.get('id') == 'field_rat' else 1,
                                (t['x'] - 422) ** 2 + (t['y'] - 195) ** 2,
                            )
                        )
                        chosen_enemy = fresh_targets[0]
                        print(f"Retry click on freshly projected '{chosen_enemy.get('id')}' at ({chosen_enemy['x']:.1f}, {chosen_enemy['y']:.1f})")
                        page.mouse.click(chosen_enemy['x'], chosen_enemy['y'])
                        ctask = wait_for_task_kind(page, 'combat', timeout_s=8.5)
                        combat_via_3d = bool(ctask and ctask.get('kind') == 'combat')

            # Let ring/HUD settle briefly and check state
            time.sleep(0.5)
            target_state_combat = page.evaluate("() => window.__ELDORIA_DEBUG__?.getTargetState() || null")
            enemy_hud_info = page.evaluate("""() => {
                const el = document.querySelector('[data-role="enemy-hud"]');
                if (!el) return { visible: false };
                const r = el.getBoundingClientRect();
                return {
                    visible: r.width > 0 && r.height > 0,
                    text: (el.textContent || '').replace(/\\s+/g, ' ').trim(),
                    rect: { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) }
                };
            }""")
            print(f"combat_via_3d={combat_via_3d} | task={ctask} | targetState={target_state_combat} | enemyHud={enemy_hud_info}")
            s2 = os.path.join(OUT_DIR, '02_direct_world_combat_844x390.png')
            page.screenshot(path=s2)
            results['screenshots']['02_direct_world_combat'] = {'path': s2, 'analysis': analyze_image(s2)}
            results['interactions']['combat_start'] = {
                'chosen_enemy': chosen_enemy,
                'combat_via_3d': combat_via_3d,
                'task': ctask,
                'target_state': target_state_combat,
                'enemy_hud': enemy_hud_info,
            }

            # Assert combat started via direct world tap
            assert combat_via_3d is True, f"Expected direct 3D monster tap to start combat; got task={ctask}, targets={combat_targets[:5]}"
            assert enemy_hud_info.get('visible') is True, f"Expected [data-role='enemy-hud'] visible, got {enemy_hud_info}"
            assert target_state_combat and target_state_combat.get('targetRingVisible') is True, f"Expected targetRingVisible===true, got {target_state_combat}"

            # 5. Wait for hitsplats & check for kill/3D ground loot
            print("\n--- 5. Advancing Combat for Hitsplats / Ground Loot ---")
            start_events_count = page.evaluate("() => window.__ELDORIA_DEBUG__?.getEventsCount() || 0")
            start_tick_text = page.locator('[data-role="tick-label"]').text_content() or ''
            hit_seen = False
            miss_seen = False
            loot_dropped = False
            loot_items = []
            enemy_hp_samples = []
            screenshot_3_taken = False
            s3 = os.path.join(OUT_DIR, '03_combat_action_or_loot_844x390.png')

            deadline = time.time() + 24.0
            while time.time() < deadline:
                snap = page.evaluate("""() => {
                    const logs = Array.from(document.querySelectorAll('.event-line')).slice(0, 8).map(e => e.textContent || '');
                    const hpText = document.querySelector('.enemy-hp-text')?.textContent || null;
                    const loot = window.__ELDORIA_DEBUG__?.getGroundLoot() || [];
                    const tick = document.querySelector('[data-role="tick-label"]')?.textContent || '';
                    return { logs, hpText, loot, tick };
                }""")
                if snap['hpText'] and (not enemy_hp_samples or enemy_hp_samples[-1] != snap['hpText']):
                    enemy_hp_samples.append(snap['hpText'])
                if any(('You hit ' in line or 'hits you for' in line) for line in snap['logs']):
                    hit_seen = True
                    if not screenshot_3_taken:
                        time.sleep(0.12)
                        page.screenshot(path=s3)
                        screenshot_3_taken = True
                if any(('You miss' in line or 'misses you' in line) for line in snap['logs']):
                    miss_seen = True
                if len(snap['loot']) > 0:
                    loot_dropped = True
                    loot_items = snap['loot']
                    # Capture ground loot view immediately!
                    time.sleep(0.35)
                    s3_loot = os.path.join(OUT_DIR, '03b_ground_loot_844x390.png')
                    page.screenshot(path=s3_loot)
                    results['screenshots']['03b_ground_loot'] = {'path': s3_loot, 'analysis': analyze_image(s3_loot)}
                    # Try picking up a visible ground loot target if unobstructed
                    loot_targets = get_clickable_targets(page, ['loot'])
                    if loot_targets and loot_targets[0]['isCanvasUnobstructed']:
                        lt = loot_targets[0]
                        print(f"Tapping ground loot target at ({lt['x']:.1f},{lt['y']:.1f})")
                        page.mouse.click(lt['x'], lt['y'])
                        time.sleep(0.6)
                    break
                time.sleep(0.12)

            if not screenshot_3_taken:
                page.screenshot(path=s3)

            end_events_count = page.evaluate("() => window.__ELDORIA_DEBUG__?.getEventsCount() || 0")
            end_tick_text = page.locator('[data-role="tick-label"]').text_content() or ''
            print(f"Ticks: '{start_tick_text}' -> '{end_tick_text}' | Events: {start_events_count} -> {end_events_count}")
            print(f"hit_seen={hit_seen} | miss_seen={miss_seen} | loot_dropped={loot_dropped} | hp_samples={enemy_hp_samples} | loot={loot_items}")
            results['interactions']['combat_progress'] = {
                'start_tick': start_tick_text,
                'end_tick': end_tick_text,
                'events_delta': end_events_count - start_events_count,
                'hit_seen': hit_seen,
                'miss_seen': miss_seen,
                'enemy_hp_samples': enemy_hp_samples,
                'loot_dropped': loot_dropped,
                'loot_items': loot_items,
            }
            results['screenshots']['03_combat_action_or_loot'] = {'path': s3, 'analysis': analyze_image(s3)}

            # Stop combat with normal Playwright click (NO JS fallback!)
            stop_btn = page.locator('button[data-action="stop-task"]')
            stop_clicked_normally = False
            if stop_btn.count() > 0:
                stop_btn.click(timeout=5000)
                stop_clicked_normally = True
                time.sleep(0.4)
                task_after_stop = page.evaluate("() => window.__ELDORIA_DEBUG__?.getActiveTask() || null")
                print(f"After normal stop-task click: activeTask={task_after_stop}")
                assert task_after_stop and task_after_stop.get('kind') == 'idle', f"Expected idle after stop-task click, got {task_after_stop}"
            results['interactions']['stop_clicked_normally'] = stop_clicked_normally

            # Verify Chronicle .event-line computed height >= 10px when 6+ lines exist
            chronicle_metrics = page.evaluate("""() => {
                const lines = Array.from(document.querySelectorAll('.event-line'));
                const heights = lines.map(el => Math.round(el.getBoundingClientRect().height * 100) / 100);
                return {
                    lineCount: lines.length,
                    minHeight: heights.length ? Math.min(...heights) : 0,
                    heights,
                    logScrollHeight: document.querySelector('[data-role="event-log"]')?.scrollHeight || 0,
                    logClientHeight: document.querySelector('[data-role="event-log"]')?.clientHeight || 0,
                };
            }""")
            print(f"Chronicle metrics: count={chronicle_metrics['lineCount']}, minHeight={chronicle_metrics['minHeight']}px, scroll={chronicle_metrics['logScrollHeight']}/{chronicle_metrics['logClientHeight']}")
            assert chronicle_metrics['lineCount'] >= 6, f"Expected >= 6 Chronicle lines after combat, got {chronicle_metrics['lineCount']}"
            assert chronicle_metrics['minHeight'] >= 10.0, f"Chronicle .event-line squished! minHeight={chronicle_metrics['minHeight']}px"
            results['interactions']['chronicle_metrics'] = chronicle_metrics

            # Test tap-to-move south toward the shrine (avoiding Veylan NPC; verify no Frost Wraith ambush & camera stays unoccluded)
            cam_before_move = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            page.mouse.click(360, 295)
            time.sleep(1.8)
            cam_after_move = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
            task_after_south_move = page.evaluate("() => window.__ELDORIA_DEBUG__?.getActiveTask() || null")
            move_dist = ((cam_after_move['playerX'] - cam_before_move['playerX']) ** 2 + (cam_after_move['playerZ'] - cam_before_move['playerZ']) ** 2) ** 0.5
            print(f"South shrine move: ({cam_before_move['playerX']:.2f},{cam_before_move['playerZ']:.2f}) -> ({cam_after_move['playerX']:.2f},{cam_after_move['playerZ']:.2f}), dist={move_dist:.2f}, task={task_after_south_move}")
            s7 = os.path.join(OUT_DIR, '07_south_shrine_camera_844x390.png')
            page.screenshot(path=s7)
            s7_stats = analyze_image(s7)
            results['screenshots']['07_south_shrine_camera'] = {'path': s7, 'analysis': s7_stats}
            results['interactions']['ground_move_dist'] = round(move_dist, 3)
            results['interactions']['south_move_task'] = task_after_south_move
            assert s7_stats['is_non_blank'] and s7_stats['std_dev'] > 25.0, f"South shrine camera view looks occluded/flat: {s7_stats}"
            if page.locator('button[data-action="close-modal"]').count() > 0:
                page.locator('button[data-action="close-modal"]').click(timeout=5000)
                time.sleep(0.25)

            # 6. Right-Edge OSRS Drawer Tabs, Collapse & Chat Toggle
            print("\n--- 6. Right-Edge OSRS Drawer Tabs & Chatbox Toggle ---")
            page.locator('button[data-tab="combat"]').click()
            time.sleep(0.25)
            combat_drawer_info = page.evaluate("""() => ({
                isOpen: window.__ELDORIA_DEBUG__?.isDrawerOpen() ?? false,
                styleCount: document.querySelectorAll('button[data-action="set-style"]').length,
                spellCount: document.querySelectorAll('button[data-action="set-spell"]').length,
                retaliateText: document.querySelector('button[data-action="toggle-auto-retaliate"]')?.textContent?.trim() || '',
                retaliatePressed: document.querySelector('button[data-action="toggle-auto-retaliate"]')?.getAttribute('aria-pressed'),
                drawerRect: (() => {
                    const r = document.querySelector('[data-role="right-drawer"]').getBoundingClientRect();
                    return { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
                })()
            })""")
            print(f"Combat drawer: {combat_drawer_info}")
            assert combat_drawer_info['isOpen'] is True
            assert combat_drawer_info['styleCount'] == 7
            assert combat_drawer_info['spellCount'] == 5
            assert 'Auto-Retaliate' in combat_drawer_info['retaliateText']
            s4 = os.path.join(OUT_DIR, '04_drawer_combat_options_844x390.png')
            page.screenshot(path=s4)
            results['screenshots']['04_drawer_combat'] = {'path': s4, 'analysis': analyze_image(s4)}

            # Toggle Auto-Retaliate ON -> OFF -> ON with normal Playwright click (NO JS fallback!)
            ret_btn = page.locator('button[data-action="toggle-auto-retaliate"]')
            ret_btn.click(timeout=5000)
            time.sleep(0.15)
            assert page.locator('button[data-action="toggle-auto-retaliate"]').get_attribute('aria-pressed') == 'false'
            page.locator('button[data-action="toggle-auto-retaliate"]').click(timeout=5000)
            time.sleep(0.15)
            assert page.locator('button[data-action="toggle-auto-retaliate"]').get_attribute('aria-pressed') == 'true'
            results['interactions']['retaliate_clicked_normally'] = True

            # Inventory tab (28 slots)
            page.locator('button[data-tab="inventory"]').click()
            time.sleep(0.25)
            inv_slots = page.locator('.inv-slot').count()
            print(f"Inventory slots: {inv_slots}")
            assert inv_slots == 28
            s5 = os.path.join(OUT_DIR, '05_drawer_inventory_844x390.png')
            page.screenshot(path=s5)
            results['screenshots']['05_drawer_inventory'] = {'path': s5, 'analysis': analyze_image(s5)}

            # Skills tab (12 skills)
            page.locator('button[data-tab="skills"]').click()
            time.sleep(0.18)
            skills_count = page.locator('.skill-row').count()
            print(f"Skills rows: {skills_count}")
            assert skills_count == 12

            # Quests tab (5 quests)
            page.locator('button[data-tab="quests"]').click()
            time.sleep(0.18)
            quests_count = page.locator('.quest-card').count()
            print(f"Quests cards: {quests_count}")
            assert quests_count == 5

            # Equipment tab (8 slots)
            page.locator('button[data-tab="equipment"]').click()
            time.sleep(0.18)
            equip_count = page.locator('.equip-slot').count()
            print(f"Equipment slots: {equip_count}")
            assert equip_count == 8

            # Audio mute toggle inside drawer footer
            audio_btn = page.locator('button[data-action="toggle-audio"]')
            audio_btn.click()
            time.sleep(0.1)
            assert audio_btn.get_attribute('aria-pressed') == 'true'
            audio_btn.click()
            time.sleep(0.1)
            assert audio_btn.get_attribute('aria-pressed') == 'false'

            # Toggle active equipment tab again to collapse back to full screen
            page.locator('button[data-tab="equipment"]').click()
            time.sleep(0.22)
            drawer_after_collapse = page.evaluate("() => window.__ELDORIA_DEBUG__?.isDrawerOpen() ?? true")
            print(f"Drawer open after re-clicking active tab: {drawer_after_collapse}")
            assert drawer_after_collapse is False

            # Bottom-left chatbox collapse/expand
            chat_btn = page.locator('button[data-action="toggle-chat"]')
            assert chat_btn.get_attribute('aria-expanded') == 'true'
            chat_btn.click()
            time.sleep(0.15)
            assert chat_btn.get_attribute('aria-expanded') == 'false'
            chat_collapsed = page.evaluate("() => document.querySelector('[data-role=\"chat-panel\"]').classList.contains('is-collapsed')")
            assert chat_collapsed is True
            chat_btn.click()
            time.sleep(0.15)
            assert chat_btn.get_attribute('aria-expanded') == 'true'
            chat_collapsed_after = page.evaluate("() => document.querySelector('[data-role=\"chat-panel\"]').classList.contains('is-collapsed')")
            assert chat_collapsed_after is False

            results['interactions']['drawer'] = {
                'combat_styles': combat_drawer_info['styleCount'],
                'autocast_spells': combat_drawer_info['spellCount'],
                'auto_retaliate_toggled': True,
                'inventory_slots': inv_slots,
                'skills_count': skills_count,
                'quests_count': quests_count,
                'equipment_count': equip_count,
                'collapsed_on_reclick': not drawer_after_collapse,
                'chat_collapse_expand_ok': True,
            }

            # 7. Test tapping a 3D world station (crafting / cooking / smithing) opens diegetic modal
            print("\n--- 7. Testing 3D World Station Modal ---")
            station_targets = get_clickable_targets(page, ['crafting', 'cooking', 'smithing', 'shop'])
            print(f"In-bounds station/shop targets: {[(t.get('type'), t.get('id'), round(t['x']), round(t['y']), t['isCanvasUnobstructed']) for t in station_targets]}")

            station_candidates = []
            for pref_type in ('crafting', 'cooking', 'smithing', 'shop'):
                station_candidates.extend(
                    [t for t in station_targets if t.get('type') == pref_type and t['isCanvasUnobstructed']]
                )

            station_modal_info = {'attempted': False, 'target': None, 'opened': False}
            for cand in station_candidates[:3]:
                station_modal_info['attempted'] = True
                station_modal_info['target'] = cand
                print(f"Tapping 3D station '{cand['type']}:{cand['id']}' at ({cand['x']:.1f},{cand['y']:.1f})")
                page.mouse.click(cand['x'], cand['y'])
                m_deadline = time.time() + 7.5
                while time.time() < m_deadline:
                    info = page.evaluate("""() => {
                        const modal = document.querySelector('[data-role="station-modal"], [data-role="shop-modal"], .dialogue-modal');
                        if (!modal) return null;
                        const r = modal.getBoundingClientRect();
                        return {
                            role: modal.getAttribute('data-role') || modal.className,
                            speaker: document.querySelector('.dialogue-speaker')?.textContent || '',
                            width: Math.round(r.width),
                            height: Math.round(r.height),
                            itemCards: modal.querySelectorAll('.modal-item-card').length,
                        };
                    }""")
                    if info:
                        station_modal_info['opened'] = True
                        station_modal_info['modal'] = info
                        break
                    time.sleep(0.15)
                if station_modal_info['opened']:
                    break

            print(f"Station modal result: {station_modal_info}")
            assert station_modal_info['opened'] is True, f"Expected 3D station tap to open diegetic modal; got {station_modal_info}"
            s6 = os.path.join(OUT_DIR, '06_station_modal_844x390.png')
            page.screenshot(path=s6)
            results['screenshots']['06_station_modal'] = {'path': s6, 'analysis': analyze_image(s6)}
            page.locator('button[data-action="close-modal"]').click(timeout=5000)
            time.sleep(0.2)
            results['interactions']['station_modal'] = station_modal_info

            # 8. Console Errors, WebGL Warnings & Uncaught Page Errors
            print("\n--- 8. Errors & Warnings Check ---")
            print(f"Console errors: {len(console_errors)} | Uncaught errors: {len(uncaught_errors)} | HTTP errors: {len(http_errors)} | WebGL warnings: {len(webgl_warnings)} | Total warnings: {len(console_warnings)}")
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
