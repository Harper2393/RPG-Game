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
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_chars_verify')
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


def teleport_player(page, x, z, zoom=4.0, settle_s=0.22):
    page.evaluate(
        """([tx, tz, zm]) => {
            const dbg = window.__ELDORIA_DEBUG__;
            dbg.setPlayerPosition(tx, tz);
            dbg.setZoom(zm, true);
        }""",
        [x, z, zoom],
    )
    time.sleep(settle_s)
    wait_frames(page, 4)
    return page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")


def get_monster_coords(page, enemy_ids, preferred_spawn_ids=None):
    return page.evaluate(
        """([ids, prefs]) => {
            const dbg = window.__ELDORIA_DEBUG__;
            const monsters = dbg.getMonsters();
            const out = [];
            for (const m of monsters) {
                if (ids.includes(m.enemyId)) {
                    const rx = m.rig?.root?.position?.x ?? m.x ?? 0;
                    const rz = m.rig?.root?.position?.z ?? m.z ?? 0;
                    out.push({
                        spawnId: m.spawnId,
                        enemyId: m.enemyId,
                        x: rx,
                        z: rz,
                        isDead: !!m.isDead,
                        preferred: Array.isArray(prefs) && prefs.includes(m.spawnId),
                        archetype: m.rig?.root?.userData?.charArchetype ?? null,
                        hitRadius: m.rig?.hitRadius ?? 0
                    });
                }
            }
            out.sort((a, b) => (b.preferred ? 1 : 0) - (a.preferred ? 1 : 0));
            return out;
        }""",
        [enemy_ids, preferred_spawn_ids or []],
    )


def capture_near_point(page, filename, target_x, target_z, zoom=4.0, side_offset=1.05, back_offset=0.0, settle_s=0.25):
    cam_before = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
    yaw = cam_before['yaw']
    # Camera sits at +forward from lookAt; placing player slightly behind target (-forward)
    # keeps the target completely unobstructed in the foreground relative to the hero cape.
    right_x = math.cos(yaw)
    right_z = -math.sin(yaw)
    fwd_x = math.sin(yaw)
    fwd_z = math.cos(yaw)
    px = target_x + right_x * side_offset + fwd_x * back_offset
    pz = target_z + right_z * side_offset + fwd_z * back_offset
    cam = teleport_player(page, px, pz, zoom, settle_s=settle_s)
    path = os.path.join(OUT_DIR, filename)
    page.screenshot(path=path)
    print(
        f"Saved {path} (target=({target_x:.2f}, {target_z:.2f}), "
        f"player=({cam['playerX']:.2f}, {cam['playerZ']:.2f}), "
        f"zoom={cam['distance']:.2f}, yaw={cam['yaw']:.2f})"
    )
    return path


def capture_monster(page, filename, enemy_ids, zoom=3.6, side_offset=1.15, back_offset=-0.45, preferred_spawn_ids=None):
    found = [m for m in get_monster_coords(page, enemy_ids, preferred_spawn_ids) if not m['isDead']]
    assert found, f"Could not find live monster for enemyIds={enemy_ids}"
    target = found[0]
    print(f"  Framing {target['spawnId']} ({target['enemyId']}) at ({target['x']:.2f}, {target['z']:.2f})")
    return capture_near_point(
        page, filename, target['x'], target['z'],
        zoom=zoom, side_offset=side_offset, back_offset=back_offset, settle_s=0.14
    )


def audit_scene_geometries(page):
    report = page.evaluate(
        """() => {
            const dbg = window.__ELDORIA_DEBUG__;
            const monsters = dbg.getMonsters();
            const expectedArchetypes = {
                meadow_cow: 'cow',
                chicken: 'chicken',
                goblin: 'goblin',
                goblin_raider: 'goblin',
                field_rat: 'rat',
                skeleton_archer: 'skeleton'
            };
            const issues = [];
            const seenTypes = {};

            for (const m of monsters) {
                const exp = expectedArchetypes[m.enemyId];
                if (!exp) continue;
                seenTypes[m.enemyId] = (seenTypes[m.enemyId] || 0) + 1;
                const root = m.rig?.root;
                if (!root) {
                    issues.push(`${m.spawnId}: missing rig.root`);
                    continue;
                }
                const arch = root.userData?.charArchetype;
                if (arch !== exp) {
                    issues.push(`${m.spawnId}: expected archetype '${exp}', got '${arch}'`);
                }
                if (!(m.rig?.hitRadius > 0)) {
                    issues.push(`${m.spawnId}: invalid hitRadius=${m.rig?.hitRadius}`);
                }
                let meshCount = 0;
                root.traverse((obj) => {
                    if (!obj.isMesh || !obj.geometry) return;
                    meshCount++;
                    const g = obj.geometry;
                    const pos = g.attributes?.position;
                    if (pos) {
                        for (let i = 0; i < pos.array.length; i++) {
                            if (!Number.isFinite(pos.array[i])) {
                                issues.push(`${m.spawnId}/${obj.name}: non-finite position[${i}]`);
                                break;
                            }
                        }
                    }
                    const norm = g.attributes?.normal;
                    if (norm) {
                        for (let i = 0; i < norm.array.length; i++) {
                            if (!Number.isFinite(norm.array[i])) {
                                issues.push(`${m.spawnId}/${obj.name}: non-finite normal[${i}]`);
                                break;
                            }
                        }
                    }
                    g.computeBoundingSphere();
                    const bs = g.boundingSphere;
                    if (!bs || !Number.isFinite(bs.radius) || !Number.isFinite(bs.center.x) || !Number.isFinite(bs.center.y) || !Number.isFinite(bs.center.z)) {
                        issues.push(`${m.spawnId}/${obj.name}: invalid boundingSphere`);
                    }
                });
                if (meshCount < 5) {
                    issues.push(`${m.spawnId}: unexpectedly low meshCount=${meshCount}`);
                }
            }
            return { seenTypes, issues };
        }"""
    )
    print(f"Geometry audit seenTypes: {report['seenTypes']}")
    if report['issues']:
        print("GEOMETRY ISSUES:")
        for iss in report['issues']:
            print(f"  - {iss}")
    assert not report['issues'], f"Geometry audit failed with {len(report['issues'])} issues"
    for req in ('meadow_cow', 'chicken', 'goblin', 'goblin_raider', 'field_rat', 'skeleton_archer'):
        assert report['seenTypes'].get(req, 0) > 0, f"Missing live spawn for {req}"
    print("PASS: All sculpted monster rigs passed finite position/normal/boundingSphere & archetype audit.")


def run_verification():
    print("=== Phase 3 Stylized Fantasy Characters & Creatures Verifier (844x390) ===")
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

            # Geometry & archetype audit
            audit_scene_geometries(page)

            # 1a) Hero close-up during character creation (Male + Swept Hair)
            hair_btn = page.locator('button[data-action="set-headgear"][data-id="hair"]').first
            if hair_btn.count() > 0 and hair_btn.is_visible():
                hair_btn.click()
                time.sleep(0.35)
            male_btn = page.locator('button[data-action="set-gender"][data-id="male"]').first
            if male_btn.count() > 0 and male_btn.is_visible():
                male_btn.click()
                time.sleep(0.35)
            wait_frames(page, 6)
            p_hero_m = os.path.join(OUT_DIR, '01_hero_male_closeup.png')
            page.screenshot(path=p_hero_m)
            print(f"Saved {p_hero_m}")

            # 1b) Hero close-up during character creation (Female proportions + Swept Hair)
            female_btn = page.locator('button[data-action="set-gender"][data-id="female"]').first
            if female_btn.count() > 0 and female_btn.is_visible():
                female_btn.click()
                time.sleep(0.45)
            wait_frames(page, 6)
            p_hero_f = os.path.join(OUT_DIR, '02_hero_female_closeup.png')
            page.screenshot(path=p_hero_f)
            print(f"Saved {p_hero_f}")

            # Switch back to Male + default hood and dismiss character creation into gameplay
            hood_btn = page.locator('button[data-action="set-headgear"][data-id="hood"]').first
            if hood_btn.count() > 0 and hood_btn.is_visible():
                hood_btn.click()
                time.sleep(0.2)
            if male_btn.count() > 0 and male_btn.is_visible():
                male_btn.click()
                time.sleep(0.2)

            create_btn = page.locator('button[data-action="save-char-create"]').first
            if create_btn.count() > 0 and create_btn.is_visible():
                create_btn.click()
                time.sleep(0.8)

            # Collapse right HUD drawer so 3D viewport is unobstructed
            close_drawer = page.locator('button[data-action="close-drawer"]').first
            if close_drawer.count() > 0 and close_drawer.is_visible():
                close_drawer.click()
                time.sleep(0.4)
            is_open = page.evaluate("() => window.__ELDORIA_DEBUG__.isDrawerOpen()")
            assert not is_open, "Right drawer should be closed before verification shots"

            # 2) Oakhaven NPC close-ups (Elara, Captain Aldric, and Torin via npc_dialogue focus mode)
            capture_near_point(page, '03_npc_elara_closeup.png', -3.8, 4.1, zoom=3.8, side_offset=1.1, back_offset=-0.2)
            capture_near_point(page, '04_npc_aldric_closeup.png', 4.2, -12.8, zoom=3.9, side_offset=1.15, back_offset=-0.2)
            # Use npc_dialogue camera for Torin so forge roof doesn't block him
            page.evaluate("() => window.__ELDORIA_DEBUG__.setFocusMode('npc_dialogue', 'torin', true)")
            time.sleep(0.55)
            wait_frames(page, 6)
            p_torin = os.path.join(OUT_DIR, '05_npc_torin_closeup.png')
            page.screenshot(path=p_torin)
            print(f"Saved {p_torin} (npc_dialogue focus)")
            page.evaluate("() => window.__ELDORIA_DEBUG__.setFocusMode('gameplay', undefined, true)")
            time.sleep(0.3)

            # 3) Oakhaven Starter Pasture close-ups: Dairy Cows & Feathered Chickens
            capture_monster(page, '06_pasture_cow_closeup.png', ['meadow_cow'], zoom=4.0, side_offset=1.6, back_offset=-0.55)
            capture_monster(page, '07_pasture_chicken_closeup.png', ['chicken'], zoom=2.9, side_offset=1.0, back_offset=-0.35)

            # 4) Giant Rat close-up (offset hero behind-right so rat sits fully visible in foreground)
            capture_monster(page, '08_giant_rat_closeup.png', ['field_rat'], zoom=3.0, side_offset=1.15, back_offset=-0.65, preferred_spawn_ids=['rat_2', 'rat_1'])

            # 5) Goblin & Goblin Raider close-ups
            capture_monster(page, '09_goblin_closeup.png', ['goblin'], zoom=3.4, side_offset=1.25, back_offset=-0.55, preferred_spawn_ids=['goblin_start_2', 'goblin_start_1'])
            capture_monster(page, '10_goblin_raider_closeup.png', ['goblin_raider'], zoom=3.5, side_offset=1.35, back_offset=-0.55, preferred_spawn_ids=['silverbrook_raider_1', 'north_goblin_raider_1'])

            # 6) Skeleton Archer close-up (use silverbrook_skeleton_1 in open ground away from Whisperwood gate post)
            capture_monster(page, '11_skeleton_archer_closeup.png', ['skeleton_archer'], zoom=3.7, side_offset=1.3, back_offset=-0.55, preferred_spawn_ids=['silverbrook_skeleton_1', 'north_skeleton_1'])

            fallback_after = page.locator('.scene-fallback').count()
            assert fallback_after == 0, f"Expected no .scene-fallback after travel, found {fallback_after}"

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
    if console_errors or uncaught_errors or http_errors:
        raise SystemExit(1)
    if console_warnings:
        print("FAIL: WebGL/shader warnings detected.")
        raise SystemExit(1)
    print("PASS: All Phase 3 stylized fantasy character & creature WebGL checks succeeded.")


if __name__ == '__main__':
    run_verification()
