import '@fontsource/be-vietnam-pro/400.css'; import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/cormorant-garamond/600.css'; import '@fontsource/cormorant-garamond/700.css';
import './ui/style.css';
import { Game } from './game/game';
import { UI } from './ui/ui';
import { Input } from './core/input';
import { G } from './game/ctx';
const $ = (i: string) => document.getElementById(i)!;
async function main() {
  const canvas = $('game') as HTMLCanvasElement; let game: Game; try { game = new Game(canvas, import.meta.env.BASE_URL); } catch { $('bt').textContent = 'Trình duyệt này không bật được WebGL2. Hãy cập nhật Chrome hoặc bật tăng tốc phần cứng.'; return; }
  try {
    await game.boot(async (p, s) => { $('bt').textContent = s; $('bb').style.transform = `scaleX(${p})`; await new Promise((r) => (document.hidden ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0)))); });
    game.input = new Input(canvas); game.ui = new UI(game, $('ui')); game.input.onAct = (a) => game.act(a); addEventListener('resize', () => { game.resize(); game.ui.layout(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && game.running) game.persist(); }); addEventListener('pagehide', () => { if (game.running) game.persist(); });
    if (new URLSearchParams(location.search).has('test')) Object.assign(window, { __g: game, __G: G });
    $('boot').classList.add('off'); setTimeout(() => $('boot').remove(), 700); game.ui.title();
  } catch (e) { console.error(e); $('bt').textContent = 'Tải dữ liệu thất bại. Kiểm tra mạng rồi tải lại trang.'; }
}
void main();
