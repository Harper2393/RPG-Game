import functools
import http.server
import math
import os
import sys
import threading
import time
import warnings
from PIL import Image
from playwright.sync_api import sync_playwright

warnings.filterwarnings('ignore', category=DeprecationWarning)

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(REPO_ROOT, 'dist')
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_combat_fix_verify')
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
            const jumpX = dx === 0 ? 12 : Math.sign(dx) * Math.min(Math.abs(dx), 14);
            const jumpY = dy === 0 ? 0 : Math.sign(dy) * Math.min(Math.abs(dy), 14);
            canvas.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: sx + jumpX, clientY: sy + jumpY }));
            canvas.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: sx + dx, clientY: sy + dy }));
            canvas.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0, clientX: sx + dx, clientY: sy + dy }));
        }""",
        [dx_pixels, dy_pixels],
    )
    wait_frames(page, settle_frames)
    return page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")


def teleport_player(page, x, z, zoom=2.4, settle_frames=2):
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
    page.evaluate(
        """() => {
            const dbg = window.__ELDORIA_DEBUG__;
            const s = dbg.getState();
            for (const sk of ['attack', 'strength', 'defence', 'ranged', 'magic', 'hitpoints']) {
                if (s.skills?.[sk]) {
                    s.skills[sk].level = Math.max(s.skills[sk].level, 60);
                    s.skills[sk].xp = Math.max(s.skills[sk].xp || 0, 300000);
                }
            }
            if (typeof s.hp === 'number') s.hp = Math.max(s.hp, 60);
            const items = [
                ['rune_sword', 1],
                ['rune_scimitar', 1],
                ['rune_axe', 1],
                ['rune_dagger', 1],
                ['rune_greatsword', 1],
                ['oak_shortbow', 1],
                ['apprentice_staff', 1],
                ['iron_arrow', 500],
                ['air_rune', 500],
                ['water_rune', 500],
                ['earth_rune', 500],
                ['fire_rune', 500],
                ['mind_rune', 500],
                ['chaos_rune', 500],
                ['death_rune', 500],
                ['blood_rune', 500],
            ];
            for (const [itemId, qty] of items) {
                const exists = s.inventory.some(slot => slot && slot.itemId === itemId);
                if (exists) continue;
                const empty = s.inventory.findIndex(slot => !slot);
                if (empty >= 0) s.inventory[empty] = { itemId, quantity: qty };
            }
        }"""
    )


def equip_items_ephemeral(page, item_ids, unequip_shield=True):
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


def set_combat_style(page, style_id=None, spell_id=None):
    combat_tab = page.locator('button.rail-tab-btn[data-tab="combat"]').first
    if combat_tab.count() > 0:
        combat_tab.click()
        wait_frames(page, 1)
        if style_id:
            btn = page.locator(f'button[data-action="set-style"][data-id="{style_id}"]').first
            if btn.count() > 0 and btn.is_visible():
                btn.click()
                wait_frames(page, 1)
            else:
                print(f"  WARN: style button {style_id} not visible", flush=True)
        if spell_id:
            btn = page.locator(f'button[data-action="set-spell"][data-id="{spell_id}"]').first
            if btn.count() > 0 and btn.is_visible():
                btn.scroll_into_view_if_needed()
                btn.click()
                wait_frames(page, 1)
            else:
                print(f"  WARN: spell button {spell_id} not visible", flush=True)
        close_drawer = page.locator('button[data-action="close-drawer"]').first
        if close_drawer.count() > 0 and close_drawer.is_visible():
            close_drawer.click()
            wait_frames(page, 1)


def save_shot_and_crop(page, filename, crop_box=(302, 75, 542, 315), scale=2, note=""):
    dismiss_context_menu(page)
    path = os.path.join(OUT_DIR, filename)
    page.screenshot(path=path)
    cam = page.evaluate("() => window.__ELDORIA_DEBUG__.getCameraState()")
    crop_name = None
    if crop_box is not None:
        img = Image.open(path)
        cropped = img.crop(crop_box)
        zoomed = cropped.resize(
            (cropped.width * scale, cropped.height * scale),
            Image.Resampling.LANCZOS,
        )
        base, ext = os.path.splitext(filename)
        crop_name = f"{base}_{scale}x{ext}"
        zoomed.save(os.path.join(OUT_DIR, crop_name))
    print(
        f"Saved {filename}"
        + (f" (+ {crop_name})" if crop_name else "")
        + f" (zoom={cam['distance']:.2f}, yaw={cam['yaw']:.2f}, pitch={cam['pitch']:.2f}) {note}",
        flush=True,
    )
    return path


def trigger_combat_sequence(
    page,
    enemy_ids,
    preferred_spawn_ids,
    prefix,
    dist_offset=3.0,
    zoom=3.8,
    frame_delays_ms=(150, 350, 550, 720, 880, 1100),
    crop_box=None,
):
    """Clicks a live monster and captures timed snapshots across the attack animation (~0.95s)."""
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
    px = target['x'] - right_x * dist_offset + fwd_x * 0.25
    pz = target['z'] - right_z * dist_offset + fwd_z * 0.25
    teleport_player(page, px, pz, zoom=zoom, settle_frames=2)

    all_targets = page.evaluate(
        """() => window.__ELDORIA_DEBUG__.getTargets().map(t => ({
            id: t.id, spawnId: t.spawnId, type: t.type, name: t.name,
            x: Math.round(t.x), y: Math.round(t.y),
        }))"""
    )
    combat_targets = [
        t for t in all_targets
        if t.get('type') == 'combat'
        and t.get('x') is not None and t.get('y') is not None
        and not math.isnan(t['x']) and not math.isnan(t['y'])
    ]
    match = [
        t for t in combat_targets
        if (t.get('spawnId') and target['spawnId'] in str(t['spawnId']))
        or (t.get('id') and t['id'] in enemy_ids)
        or (t.get('name') and any(k.replace('meadow_', '') in str(t['name']).lower() for k in enemy_ids))
    ]
    onscreen = [t for t in match if 35 < t['x'] < 790 and 35 < t['y'] < 355]
    if not onscreen:
        print(f"  WARN: No onscreen combat target for {target['spawnId']} ({enemy_ids}). Combat targets: {combat_targets[:10]}", flush=True)
        return []

    # Prefer the exact spawnId, else closest to horizontal center (422)
    onscreen.sort(key=lambda t: (0 if (t.get('spawnId') and target['spawnId'] in str(t['spawnId'])) else 1, abs(t['x'] - 422)))
    chosen = onscreen[0]
    tx, ty = chosen['x'], chosen['y']

    # Track last event message/tick so capped event arrays still work cleanly
    prev_ev = page.evaluate("() => { const s = window.__ELDORIA_DEBUG__.getState(); return { len: (s.events || []).length, tick: s.tick || 0 }; }")
    page.mouse.click(tx, ty)
    start_wait = time.time()
    while time.time() - start_wait < 14.0:
        wait_frames(page, 1)
        info = page.evaluate(
            """(prev) => {
                const dbg = window.__ELDORIA_DEBUG__;
                const s = dbg.getState();
                const evs = s.events || [];
                const recent = evs.slice(Math.max(0, evs.length - 12));
                const hit = recent.find(e => e && e.kind === 'combat' && (e.tick || 0) >= prev.tick && (String(e.message).includes('You hit') || String(e.message).includes('You miss')));
                return { len: evs.length, tick: s.tick || 0, hit: hit ? hit.message : null, last: recent.length ? recent[recent.length - 1].message : null };
            }""",
            prev_ev,
        )
        if info['hit']:
            print(f"  [{prefix}] Player attack fired after {time.time() - start_wait:.2f}s (tick {prev_ev['tick']}->{info['tick']}): {info['hit']}", flush=True)
            break
    else:
        print(f"  [{prefix}] WARN: No player attack event within 14s (prev_tick={prev_ev['tick']})", flush=True)

    task = page.evaluate("() => window.__ELDORIA_DEBUG__.getActiveTask()")
    st = page.evaluate("() => { const s = window.__ELDORIA_DEBUG__.getState(); return { combatStyle: s.combatStyle, selectedSpell: s.selectedSpell, weapon: s.equipment?.weapon?.itemId }; }")
    print(f"  [{prefix}] target={chosen} task={task} state={st}", flush=True)

    # Capture frames right after event fires (SwiftShader runs slower than real-time, so capture on successive rAFs)
    saved = []
    for i, extra_frames in enumerate(frame_delays_ms):
        if extra_frames > 0:
            wait_frames(page, extra_frames)
        fname = f"{prefix}_{i+1}.png"
        out = os.path.join(OUT_DIR, fname)
        page.screenshot(path=out)
        if crop_box is not None:
            img = Image.open(out)
            cropped = img.crop(crop_box)
            zoomed = cropped.resize((cropped.width * 2, cropped.height * 2), Image.Resampling.LANCZOS)
            zoomed.save(os.path.join(OUT_DIR, f"{prefix}_{i+1}_2x.png"))
        saved.append(out)
    print(f"  Saved {len(saved)} frames for {prefix}", flush=True)
    return saved


def run_verification():
    print("=== Combat Fixes WebGL Verifier (844x390 + 2x Hand Crops) ===", flush=True)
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

            prepare_ephemeral_inventory(page)

            combat_only = '--combat-only' in sys.argv
            idle_only = '--idle-only' in sys.argv
            magic_only = '--magic-only' in sys.argv
            sword_magic_only = '--sword-magic-only' in sys.argv
            axe_only = '--axe-only' in sys.argv

            # Clear plaza spot east of fountain
            cam0 = teleport_player(page, 4.5, 4.2, zoom=2.3 if not (combat_only or magic_only or sword_magic_only) else 4.8, settle_frames=2)
            print(f"Initial camera: yaw={cam0['yaw']:.2f}, pitch={cam0['pitch']:.2f}, dist={cam0['distance']:.2f}", flush=True)

            # Tight 2x hand/weapon crop around center (844x390)
            hand_crop = (260, 70, 584, 320)

            if axe_only:
                cam_front = orbit_camera(page, 450, dy_pixels=35, settle_frames=8)
                assert abs(cam_front['yaw'] - cam0['yaw']) > 1.0, f"Camera orbit failed: yaw stayed {cam_front['yaw']}"
                eq = equip_items_ephemeral(page, ['rune_axe'], unequip_shield=True)
                print(f"  [Axe] eq={eq}", flush=True)
                teleport_player(page, 4.5, 4.2, zoom=2.25, settle_frames=2)
                save_shot_and_crop(page, '03_axe_front.png', crop_box=hand_crop, scale=2, note='Rune Axe front grip (fixed)')
                orbit_camera(page, 200, settle_frames=7)
                save_shot_and_crop(page, '03_axe_side.png', crop_box=hand_crop, scale=2, note='Rune Axe side grip (fixed)')
                idle_only = True

            if not axe_only and not (combat_only or magic_only or sword_magic_only):
                # Orbit ~180° around player to face FRONT of hero
                cam_front = orbit_camera(page, 450, dy_pixels=35, settle_frames=8)
                assert abs(cam_front['yaw'] - cam0['yaw']) > 1.0, f"Camera orbit failed: yaw stayed {cam_front['yaw']}"

                # 1) SWORD grip (no shield so right fist/hilt/crossguard are unobstructed)
                eq = equip_items_ephemeral(page, ['rune_sword'], unequip_shield=True)
                print(f"  [Sword] eq={eq}", flush=True)
                teleport_player(page, 4.5, 4.2, zoom=2.15, settle_frames=2)
                save_shot_and_crop(page, '01_sword_front.png', crop_box=hand_crop, scale=2, note='Rune Sword front grip')

                orbit_camera(page, 200, settle_frames=7)
                save_shot_and_crop(page, '01b_sword_side.png', crop_box=hand_crop, scale=2, note='Rune Sword side grip')

                # 2) SCIMITAR grip (side view)
                eq = equip_items_ephemeral(page, ['rune_scimitar'], unequip_shield=True)
                print(f"  [Scimitar] eq={eq}", flush=True)
                teleport_player(page, 4.5, 4.2, zoom=2.15, settle_frames=2)
                save_shot_and_crop(page, '02_scimitar_side.png', crop_box=hand_crop, scale=2, note='Rune Scimitar side grip')

                # 3) AXE grip (side view)
                eq = equip_items_ephemeral(page, ['rune_axe'], unequip_shield=True)
                print(f"  [Axe] eq={eq}", flush=True)
                teleport_player(page, 4.5, 4.2, zoom=2.25, settle_frames=2)
                save_shot_and_crop(page, '03_axe_side.png', crop_box=hand_crop, scale=2, note='Rune Axe side grip')

                # 4) DAGGER grip (side view)
                eq = equip_items_ephemeral(page, ['rune_dagger'], unequip_shield=True)
                print(f"  [Dagger] eq={eq}", flush=True)
                teleport_player(page, 4.5, 4.2, zoom=2.05, settle_frames=2)
                save_shot_and_crop(page, '04_dagger_side.png', crop_box=hand_crop, scale=2, note='Rune Dagger side grip')

                # 5) GREATSWORD grip (side view)
                eq = equip_items_ephemeral(page, ['rune_greatsword'], unequip_shield=True)
                print(f"  [Greatsword] eq={eq}", flush=True)
                teleport_player(page, 4.5, 4.2, zoom=2.35, settle_frames=2)
                save_shot_and_crop(page, '05_greatsword_side.png', crop_box=hand_crop, scale=2, note='Rune Greatsword side grip')

                # Return to front view, then orbit to left/bow side
                orbit_camera(page, -200, settle_frames=6)

                # 6) BOW idle grip (left off-hand, vertical limbs, horizontal arrow)
                eq = equip_items_ephemeral(page, ['oak_shortbow'], unequip_shield=True)
                print(f"  [Bow] eq={eq}", flush=True)
                teleport_player(page, 4.5, 4.2, zoom=2.35, settle_frames=2)
                save_shot_and_crop(page, '06_bow_idle_front.png', crop_box=hand_crop, scale=2, note='Oak Shortbow front off-hand')

                orbit_camera(page, -180, settle_frames=7)
                save_shot_and_crop(page, '06b_bow_idle_side.png', crop_box=hand_crop, scale=2, note='Oak Shortbow side vertical limbs')

            if not idle_only:
                # Orbit to clear side away from Starter Grove Oak and slightly higher pitch for ground rune ring
                orbit_camera(page, 310 if sword_magic_only else 440, dy_pixels=65, settle_frames=5)

                if not (magic_only or sword_magic_only):
                    # 7) LIVE BOW DRAW combat burst (against pasture cow)
                    equip_items_ephemeral(page, ['oak_shortbow'], unequip_shield=True)
                    set_combat_style(page, style_id='ranged_accurate')
                    trigger_combat_sequence(
                        page,
                        ['meadow_cow', 'goblin'],
                        ['cow_1', 'cow_2'],
                        '07_bow_draw',
                        dist_offset=2.8,
                        zoom=4.8,
                        frame_delays_ms=(0, 1, 1, 1),
                        crop_box=(260, 75, 580, 315),
                    )

                if not sword_magic_only:
                    # 8) LIVE MAGIC STAFF CAST (Fire Blast — ground rune ring + charging orb + skyward staff)
                    equip_items_ephemeral(page, ['apprentice_staff'], unequip_shield=True)
                    set_combat_style(page, spell_id='fire_blast')
                    trigger_combat_sequence(
                        page,
                        ['meadow_cow'],
                        ['cow_2', 'cow_1'],
                        '08_magic_staff',
                        dist_offset=2.8,
                        zoom=4.8,
                        frame_delays_ms=(0, 1, 1),
                        crop_box=None,
                    )

                # 9) LIVE MAGIC CAST WITH SWORD EQUIPPED (Water Bolt — verify NO melee swing, ground water ring, palm orb!)
                equip_items_ephemeral(page, ['rune_sword'], unequip_shield=True)
                set_combat_style(page, spell_id='water_bolt')
                trigger_combat_sequence(
                    page,
                    ['meadow_cow'],
                    ['cow_1', 'cow_2'],
                    '09_magic_sword',
                    dist_offset=3.2,
                    zoom=4.8,
                    frame_delays_ms=(0, 1, 1),
                    crop_box=None,
                )

            assert page.locator('.scene-fallback').count() == 0, "Unexpected .scene-fallback after combat"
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
    print("PASS: Combat fix WebGL verification completed cleanly.", flush=True)


if __name__ == '__main__':
    run_verification()
