import functools
import http.server
import json
import os
import threading
import time
import warnings
from playwright.sync_api import sync_playwright

warnings.filterwarnings('ignore', category=DeprecationWarning)

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(REPO_ROOT, 'dist')
OUT_DIR = os.environ.get('VERIFY_OUT_DIR', '/tmp/eldoria_equip_verify')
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


def run_verification():
    print("=== Equipment 3D Mesh Sync Verifier (844x390) ===")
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

            def on_console(msg):
                if msg.type == 'error':
                    console_errors.append(msg.text)
                    print(f"[Console Error]: {msg.text}")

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

            # Seed a clean created character so we land directly in gameplay view
            page.goto(url, wait_until='domcontentloaded', timeout=60000)
            page.wait_for_selector('[data-role="hud-root"]', timeout=60000)
            page.wait_for_selector('canvas.scene-canvas', timeout=60000)
            time.sleep(3.0)

            # Ensure character creation overlay is dismissed if present
            if page.locator('[data-role="char-create-confirm"]').count() > 0:
                btn = page.locator('[data-role="char-create-confirm"]').first
                if btn.is_visible():
                    btn.click()
                    time.sleep(0.8)

            # Set close-up hero camera angle
            page.evaluate("() => window.__ELDORIA_DEBUG__.setZoom(3.2, true)")
            time.sleep(0.5)

            # 1) Empty / unarmed state
            page.evaluate("""() => {
                const dbg = window.__ELDORIA_DEBUG__;
                const st = dbg.getState();
                st.equipment = {
                    head: null, cape: null, body: null, legs: null,
                    weapon: null, shield: null, ammo: null, ring: null
                };
            }""")
            def load_with_equipment(eq_dict, filename):
                page.evaluate("""(eq) => {
                    const live = window.__ELDORIA_DEBUG__.getState();
                    live.characterCreated = true;
                    live.equipment = structuredClone(eq);
                    live.appearance = {
                        headgear: 'hair',
                        hairStyle: 'swept',
                        hairColor: '#6b4423',
                        tunicColor: '#2d5a36',
                        capeColor: '#7c1d26',
                        skinColor: '#e2c2a3'
                    };
                    const payload = {
                        version: 1,
                        savedAt: Date.now(),
                        playerName: live.playerName,
                        appearance: live.appearance,
                        starterClass: live.starterClass,
                        characterCreated: true,
                        location: live.location,
                        tickCount: live.tickCount,
                        skills: live.skills,
                        skillBoosts: live.skillBoosts,
                        currentHp: live.currentHp,
                        combatStyle: live.combatStyle,
                        selectedSpell: live.selectedSpell,
                        autoRetaliate: live.autoRetaliate,
                        inventory: live.inventory,
                        equipment: eq,
                        worldEnemies: live.worldEnemies || {},
                        quests: live.quests,
                        killCounts: live.killCounts,
                        stats: live.stats
                    };
                    localStorage.setItem('eldoria_rpg_save_v1', JSON.stringify(payload));
                }""", eq_dict)
                page.reload(wait_until='domcontentloaded', timeout=60000)
                page.wait_for_selector('[data-role="hud-root"]', timeout=60000)
                page.wait_for_selector('canvas.scene-canvas', timeout=60000)
                time.sleep(2.5)
                page.evaluate("() => window.__ELDORIA_DEBUG__.setZoom(3.0, true)")
                time.sleep(0.6)
                vis = page.evaluate("() => window.__ELDORIA_DEBUG__.getPlayerEquipmentVisual()")
                out_path = os.path.join(OUT_DIR, filename)
                page.screenshot(path=out_path)
                print(f"Shot {filename}: {json.dumps(vis)}")
                return vis

            # 1) Empty slots
            empty_eq = {
                'head': None, 'cape': None, 'body': None, 'legs': None,
                'weapon': None, 'shield': None, 'ammo': None, 'ring': None
            }
            v_empty = load_with_equipment(empty_eq, '01_empty_slots_844x390.png')
            assert v_empty['swordVisible'] is False
            assert v_empty['bowVisible'] is False
            assert v_empty['staffVisible'] is False
            assert v_empty['shieldVisible'] is False
            assert v_empty['helmVisible'] is False
            assert v_empty['capeVisible'] is False
            assert v_empty['hairVisible'] is True
            assert v_empty['torsoSocketChildren'] == 0
            assert v_empty['legsSocketChildren'] == 0
            assert v_empty['weaponAnimKind'] == 'unarmed'

            # 2) Oak Shortbow (2H) with iron_shield in slot -> bow visible, NO sword, NO shield
            bow_eq = {
                'head': None, 'cape': None, 'body': None, 'legs': None,
                'weapon': {'itemId': 'oak_shortbow', 'quantity': 1},
                'shield': {'itemId': 'iron_shield', 'quantity': 1},
                'ammo': {'itemId': 'bronze_arrow', 'quantity': 20},
                'ring': None
            }
            v_bow = load_with_equipment(bow_eq, '02_oak_shortbow_844x390.png')
            assert v_bow['bowVisible'] is True, f"Expected bowVisible=True, got {v_bow}"
            assert v_bow['swordVisible'] is False, f"Expected swordVisible=False, got {v_bow}"
            assert v_bow['shieldVisible'] is False, f"Expected shieldVisible=False for 2H bow, got {v_bow}"
            assert v_bow['weaponAnimKind'] == 'bow'

            # 3) Full Mithril kit + Warden Cape + Mithril Sword & Shield (helm hides hair)
            full_eq = {
                'head': {'itemId': 'mithril_helm', 'quantity': 1},
                'cape': {'itemId': 'warden_cape', 'quantity': 1},
                'body': {'itemId': 'mithril_body', 'quantity': 1},
                'legs': {'itemId': 'mithril_legs', 'quantity': 1},
                'weapon': {'itemId': 'mithril_sword', 'quantity': 1},
                'shield': {'itemId': 'mithril_shield', 'quantity': 1},
                'ammo': None,
                'ring': None
            }
            v_full = load_with_equipment(full_eq, '03_mithril_full_kit_844x390.png')
            assert v_full['swordVisible'] is True
            assert v_full['shieldVisible'] is True
            assert v_full['helmVisible'] is True
            assert v_full['hairVisible'] is False
            assert v_full['hoodVisible'] is False
            assert v_full['capeVisible'] is True
            assert v_full['torsoSocketChildren'] == 1
            assert v_full['legsSocketChildren'] == 1
            assert v_full['weaponAnimKind'] == 'melee'

            # 4) Staff + Mystic Hat + Robes
            mage_eq = {
                'head': {'itemId': 'mystic_hat', 'quantity': 1},
                'cape': {'itemId': 'travelers_cape', 'quantity': 1},
                'body': {'itemId': 'mystic_robe_top', 'quantity': 1},
                'legs': {'itemId': 'mystic_robe_bottom', 'quantity': 1},
                'weapon': {'itemId': 'eldorian_staff', 'quantity': 1},
                'shield': None,
                'ammo': None,
                'ring': None
            }
            v_mage = load_with_equipment(mage_eq, '04_mystic_staff_844x390.png')
            assert v_mage['staffVisible'] is True
            assert v_mage['helmVisible'] is True
            assert v_mage['hairVisible'] is False
            assert v_mage['capeVisible'] is True
            assert v_mage['weaponAnimKind'] == 'staff'

            browser.close()

        assert len(console_errors) == 0, f"Console errors: {console_errors}"
        assert len(uncaught_errors) == 0, f"Page errors: {uncaught_errors}"
        assert len(http_errors) == 0, f"HTTP errors: {http_errors}"
        print("\n=== ALL EQUIPMENT MESH CHECKS PASSED (0 console/page/HTTP errors) ===")
    finally:
        server.shutdown()


if __name__ == '__main__':
    run_verification()
