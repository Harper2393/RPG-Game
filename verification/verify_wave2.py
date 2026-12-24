import functools
import http.server
import json
import os
import sys
import threading
import time
import warnings
from PIL import Image
from playwright.sync_api import sync_playwright

warnings.filterwarnings('ignore', category=DeprecationWarning)

PORT = 8089
DIST_DIR = '/home/antigravity/Harper2393/RPG-Game/dist'
SCREENSHOT_DIR = '/home/antigravity/Harper2393/RPG-Game/verification'

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

def start_server(port, directory):
    handler = functools.partial(QuietHandler, directory=directory)
    httpd = http.server.HTTPServer(('127.0.0.1', port), handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd

def analyze_image(path):
    img = Image.open(path).convert('RGB')
    w, h = img.size
    pixels = [img.getpixel((x, y)) for y in range(h) for x in range(w)]
    total_pixels = len(pixels)
    
    r_vals = [p[0] for p in pixels]
    g_vals = [p[1] for p in pixels]
    b_vals = [p[2] for p in pixels]
    
    avg_r = sum(r_vals) / total_pixels
    avg_g = sum(g_vals) / total_pixels
    avg_b = sum(b_vals) / total_pixels
    
    variance_r = sum((x - avg_r) ** 2 for x in r_vals) / total_pixels
    variance_g = sum((x - avg_g) ** 2 for x in g_vals) / total_pixels
    variance_b = sum((x - avg_b) ** 2 for x in b_vals) / total_pixels
    total_std = (variance_r + variance_g + variance_b) ** 0.5
    
    unique_colors = len(set(pixels))
    
    return {
        'width': w,
        'height': h,
        'total_pixels': total_pixels,
        'avg_rgb': (round(avg_r, 1), round(avg_g, 1), round(avg_b, 1)),
        'std_dev': round(total_std, 2),
        'unique_colors': unique_colors,
        'is_non_blank': unique_colors > 200 and total_std > 10.0
    }

def run_verification():
    print(f"=== Wave 2 Quality, Visual & Headless WebGL Verifier ===")
    os.makedirs(SCREENSHOT_DIR, exist_ok=True)
    
    server = start_server(PORT, DIST_DIR)
    print(f"Local test server listening at http://127.0.0.1:{PORT} serving {DIST_DIR}")
    
    console_errors = []
    console_warnings = []
    uncaught_errors = []
    
    results = {
        'webgl_context': {},
        'layout_bounds': {},
        'interactions': {},
        'screenshots': {},
        'errors': {
            'console_errors': [],
            'uncaught_errors': []
        },
        'passed': False
    }
    
    with sync_playwright() as p:
        print("Launching Playwright Chromium with Angle/SwiftShader WebGL flags...")
        browser = p.chromium.launch(
            headless=True,
            args=[
                '--use-gl=angle',
                '--use-angle=swiftshader',
                '--enable-webgl',
                '--ignore-gpu-blocklist',
                '--no-sandbox'
            ]
        )
        
        context = browser.new_context(
            viewport={'width': 844, 'height': 390},
            has_touch=True,
            is_mobile=True,
            device_scale_factor=1.0
        )
        
        page = context.new_page()
        
        def on_console(msg):
            if msg.type == 'error':
                console_errors.append(msg.text)
                print(f"[Console Error]: {msg.text}")
            elif msg.type == 'warning':
                console_warnings.append(msg.text)

        def on_page_error(err):
            uncaught_errors.append(str(err))
            print(f"[Page Error]: {err}")

        page.on("console", on_console)
        page.on("pageerror", on_page_error)
        
        print("Navigating to http://127.0.0.1:8089 ...")
        page.goto(f"http://127.0.0.1:{PORT}")
        page.wait_for_selector('[data-role="hud-root"]', timeout=5000)
        page.wait_for_selector('canvas.scene-canvas', timeout=5000)
        
        time.sleep(1.5)
        
        # 1. Verify Active 3D WebGL Scene & Context
        print("\n--- 1. Checking Active 3D WebGL Context ---")
        webgl_info = page.evaluate("""() => {
            const canvas = document.querySelector('canvas.scene-canvas');
            if (!canvas) return { error: 'Canvas not found' };
            
            const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
            if (!gl) return { error: 'WebGL context could not be acquired' };
            
            const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
            const renderer = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
            const vendor = debugInfo ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
            const version = gl.getParameter(gl.VERSION);
            const shadingLang = gl.getParameter(gl.SHADING_LANGUAGE_VERSION);
            const isContextLost = gl.isContextLost();
            
            const fallback = document.querySelector('.scene-fallback');
            
            return {
                canvasPresent: true,
                canvasWidth: canvas.width,
                canvasHeight: canvas.height,
                clientWidth: canvas.clientWidth,
                clientHeight: canvas.clientHeight,
                isContextLost: isContextLost,
                renderer: renderer,
                vendor: vendor,
                version: version,
                shadingLanguage: shadingLang,
                fallbackActive: fallback !== null && fallback.offsetParent !== null
            };
        }""")
        
        print(f"WebGL Renderer: {webgl_info.get('renderer')}")
        print(f"WebGL Vendor: {webgl_info.get('vendor')}")
        print(f"WebGL Version: {webgl_info.get('version')}")
        print(f"Canvas Size: {webgl_info.get('canvasWidth')}x{webgl_info.get('canvasHeight')} (client: {webgl_info.get('clientWidth')}x{webgl_info.get('clientHeight')})")
        print(f"Context Lost: {webgl_info.get('isContextLost')}, Fallback Active: {webgl_info.get('fallbackActive')}")
        
        assert webgl_info.get('canvasPresent') is True, "Scene canvas missing"
        assert webgl_info.get('isContextLost') is False, "WebGL context is lost"
        assert webgl_info.get('fallbackActive') is False, "Fallback should not be active when WebGL works"
        assert webgl_info.get('canvasWidth', 0) > 0, "Canvas width must be > 0"
        assert webgl_info.get('canvasHeight', 0) > 0, "Canvas height must be > 0"
        results['webgl_context'] = webgl_info
        
        # 2. Check 844x390 Ergonomics, Viewport Bounds and Zero Overflow
        print("\n--- 2. Checking 844x390 Forced-Landscape Bounds & Ergonomics ---")
        bounds_info = page.evaluate("""() => {
            const root = document.querySelector('[data-role="hud-root"]');
            const statusBar = document.querySelector('.status-bar');
            const stageCol = document.querySelector('.stage-column');
            const stageViewport = document.querySelector('[data-role="stage-viewport"]');
            const lowerStrip = document.querySelector('.lower-strip');
            const rightPanel = document.querySelector('aside.panel');
            const rotateOverlay = document.querySelector('[data-role="rotate-overlay"]');
            
            const docEl = document.documentElement;
            const body = document.body;
            
            const rootRect = root.getBoundingClientRect();
            const statusRect = statusBar.getBoundingClientRect();
            const stageRect = stageViewport.getBoundingClientRect();
            const lowerRect = lowerStrip.getBoundingClientRect();
            const rightRect = rightPanel.getBoundingClientRect();
            
            const rotateComputedDisplay = window.getComputedStyle(rotateOverlay).display;
            
            return {
                windowInnerWidth: window.innerWidth,
                windowInnerHeight: window.innerHeight,
                docScrollWidth: docEl.scrollWidth,
                docScrollHeight: docEl.scrollHeight,
                bodyScrollWidth: body.scrollWidth,
                bodyScrollHeight: body.scrollHeight,
                root: { width: rootRect.width, height: rootRect.height, top: rootRect.top, left: rootRect.left },
                statusBar: { width: statusRect.width, height: statusRect.height, top: statusRect.top },
                stageViewport: { width: stageRect.width, height: stageRect.height, top: stageRect.top },
                lowerStrip: { width: lowerRect.width, height: lowerRect.height, top: lowerRect.top },
                rightPanel: { width: rightRect.width, height: rightRect.height, left: rightRect.left },
                rotateOverlayVisible: rotateComputedDisplay !== 'none'
            };
        }""")
        
        print(f"Viewport: {bounds_info['windowInnerWidth']}x{bounds_info['windowInnerHeight']}")
        print(f"Doc Scroll Bounds: {bounds_info['docScrollWidth']}x{bounds_info['docScrollHeight']}")
        print(f"HUD Root Bounds: {bounds_info['root']['width']}x{bounds_info['root']['height']}")
        print(f"Status Bar: {bounds_info['statusBar']['width']}x{bounds_info['statusBar']['height']}")
        print(f"Stage Viewport: {bounds_info['stageViewport']['width']}x{bounds_info['stageViewport']['height']}")
        print(f"Lower Strip: {bounds_info['lowerStrip']['width']}x{bounds_info['lowerStrip']['height']}")
        print(f"Right Panel: {bounds_info['rightPanel']['width']}x{bounds_info['rightPanel']['height']}")
        print(f"Rotate Overlay Visible: {bounds_info['rotateOverlayVisible']}")
        
        assert bounds_info['windowInnerWidth'] == 844, "Expected 844 width"
        assert bounds_info['windowInnerHeight'] == 390, "Expected 390 height"
        assert bounds_info['docScrollWidth'] <= 844, "Document horizontal overflow detected"
        assert bounds_info['docScrollHeight'] <= 390, "Document vertical overflow detected"
        assert abs(bounds_info['root']['width'] - 844) < 1.0, "Root HUD width mismatch"
        assert abs(bounds_info['root']['height'] - 390) < 1.0, "Root HUD height mismatch"
        assert bounds_info['stageViewport']['height'] >= 115, "Stage viewport min-height violated"
        assert bounds_info['rotateOverlayVisible'] is False, "Rotate overlay should be hidden in 844x390 landscape"
        results['layout_bounds'] = bounds_info
        
        # 3. Capture Initial View Screenshot & Analyze Pixels
        print("\n--- 3. Capturing Initial Courtyard View ---")
        screenshot1_path = os.path.join(SCREENSHOT_DIR, '01_initial_courtyard_844x390.png')
        page.screenshot(path=screenshot1_path)
        analysis1 = analyze_image(screenshot1_path)
        print(f"Saved: {screenshot1_path}")
        print(f"Pixel stats: avg_rgb={analysis1['avg_rgb']}, std_dev={analysis1['std_dev']}, unique_colors={analysis1['unique_colors']}")
        assert analysis1['is_non_blank'], f"Initial render appears blank or monocolor: {analysis1}"
        results['screenshots']['initial'] = {'path': screenshot1_path, 'analysis': analysis1}
        
        # 4. Test Touch / Pointer Interactions: Tap-to-Move on Ground & Tap-to-Interact
        print("\n--- 4. Testing Tap-to-Move and Tap-to-Interact in 3D Scene ---")
        canvas_box = page.locator('canvas.scene-canvas').bounding_box()
        assert canvas_box is not None, "Canvas bounding box is null"
        
        click_x = canvas_box['x'] + canvas_box['width'] * 0.48
        click_y = canvas_box['y'] + canvas_box['height'] * 0.70
        print(f"Tapping canvas at ground position ({click_x:.1f}, {click_y:.1f}) for tap-to-move")
        page.mouse.click(click_x, click_y)
        time.sleep(0.4)
        
        hearth_x = canvas_box['x'] + canvas_box['width'] * 0.50
        hearth_y = canvas_box['y'] + canvas_box['height'] * 0.52
        print(f"Tapping 3D world object (Courtyard Hearth) at ({hearth_x:.1f}, {hearth_y:.1f})")
        page.mouse.click(hearth_x, hearth_y)
        time.sleep(0.4)
        
        log_entries = page.evaluate("""() => {
            return Array.from(document.querySelectorAll('.event-line')).map(el => el.textContent);
        }""")
        print(f"Event Log Entries Count: {len(log_entries)}")
        results['interactions']['tap_interactions'] = {'clicked_ground': (click_x, click_y), 'clicked_hearth': (hearth_x, hearth_y), 'log_entries_count': len(log_entries)}
        
        # 5. Test HUD Right-Panel Tabs Navigation
        print("\n--- 5. Testing HUD Right-Panel Tabs Navigation ---")
        for tab_name in ['skills', 'quests', 'equipment', 'inventory']:
            tab_btn = page.locator(f'button[data-tab="{tab_name}"]')
            tab_btn.click()
            time.sleep(0.2)
            active_class = tab_btn.get_attribute('class') or ''
            assert 'is-active' in active_class, f"Tab {tab_name} not active after click"
            print(f"Tab '{tab_name}' activated cleanly")
        results['interactions']['right_tabs'] = True
        
        # 6. Test Activity Tabs Navigation
        print("\n--- 6. Testing Activity Tabs Navigation ---")
        for act_tab in ['gather', 'artisan', 'town', 'combat']:
            act_btn = page.locator(f'button[data-activity-tab="{act_tab}"]')
            act_btn.click()
            time.sleep(0.2)
            active_class = act_btn.get_attribute('class') or ''
            assert 'is-active' in active_class, f"Activity tab {act_tab} not active after click"
            print(f"Activity tab '{act_tab}' activated cleanly")
        results['interactions']['activity_tabs'] = True
        
        # 7. Start Combat & Capture Combat State Screenshot
        print("\n--- 7. Engaging in Combat & Testing Hitsplats/Enemy Health Bar ---")
        page.locator('button[data-activity-tab="combat"]').click()
        time.sleep(0.2)
        
        goblin_btn = page.locator('button[data-action="start_combat"][data-enemy-id="goblin_fighter"]')
        if goblin_btn.count() == 0:
            goblin_btn = page.locator('.action-card').first
        
        print("Clicking Fight Goblin Fighter...")
        goblin_btn.click()
        time.sleep(2.5)
        
        combat_state = page.evaluate("""() => {
            const enemyCard = document.querySelector('.enemy-hud-card');
            const enemyBar = document.querySelector('.bar-fill.enemy');
            const logs = Array.from(document.querySelectorAll('.event-line')).slice(-5).map(el => el.textContent);
            return {
                enemyCardVisible: enemyCard !== null && enemyCard.offsetParent !== null,
                enemyBarWidth: enemyBar ? enemyBar.style.width : null,
                recentLogs: logs
            };
        }""")
        print(f"Combat HUD active: {combat_state['enemyCardVisible']}, Enemy Bar: {combat_state['enemyBarWidth']}")
        assert combat_state['enemyCardVisible'] is True, "Enemy HUD card should be visible during combat"
        results['interactions']['combat'] = combat_state
        
        screenshot2_path = os.path.join(SCREENSHOT_DIR, '02_combat_state_844x390.png')
        page.screenshot(path=screenshot2_path)
        analysis2 = analyze_image(screenshot2_path)
        print(f"Saved: {screenshot2_path}")
        assert analysis2['is_non_blank'], "Combat screenshot is blank"
        results['screenshots']['combat'] = {'path': screenshot2_path, 'analysis': analysis2}
        
        # 8. Start Gathering Task (Woodcutting) & Capture Screenshot
        print("\n--- 8. Engaging in Gathering (Woodcutting) & Testing Progress ---")
        page.locator('button[data-activity-tab="gather"]').click()
        time.sleep(0.3)
        
        tree_btn = page.locator('button[data-action="start_gather"][data-node-id="tree_normal"]')
        if tree_btn.count() == 0:
            tree_btn = page.locator('.action-card').first
        print("Clicking Normal Tree gathering...")
        tree_btn.click()
        time.sleep(2.5)
        
        gather_state = page.evaluate("""() => {
            const taskLabel = document.querySelector('.task-label');
            const taskFill = document.querySelector('.bar-fill.progress');
            const barText = document.querySelector('.bar-wrap.task-bar .bar-text');
            const logs = Array.from(document.querySelectorAll('.event-line')).slice(-4).map(el => el.textContent);
            return {
                taskLabel: taskLabel ? taskLabel.textContent : '',
                taskFillWidth: taskFill ? taskFill.style.width : '',
                barText: barText ? barText.textContent : '',
                recentLogs: logs
            };
        }""")
        print(f"Task: {gather_state['taskLabel']}, Progress Text: {gather_state['barText']}, Fill: {gather_state['taskFillWidth']}")
        results['interactions']['gathering'] = gather_state
        
        screenshot3_path = os.path.join(SCREENSHOT_DIR, '03_gathering_woodcutting_844x390.png')
        page.screenshot(path=screenshot3_path)
        analysis3 = analyze_image(screenshot3_path)
        print(f"Saved: {screenshot3_path}")
        assert analysis3['is_non_blank'], "Gathering screenshot is blank"
        results['screenshots']['gathering'] = {'path': screenshot3_path, 'analysis': analysis3}
        
        # 9. Test Town Tab & Dialogue Modal
        print("\n--- 9. Testing Town NPC Dialogue Modal ---")
        page.locator('button[data-activity-tab="town"]').click()
        time.sleep(0.3)
        
        # Click on Elara to open dialogue
        elara_card = page.locator('button[data-action="talk-npc"][data-id="elara"]')
        assert elara_card.count() > 0, "Elara NPC card not found"
        elara_card.click()
        time.sleep(0.5)
        
        dialogue_state = page.evaluate("""() => {
            const modal = document.querySelector('.modal-backdrop');
            const title = document.querySelector('.dialogue-speaker');
            const text = document.querySelector('.dialogue-text');
            const choices = Array.from(document.querySelectorAll('.dialogue-choices button')).map(b => b.textContent.trim());
            return {
                modalVisible: modal !== null && window.getComputedStyle(modal).display !== 'none' && modal.getBoundingClientRect().width > 0,
                speaker: title ? title.textContent : '',
                text: text ? text.textContent : '',
                choices: choices
            };
        }""")
        print(f"Dialogue modal active: {dialogue_state['modalVisible']}, Speaker: '{dialogue_state['speaker']}', Choices: {dialogue_state['choices']}")
        assert dialogue_state['modalVisible'] is True, "Dialogue modal failed to open"
        
        screenshot4_path = os.path.join(SCREENSHOT_DIR, '04_dialogue_modal_844x390.png')
        page.screenshot(path=screenshot4_path)
        analysis4 = analyze_image(screenshot4_path)
        print(f"Saved: {screenshot4_path}")
        assert analysis4['is_non_blank'], "Dialogue screenshot is blank"
        results['screenshots']['dialogue'] = {'path': screenshot4_path, 'analysis': analysis4}
        
        # Advance dialogue or close modal
        close_btn = page.locator('button[data-action="close-modal"]')
        if close_btn.count() > 0:
            close_btn.click()
            time.sleep(0.3)
        
        # 10. Test Town Shops Subtab
        print("\n--- 10. Testing Town Shops Subtab ---")
        shops_subtab = page.locator('button[data-action="town-sub"][data-id="shops"]')
        assert shops_subtab.count() > 0, "Shops subtab button not found"
        shops_subtab.click()
        time.sleep(0.4)
        
        shop_state = page.evaluate("""() => {
            const shopGrid = document.querySelector('[data-role="shop-buy-grid"]');
            const buyButtons = Array.from(shopGrid ? shopGrid.querySelectorAll('button') : []).map(b => b.textContent.trim());
            return {
                gridVisible: shopGrid !== null,
                itemsCount: buyButtons.length
            };
        }""")
        print(f"Town Shops Grid: {shop_state['gridVisible']}, Stocked items: {shop_state['itemsCount']}")
        assert shop_state['itemsCount'] > 0, "Shop buy grid empty"
        
        screenshot5_path = os.path.join(SCREENSHOT_DIR, '05_town_shops_844x390.png')
        page.screenshot(path=screenshot5_path)
        analysis5 = analyze_image(screenshot5_path)
        print(f"Saved: {screenshot5_path}")
        assert analysis5['is_non_blank'], "Town shops screenshot is blank"
        results['screenshots']['town_shops'] = {'path': screenshot5_path, 'analysis': analysis5}
        
        # 11. Test Persistence Save Button
        print("\n--- 11. Testing Persistence Save Button ---")
        save_btn = page.locator('button[data-action="save"]')
        save_btn.click()
        time.sleep(0.4)
        save_badge = page.locator('[data-role="save-badge"]').text_content()
        print(f"Save Badge text: '{save_badge}'")
        assert 'Saved' in (save_badge or ''), f"Save badge did not update: {save_badge}"
        results['interactions']['save_button'] = save_badge
        
        # 12. Assert Zero Console Errors and Page Errors
        print("\n--- 12. Asserting Console and Page Errors ---")
        print(f"Console Errors: {len(console_errors)}")
        print(f"Uncaught Errors: {len(uncaught_errors)}")
        results['errors']['console_errors'] = console_errors
        results['errors']['uncaught_errors'] = uncaught_errors
        
        assert len(console_errors) == 0, f"Found console errors: {console_errors}"
        assert len(uncaught_errors) == 0, f"Found uncaught page errors: {uncaught_errors}"
        
        results['passed'] = True
        print("\n ALL VERIFICATION CHECKS PASSED CLEANLY!")
        
        browser.close()

    report_path = os.path.join(SCREENSHOT_DIR, 'verification_summary.json')
    with open(report_path, 'w') as f:
        json.dump(results, f, indent=2)
    print(f"Verification summary written to {report_path}")

if __name__ == '__main__':
    run_verification()
