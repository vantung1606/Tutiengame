/** tạo phần tử gọn; chuỗi HTML chỉ dùng cho nội dung tĩnh do game tự sinh */
export function el<K extends keyof HTMLElementTagNameMap>(t: K, a: Record<string, unknown> = {}, ...c: (Node | string | null | false | undefined)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(t); for (const k in a) { const v = a[k]; if (v === undefined || v === false) continue; if (k === 'class') e.className = String(v); else if (k === 'html') e.innerHTML = String(v); else if (k === 'on') for (const [n, f] of Object.entries(v as Record<string, EventListener>)) e.addEventListener(n, f); else if (k === 'css') for (const [n, x] of Object.entries(v as Record<string, string>)) e.style.setProperty(n, x); else e.setAttribute(k, v === true ? '' : String(v)); } for (const x of c) if (x || x === '') e.append(x as Node | string); return e;
}
export const clear = (e: Element) => { while (e.firstChild) e.firstChild.remove(); };
export const fmt = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : Math.round(n).toLocaleString('vi-VN'));
