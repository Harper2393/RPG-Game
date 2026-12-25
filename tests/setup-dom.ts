// Lightweight DOM simulation for headless unit tests without external packages
export class DOMElement {
  tagName: string;
  attributes: Record<string, string> = {};
  children: DOMElement[] = [];
  parentNode: DOMElement | null = null;
  _textContent: string = '';

  get textContent(): string {
    if (this.children.length === 0) return this._textContent;
    return this.children.map(c => c.textContent).join(' ') + (this._textContent ? ' ' + this._textContent : '');
  }

  set textContent(val: string) {
    this._textContent = val;
  }
  eventListeners: Record<string, Array<(e: any) => void>> = {};
  disabled: boolean = false;
  value: string = '';
  style: Record<string, string> = {};

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
  }

  get className(): string {
    return this.attributes['class'] || '';
  }

  set className(val: string) {
    this.attributes['class'] = val;
  }

  get id(): string {
    return this.attributes['id'] || '';
  }

  set id(val: string) {
    this.attributes['id'] = val;
  }

  get classList() {
    return {
      contains: (cls: string) => {
        const classes = (this.className || '').split(/\s+/).filter(Boolean);
        return classes.includes(cls);
      },
      add: (cls: string) => {
        if (!this.classList.contains(cls)) {
          this.className = (this.className ? this.className + ' ' : '') + cls;
        }
      },
      remove: (cls: string) => {
        const classes = (this.className || '').split(/\s+/).filter(c => c && c !== cls);
        this.className = classes.join(' ');
      },
      toggle: (cls: string, force?: boolean) => {
        const has = this.classList.contains(cls);
        const shouldAdd = force !== undefined ? force : !has;
        if (shouldAdd) this.classList.add(cls);
        else this.classList.remove(cls);
        return shouldAdd;
      }
    };
  }

  getAttribute(name: string): string | null {
    return this.attributes[name.toLowerCase()] ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name.toLowerCase()] = String(value);
  }

  removeAttribute(name: string): void {
    delete this.attributes[name.toLowerCase()];
  }

  hasAttribute(name: string): boolean {
    return name.toLowerCase() in this.attributes;
  }

  appendChild(child: DOMElement): DOMElement {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  remove(): void {
    if (this.parentNode) {
      const idx = this.parentNode.children.indexOf(this);
      if (idx !== -1) {
        this.parentNode.children.splice(idx, 1);
      }
      this.parentNode = null;
    }
  }

  addEventListener(type: string, handler: (e: any) => void): void {
    if (!this.eventListeners[type]) {
      this.eventListeners[type] = [];
    }
    this.eventListeners[type].push(handler);
  }

  removeEventListener(type: string, handler: (e: any) => void): void {
    if (this.eventListeners[type]) {
      this.eventListeners[type] = this.eventListeners[type].filter(h => h !== handler);
    }
  }

  dispatchEvent(event: { type: string; target?: any; bubbles?: boolean; stopPropagation?: () => void }): boolean {
    try { event.target = this; } catch { Object.defineProperty(event, 'target', { value: this, configurable: true }); }
    let current: DOMElement | null = this;
    while (current) {
      const listeners = current.eventListeners[event.type];
      if (listeners) {
        for (const handler of listeners) {
          handler(event);
        }
      }
      if (!event.bubbles) break;
      current = current.parentNode;
    }
    return true;
  }

  click(): void {
    this.dispatchEvent({
      type: 'click',
      bubbles: true,
      stopPropagation: () => {}
    });
  }

  closest(selector: string): DOMElement | null {
    let current: DOMElement | null = this;
    while (current) {
      if (matchesSelector(current, selector)) return current;
      current = current.parentNode;
    }
    return null;
  }

  contains(other: any): boolean {
    let current: DOMElement | null = other;
    while (current) {
      if (current === this) return true;
      current = current.parentNode;
    }
    return false;
  }

  querySelector(selector: string): DOMElement | null {
    return querySelectorInternal(this, selector);
  }

  querySelectorAll(selector: string): DOMElement[] {
    const results: DOMElement[] = [];
    querySelectorAllInternal(this, selector, results);
    return results;
  }

  set innerHTML(html: string) {
    this.children = [];
    this.textContent = '';
    parseHTMLToDOM(html, this);
  }

  get innerHTML(): string {
    return this.children.map(c => serializeDOM(c)).join('') || this.textContent;
  }
}

function matchesSelector(el: DOMElement, sel: string): boolean {
  sel = sel.trim();
  // Compound selector like button[data-tab="skills"] or [data-role="hud-root"] or .inv-slot
  const parts = sel.match(/^([a-zA-Z0-9]+)?(\.[a-zA-Z0-9_-]+)?(\[[^\]]+\])?(\[[^\]]+\])?$/);
  if (!parts) {
    if (sel.startsWith('.')) return el.classList.contains(sel.slice(1));
    if (sel.startsWith('#')) return el.id === sel.slice(1);
    if (/^[a-zA-Z0-9]+$/.test(sel)) return el.tagName.toLowerCase() === sel.toLowerCase();
    return false;
  }

  const [, tag, cls, attr1, attr2] = parts;
  if (tag && el.tagName.toLowerCase() !== tag.toLowerCase()) return false;
  if (cls && !el.classList.contains(cls.slice(1))) return false;
  if (attr1 && !matchesAttr(el, attr1)) return false;
  if (attr2 && !matchesAttr(el, attr2)) return false;
  return true;
}

function matchesAttr(el: DOMElement, attrStr: string): boolean {
  const m = attrStr.match(/^\[([a-zA-Z0-9_-]+)(?:=(["]?)([^"\]]*)\2)?\]$/);
  if (!m) return false;
  const [, name, , val] = m;
  if (val === undefined) return el.hasAttribute(name);
  return el.getAttribute(name) === val;
}

function querySelectorInternal(root: DOMElement, selector: string): DOMElement | null {
  for (const child of root.children) {
    if (matchesSelector(child, selector)) return child;
    const found = querySelectorInternal(child, selector);
    if (found) return found;
  }
  return null;
}

function querySelectorAllInternal(root: DOMElement, selector: string, acc: DOMElement[]): void {
  for (const child of root.children) {
    if (matchesSelector(child, selector)) acc.push(child);
    querySelectorAllInternal(child, selector, acc);
  }
}

function serializeDOM(el: DOMElement): string {
  const attrs = Object.entries(el.attributes).map(([k, v]) => ` ${k}="${v}"`).join('');
  const inner = el.children.map(c => serializeDOM(c)).join('') || el.textContent;
  return `<${el.tagName.toLowerCase()}${attrs}>${inner}</${el.tagName.toLowerCase()}>`;
}

function parseHTMLToDOM(html: string, parent: DOMElement): void {
  const tagRegex = /<\/?([a-zA-Z0-9_-]+)([^>]*?)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  let currentParent: DOMElement = parent;
  const stack: DOMElement[] = [parent];

  const voidTags = new Set([
    'IMG',
    'BR',
    'HR',
    'INPUT',
    'RECT',
    'CIRCLE',
    'PATH',
    'LINE',
    'POLYGON',
    'POLYLINE',
    'ELLIPSE',
    'STOP',
    'USE'
  ]);

  while ((match = tagRegex.exec(html)) !== null) {
    const [full, tagName, attrStr, text] = match;
    if (text) {
      const clean = text.trim();
      if (clean) {
        currentParent.textContent = (currentParent.textContent ? currentParent.textContent + ' ' : '') + clean;
      }
      continue;
    }

    if (full.startsWith('</')) {
      // Closing tag
      if (stack.length > 1) {
        stack.pop();
        currentParent = stack[stack.length - 1];
      }
    } else {
      // Opening tag
      const el = new DOMElement(tagName);
      if (attrStr) {
        const attrRegex = /([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^>\s]+)))?/g;
        let attrMatch: RegExpExecArray | null;
        while ((attrMatch = attrRegex.exec(attrStr)) !== null) {
          const name = attrMatch[1];
          const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
          el.setAttribute(name, val);
          if (name === 'disabled') el.disabled = true;
          if (name === 'value') el.value = val;
        }
      }
      currentParent.appendChild(el);

      const isSelfClosing = full.endsWith('/>') || voidTags.has(el.tagName);
      if (!isSelfClosing) {
        stack.push(el);
        currentParent = el;
      }
    }
  }
}

const mockDoc = {
  body: new DOMElement('body'),
  createElement(tag: string) {
    return new DOMElement(tag);
  },
  getElementById(id: string) {
    return this.body.querySelector(`#${id}`);
  }
};

(globalThis as any).document = mockDoc;
(globalThis as any).window = globalThis;
(globalThis as any).HTMLElement = DOMElement;
(globalThis as any).HTMLButtonElement = DOMElement;
(globalThis as any).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
