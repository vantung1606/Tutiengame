// Chạy toàn bộ bộ kiểm tra. Cần máy chủ thử: npx vite --port 5199 --host 127.0.0.1 (hoặc đặt URL=... để thử bản khác)
import { spawnSync } from 'node:child_process';
const pick = process.argv.slice(2); let bad = 0; for (const t of pick.length ? pick : ['life', 'items', 'thu', 'scroll', 'hud', 'air', 'skills', 'touch', 'ui', 'flow', 'world', 'perf']) { console.log('\n== ' + t); if (spawnSync(process.execPath, [`tests/${t}.mjs`, ...(t === 'life' ? ['nhanh'] : [])], { stdio: 'inherit' }).status) bad++; } console.log(bad ? `\n${bad} bộ có lỗi` : '\nTất cả đều đạt'); process.exit(bad ? 1 : 0);
