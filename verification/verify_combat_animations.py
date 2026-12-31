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
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_combat_verify')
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


def orbit_camera(page, dx_pixels, dy_pixels=0, settle_frames=6):
    """Synchronously dispatch pointer drag on canvas so SwiftShader lag never triggers long-press menu."""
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
            // Immediate >12px jump cancels long-press timer and enters drag mode
            const jumpX = dx === 0 ? 12 : Math.sign(dx) * Math.min(Math.abs(dx), 14);
            const jumpY = dy === 0 ? 0 : Math.sign(dy) * Math.min(Math.abs(dy), 14);
            canvas.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: sx + jumpX, clientY: sy + jumpY }));
            canvas.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: sx + dx, clientY: sy + dy }));
            canvas.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0, clientX: sx + dx, clientY: sy + dy }));
        }""",
        [dx_pixels, dy_pixels],
    )
    # Wait for smooth orbit damp to settle
    wait_frames(page, settle_frames)
    return page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")


def teleport_player(page, x, z, zoom=2.6, settle_frames=2):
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


def prepare_ephemeral_inventory(page):
    """Boost combat stats to 60 and add all weapon/shield/ammo/rune items we need once."""
    page.evaluate(
        """() => {
            const dbg = window.__ELDORIA_DEBUG__;
            const s = dbg.getState();
            for (const sk of ['attack', 'strength', 'defence', 'ranged', 'magic']) {
                if (s.skills?.[sk]) s.skills[sk].level = Math.max(s.skills[sk].level, 60);
            }
            const items = [
                ['rune_sword', 1],
                ['rune_shield', 1],
                ['rune_axe', 1],
                ['oak_shortbow', 1],
                ['apprentice_staff', 1],
                ['iron_arrow', 500],
                ['air_rune', 500],
                ['water_rune', 500],
                ['earth_rune', 500],
                ['fire_rune', 500],
                ['mind_rune', 500],
            ];
            for (const [itemId, qty] of items) {
                const exists = s.inventory.some(slot => slot && slot.itemId === itemId);
                if (exists) continue;
                const empty = s.inventory.findIndex(slot => !slot);
                if (empty >= 0) s.inventory[empty] = { itemId, quantity: qty };
            }
        }"""
    )


def equip_items_ephemeral(page, item_ids, unequip_shield=False):
    dismiss_context_menu(page)
    if unequip_shield:
        page.evaluate(
            """() => {
                const s = window.__ELDORIA_DEBUG__.getState();
                if (s.equipment?.shield) {
                    const empty = s.inventory.findIndex(slot => !slot);
                    if (empty >= 0) s.inventory[empty] = s.equipment.shield;
                    s.equipment.shield = null;
                }
            }"""
        )

    inv_tab = page.locator('button.rail-tab-btn[data-tab="inventory"]').first
    if inv_tab.count() > 0:
        inv_tab.click()
        wait_frames(page, 1)

    run_btn = page.locator('button[data-action="toggle-run"]').first
    if run_btn.count() > 0 and run_btn.is_visible():
        run_btn.click()
        run_btn.click()
        wait_frames(page, 1)

    for item_id in item_ids:
        idx = page.evaluate(
            """(id) => window.__ELDORIA_DEBUG__.getState().inventory.findIndex(s => s && s.itemId === id)""",
            item_id,
        )
        if idx < 0:
            print(f"  WARN: {item_id} not found in inventory", flush=True)
            continue
        slot_btn = page.locator(f'button[data-action="select-slot"][data-slot-index="{idx}"]').first
        if slot_btn.count() > 0 and slot_btn.is_visible():
            slot_btn.scroll_into_view_if_needed()
            slot_btn.click()
            equip_btn = page.locator('button[data-action="equip-slot"]').first
            if equip_btn.count() > 0 and equip_btn.is_visible() and equip_btn.is_enabled():
                equip_btn.click()
                wait_frames(page, 1)

    close_drawer = page.locator('button[data-action="close-drawer"]').first
    if close_drawer.count() > 0 and close_drawer.is_visible():
        close_drawer.click()
    wait_frames(page, 2)
    return page.evaluate("() => window.__ELDORIA_DEBUG__.getPlayerEquipmentVisual()")


def log_equip_visual(label, eq):
    print(
        f"  [{label}] weapon={eq.get('weaponItemId')}, shield={eq.get('shieldItemId')}",
        flush=True,
    )


def save_shot(page, filename, note=""):
    dismiss_context_menu(page)
    path = os.path.join(OUT_DIR, filename)
    page.screenshot(path=path)
    cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
    print(
        f"Saved {filename} (zoom={cam['distance']:.2f}, yaw={cam['yaw']:.2f}, "
        f"pitch={cam['pitch']:.2f}, player=({cam['playerX']:.2f}, {cam['playerZ']:.2f})) {note}",
        flush=True,
    )
    return path


def set_combat_style(page, style_id):
    combat_tab = page.locator('button.rail-tab-btn[data-tab="combat"]').first
    if combat_tab.count() > 0:
        combat_tab.click()
        wait_frames(page, 1)
        btn = page.locator(f'button[data-style="{style_id}"], button[data-action="set-style"][data-id="{style_id}"]').first
        if btn.count() > 0 and btn.is_visible():
            btn.click()
            wait_frames(page, 1)
        close_drawer = page.locator('button[data-action="close-drawer"]').first
        if close_drawer.count() > 0 and close_drawer.is_visible():
            close_drawer.click()
            wait_frames(page, 1)


def trigger_combat_burst(page, enemy_ids, preferred_spawn_ids, prefix, dist_offset=1.8, zoom=4.0, burst_count=4):
    dismiss_context_menu(page)
    target = page.evaluate(
        """([ids, prefs]) => {
            const dbg = window.__ELDORIA_DEBUG__;
            const monsters = dbg.getMonsters().filter(m => !m.isDead && ids.includes(m.enemyId));
            monsters.sort((a, b) => {
                const pa = (prefs || []).includes(a.spawnId) ? 1 : 0;
                const pb = (prefs || []).includes(b.spawnId) ? 1 : 0;
                return pb - pa;
            });
            const m = monsters[0];
            if (!m) return null;
            return {
                spawnId: m.spawnId,
                enemyId: m.enemyId,
                x: m.rig?.root?.position?.x ?? m.x ?? 0,
                z: m.rig?.root?.position?.z ?? m.z ?? 0,
            };
        }""",
        [enemy_ids, preferred_spawn_ids],
    )
    if not target:
        print(f"  WARN: No live monster found for {enemy_ids}", flush=True)
        return []

    cam_before = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
    yaw = cam_before['yaw']
    right_x = math.cos(yaw)
    right_z = -math.sin(yaw)
    fwd_x = math.sin(yaw)
    fwd_z = math.cos(yaw)
    px = target['x'] - right_x * dist_offset + fwd_x * 0.2
    pz = target['z'] - right_z * dist_offset + fwd_z * 0.2
    teleport_player(page, px, pz, zoom=zoom, settle_frames=2)

    all_targets = page.evaluate(
        """() => window.__ELDORIA_DEBUG__.getTargets().map(t => ({
            id: t.id, kind: t.kind, label: t.label,
            x: Math.round(t.x), y: Math.round(t.y),
            screenX: Math.round(t.screenX ?? -1), screenY: Math.round(t.screenY ?? -1)
        }))"""
    )
    match = [
        t for t in all_targets
        if (t.get('id') and target['spawnId'] in str(t['id']))
        or (t.get('label') and any(k in str(t['label']).lower() for k in ('cow', 'goblin', 'chicken', 'rat')))
    ]
    if not match:
        print(f"  WARN: No clickable target matched {target['spawnId']}", flush=True)
        return []

    chosen = match[0]
    tx = chosen['x'] if chosen['x'] > 0 else chosen['screenX']
    ty = chosen['y'] if chosen['y'] > 0 else chosen['screenY']
    if not (15 < tx < 829 and 15 < ty < 375):
        print(f"  WARN: Target offscreen: {chosen}", flush=True)
        return []

    page.mouse.click(tx, ty)
    wait_frames(page, 2)
    task = page.evaluate("() => window.__ELDORIA_DEBUG__.getActiveTask()")
    print(f"  Combat click on {target['spawnId']} ({target['enemyId']}) -> task={task}", flush=True)

    saved = []
    for i in range(burst_count):
        wait_frames(page, 1)
        out = os.path.join(OUT_DIR, f"{prefix}_{i+1}.png")
        page.screenshot(path=out)
        saved.append(out)
    print(f"  Saved {len(saved)} burst frames for {prefix}", flush=True)
    return saved


def run_verification():
    print("=== Combat Grips, Animations & VFX WebGL Verifier (844x390) ===", flush=True)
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

            # Enter gameplay with Swept Hair for unobstructed silhouette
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

            # Pre-populate ephemeral inventory once
            prepare_ephemeral_inventory(page)

            # Open clear plaza spot east of fountain
            cam0 = teleport_player(page, 4.5, 4.2, zoom=3.1, settle_frames=2)
            print(f"Initial camera: yaw={cam0['yaw']:.2f}, pitch={cam0['pitch']:.2f}, dist={cam0['distance']:.2f}", flush=True)

            # Orbit ~180° around player to face the FRONT of the hero (deltaX=450 => -3.15 rad)
            cam_front = orbit_camera(page, 450, dy_pixels=35, settle_frames=8)
            print(f"Front camera: yaw={cam_front['yaw']:.2f}, pitch={cam_front['pitch']:.2f}", flush=True)
            assert abs(cam_front['yaw'] - cam0['yaw']) > 1.0, f"Camera orbit failed: yaw stayed {cam_front['yaw']}"

            staff_only = '--staff-only' in sys.argv

            if not staff_only:
                # 1) Sword & Shield grip — front 3/4 view + side silhouette
                eq_sword = equip_items_ephemeral(page, ['rune_sword', 'rune_shield'])
                log_equip_visual('Sword+Shield', eq_sword)
                teleport_player(page, 4.5, 4.2, zoom=3.05, settle_frames=2)
                save_shot(page, '01_sword_shield_front.png', 'Rune Sword + Rune Kiteshield front view')

                # Orbit ~80° to side silhouette
                orbit_camera(page, 195, settle_frames=7)
                save_shot(page, '02_sword_shield_side.png', 'Side silhouette (sword & shield profile)')

                # Orbit back to front-ish 3/4 (~160° opposite side showing shield clearly)
                orbit_camera(page, -340, settle_frames=7)
                save_shot(page, '02b_sword_shield_3quarter.png', '3/4 shield-side silhouette')

                # Return to front view
                orbit_camera(page, 145, settle_frames=6)

                # 2) Axe grip close-up (no shield)
                eq_axe = equip_items_ephemeral(page, ['rune_axe'], unequip_shield=True)
                log_equip_visual('Axe', eq_axe)
                teleport_player(page, 4.5, 4.2, zoom=3.05, settle_frames=2)
                save_shot(page, '03_axe_grip_front.png', 'Rune Axe front grip')

                orbit_camera(page, 175, settle_frames=7)
                save_shot(page, '03b_axe_grip_side.png', 'Rune Axe side profile (forward blade plane)')
                orbit_camera(page, -175, settle_frames=6)

                # 3) Bow grip close-up (left off-hand + vertical limbs + nocked arrow)
                eq_bow = equip_items_ephemeral(page, ['oak_shortbow'], unequip_shield=True)
                log_equip_visual('Bow', eq_bow)
                teleport_player(page, 4.5, 4.2, zoom=3.15, settle_frames=2)
                save_shot(page, '04_bow_grip_front.png', 'Oak Shortbow front/off-hand grip')

                orbit_camera(page, -165, settle_frames=7)
                save_shot(page, '04b_bow_grip_side.png', 'Oak Shortbow side silhouette (vertical limbs)')
                orbit_camera(page, 165, settle_frames=6)

            # 4) Magic Staff grip close-up (upright staff with crystal tip above shoulder)
            eq_staff = equip_items_ephemeral(page, ['apprentice_staff'], unequip_shield=True)
            log_equip_visual('Staff', eq_staff)
            teleport_player(page, 4.5, 4.2, zoom=3.4, settle_frames=2)
            save_shot(page, '05_staff_grip_front.png', 'Apprentice Staff front upright grip')

            orbit_camera(page, 170, settle_frames=7)
            save_shot(page, '05b_staff_grip_side.png', 'Apprentice Staff side silhouette')

            if not staff_only:
                # 5) Live combat bursts against pasture cow / goblin (zoom out slightly for readable full pose)
                orbit_camera(page, -170, settle_frames=6)
                equip_items_ephemeral(page, ['rune_sword', 'rune_shield'])
                trigger_combat_burst(page, ['meadow_cow', 'goblin'], ['cow_1', 'cow_2'], '06_melee_burst', dist_offset=1.6, zoom=4.2, burst_count=3)

                equip_items_ephemeral(page, ['oak_shortbow'], unequip_shield=True)
                set_combat_style(page, 'ranged_accurate')
                trigger_combat_burst(page, ['meadow_cow', 'goblin'], ['cow_2', 'cow_1'], '07_bow_burst', dist_offset=3.2, zoom=4.8, burst_count=3)

                equip_items_ephemeral(page, ['apprentice_staff'], unequip_shield=True)
                set_combat_style(page, 'magic_autocast')
                trigger_combat_burst(page, ['meadow_cow', 'goblin'], ['cow_2', 'cow_1'], '08_magic_burst', dist_offset=3.2, zoom=4.8, burst_count=3)

            assert page.locator('.scene-fallback').count() == 0, "Unexpected .scene-fallback after combat"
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
    print("PASS: Combat animation WebGL verification completed with zero new errors/warnings.", flush=True)


if __name__ == '__main__':
    run_verification()
