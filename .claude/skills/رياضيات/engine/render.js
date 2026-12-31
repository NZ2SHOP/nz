#!/usr/bin/env node
// node render.js config.json out.mp4 [--sheet out.jpg] [--music track.mp3] [--fps 30] [--blur 4] [--silent]
// node render.js config.json مجلد --board   ← لقطات ثابتة للستوري بورد فقط (إلزامي قبل أي رندر)
const fs = require('fs'), path = require('path'), { spawn, spawnSync } = require('child_process'), { chromium } = require('playwright');
const [cfgPath, out, ...rest] = process.argv.slice(2);
if (!cfgPath || !out) { console.error('الاستخدام: node render.js config.json out.mp4 [--sheet s.jpg] [--music m.mp3] [--fps 30] [--blur 4] [--silent]'); process.exit(1); }
const opt = (n, d) => { const i = rest.indexOf('--' + n); return i < 0 ? d : rest[i + 1]; };
const fps = +opt('fps', 30), blur = +opt('blur', 4), music = opt('music'), sheet = opt('sheet'), cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const HERE = path.dirname(path.resolve(cfgPath)), tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'riyadiyat-')); process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
function prepare() { // قص الفيديو الخام → إطارات 1080×1920 + صوت نظيف
  const src = path.resolve(HERE, cfg.footage.src); if (typeof cfg.words === 'string') cfg.words = JSON.parse(fs.readFileSync(path.resolve(HERE, cfg.words), 'utf8'));
  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=color_transfer:format=duration', '-of', 'default=nw=1', src]).stdout.toString(), hdr = /arib-std-b67|smpte2084/.test(probe), dur = +/duration=([\d.]+)/.exec(probe)[1];
  cfg.cuts = (cfg.cuts && cfg.cuts.length ? cfg.cuts : [[0, dur]]).map(([a, b]) => [Math.round(a * fps) / fps, Math.round(Math.min(b, dur) * fps) / fps]).filter(([a, b]) => b > a);
  const tone = hdr ? 'zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,' : '', n = cfg.cuts.length;
  const fc = `[0:v]fps=${fps},${tone}scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,split=${n}${cfg.cuts.map((_, i) => `[s${i}]`).join('')};[0:a]aresample=48000,highpass=f=80,acompressor=threshold=0.08:ratio=3:attack=5:release=120:makeup=2,asplit=${n}${cfg.cuts.map((_, i) => `[t${i}]`).join('')};` + cfg.cuts.map(([a, b], i) => `[s${i}]trim=${a}:${b},setpts=PTS-STARTPTS[v${i}];[t${i}]atrim=${a}:${b},asetpts=PTS-STARTPTS,afade=t=in:d=0.015,afade=t=out:st=${b - a - .015}:d=0.015[a${i}]`).join(';') + ';' + cfg.cuts.map((_, i) => `[v${i}][a${i}]`).join('') + `concat=n=${n}:v=1:a=1[v][a]`;
  const q = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-filter_complex', fc, '-map', '[v]', '-q:v', '2', path.join(tmp, 'f%06d.jpg'), '-map', '[a]', path.join(tmp, 'voice.wav')], { stdio: 'inherit' }); if (q.status) process.exit(1);
  if (cfg.footage.matte) { // المدرس المعزول: PNG شفاف لكل إطار، بنفس القص
    const m = path.resolve(HERE, cfg.footage.matte), [w, h] = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', m]).stdout.toString().trim().split(',');
    const g = `[0:v]fps=${fps},scale=${w}:${h},format=rgb24[c];[1:v]fps=${fps},format=gray[m];[c][m]alphamerge,split=${n}${cfg.cuts.map((_, i) => `[s${i}]`).join('')};` + cfg.cuts.map(([a, b], i) => `[s${i}]trim=${a}:${b},setpts=PTS-STARTPTS[v${i}]`).join(';') + ';' + cfg.cuts.map((_, i) => `[v${i}]`).join('') + `concat=n=${n}:v=1[v]`;
    if (spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-i', m, '-filter_complex', g, '-map', '[v]', '-compression_level', '1', path.join(tmp, 'm%06d.png')], { stdio: 'inherit' }).status) process.exit(1);
  }
}
if (cfg.footage) prepare();
const b64 = (f, m) => `data:${m};base64,` + fs.readFileSync(f).toString('base64');
const fgOf = f => { const m = f.replace(/f(\d+)\.jpg$/, 'm$1.png'); return cfg.footage && cfg.footage.matte && fs.existsSync(m) ? b64(m, 'image/png') : null; };
const font = (fam, f, w) => ['arabic', 'latin'].map(s => `@font-face{font-family:${fam};font-weight:${w};src:url(${b64(path.join(__dirname, 'fonts', `${f.replace('*', s)}`), 'font/woff2')});${s === 'arabic' ? 'unicode-range:U+0600-06FF,U+200C-200E,U+FB50-FDFF,U+FE70-FEFC' : 'unicode-range:U+0000-00FF,U+2000-206F'}}`).join('');

function sfx(cues, total, file) { // مؤثرات مولّدة: نظيفة الحقوق
  const sr = 44100, n = Math.ceil(total * sr), a = new Float32Array(n); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1;
  const add = (t, len, f) => { const s = Math.round(t * sr); for (let i = 0; i < len * sr && s + i < n; i++) if (s + i >= 0) a[s + i] += f(i / sr); };
  const V = {
    tick: t => add(t, .06, x => .22 * Math.sin(6.283 * 1900 * x) * Math.exp(-x * 90)),
    pop: t => add(t, .16, x => .4 * Math.sin(6.283 * (300 * x + 1400 * x * x)) * Math.exp(-x * 26)),
    hit: t => add(t, .4, x => .6 * Math.sin(6.283 * (55 * x + 9 * (1 - Math.exp(-x * 30)))) * Math.exp(-x * 11)),
    boom: t => add(t, 1.1, x => .95 * Math.sin(6.283 * (40 * x + 14 * (1 - Math.exp(-x * 18)))) * Math.exp(-x * 4.2) + .25 * rnd() * Math.exp(-x * 24)),
    whoosh: t => { let l = 0; add(t - .12, .5, x => { const e = Math.sin(Math.PI * x / .5) ** 2; l += (rnd() - l) * (.03 + .22 * e); return .5 * l * e; }); },
  };
  cues.forEach(([t, k]) => V[k](t));
  const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.tanh(a[i]) * 32000), 44 + i * 2); fs.writeFileSync(file, b);
}

(async () => {
  const browser = await chromium.launch(), page = await browser.newPage();
  page.on('pageerror', e => { console.error(e); process.exit(1); });
  await page.setContent(`<style>${font('Lalezar', 'lalezar-*-400-normal.woff2', 400)}${font('Cairo', 'cairo-*-700-normal.woff2', 700)}</style><script>window.MathJax={svg:{fontCache:'none'},startup:{typeset:false}}</script><script>${fs.readFileSync(path.join(__dirname, 'vendor/mathjax-tex-svg.js'), 'utf8').replace(/<\/script/gi, '<\\/script')}</script><script>${fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8')}</script>`);
  await page.evaluate(() => MathJax.startup.promise);
  const lg = cfg.brand.logo && path.resolve(path.dirname(cfgPath), cfg.brand.logo);
  const imgs = {}; for (const q of [...(cfg.scenes || []), ...(cfg.overlays || []), ...(cfg.tail || [])].flatMap(q => [q, ...(q.items || [])])) if (q.img) { const f = path.resolve(HERE, q.img); if (!fs.existsSync(f)) { console.error('صورة ناقصة:', q.img); process.exit(1); } imgs[q.img] = b64(f, /png$/i.test(f) ? 'image/png' : /webp$/i.test(f) ? 'image/webp' : 'image/jpeg'); }
  const info = await page.evaluate(([a, l, m]) => init(a, l, m), [cfg, lg && b64(lg, lg.endsWith('.svg') ? 'image/svg+xml' : lg.endsWith('.png') ? 'image/png' : 'image/jpeg'), imgs]);
  console.log(info.scenes.map(s => `${s.at.toFixed(2)}s ${s.type} (${s.d.toFixed(2)})`).join('\n'), `\nالمدة: ${info.total.toFixed(2)}s`);
  if (rest.includes('--board')) { // ستوري بورد: لقطات ثابتة فقط، بدون فيديو. out = مجلد
    fs.mkdirSync(out, { recursive: true }); const shots = info.scenes.map(s => ({ ...s, t: s.at + Math.max(s.d * .72, s.d - .4) }));
    if (cfg.footage) { const end = cfg.cuts.reduce((n, [a, b]) => n + b - a, 0), gaps = []; let p = 0; for (const s of info.scenes) { if (s.at - p > .6) gaps.push([p, s.at]); p = s.at + s.d; } if (end - p > .6) gaps.push([p, end]); gaps.forEach(([a, b]) => shots.push({ type: 'speaker', at: a, d: b - a, t: (a + b) / 2 })); shots.sort((a, b) => a.at - b.at); }
    for (const [i, s] of shots.entries()) { const im = path.join(tmp, `f${String(Math.floor(s.t * fps) + 1).padStart(6, '0')}.jpg`), u = await page.evaluate(([t, f, g, m]) => g ? frameEdit(t, f, 1, g, m) : frame(t, f, 1), [s.t, fps, cfg.footage && fs.existsSync(im) ? b64(im, 'image/jpeg') : null, fgOf(im)]); s.file = `${String(i + 1).padStart(2, '0')}.jpg`; fs.writeFileSync(path.join(out, s.file), Buffer.from(u.split(',')[1], 'base64')); }
    fs.writeFileSync(path.join(out, 'shots.json'), JSON.stringify(shots, null, 1)); console.log('ستوري بورد:', shots.length, 'لقطة'); await browser.close(); return;
  }
  const wav = out + '.sfx.wav'; sfx(info.cues, info.total, wav);
  const args = ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', fps, '-i', '-'], silent = rest.includes('--silent');
  if (cfg.footage) { // الصوت الأساسي هو المدرس؛ الموسيقى تنخفض تحته تلقائياً
    args.push('-i', wav, '-i', path.join(tmp, 'voice.wav')); if (music) args.push('-stream_loop', '-1', '-i', music); const v = cfg.sfxVolume ?? .3;
    args.push('-filter_complex', (music ? `[2:a]apad,asplit[v1][v2];[3:a]volume=${cfg.musicVolume ?? .25}[m];[m][v2]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[d];[1:a]volume=${v}[s];[s][v1][d]amix=inputs=3` : `[1:a]volume=${v}[s];[2:a]apad[p];[s][p]amix=inputs=2`) + ':duration=first:normalize=0,aresample=48000[a]', '-map', '0:v', '-map', '[a]', '-c:a', 'aac', '-b:a', '192k');
  } else if (!silent) { args.push('-i', wav); if (music) args.push('-stream_loop', '-1', '-i', music); args.push('-filter_complex', (music ? `[2:a]volume=0.8,afade=t=out:st=${info.total - 1}:d=1[m];[1:a]volume=0.6[s];[s][m]amix=inputs=2:duration=first:normalize=0` : '[1:a]anull') + ',loudnorm=I=-14:TP=-1.5,aresample=48000[a]', '-map', '0:v', '-map', '[a]', '-c:a', 'aac', '-b:a', '192k'); }
  args.push('-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-movflags', '+faststart', '-t', info.total, out);
  const ff = spawn('ffmpeg', args.map(String), { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise(r => ff.on('close', r)), total = Math.round(info.total * fps);
  ff.stdin.on('error', () => {});
  for (let i = 0; i < total; i++) {
    const img = path.join(tmp, `f${String(i + 1).padStart(6, '0')}.jpg`);
    const u = await page.evaluate(([t, f, b, g, m]) => g ? frameEdit(t, f, b, g, m) : frame(t, f, b), [i / fps, fps, blur, cfg.footage && fs.existsSync(img) ? b64(img, 'image/jpeg') : null, fgOf(img)]);
    if (!ff.stdin.write(Buffer.from(u.split(',')[1], 'base64'))) await Promise.race([new Promise(r => ff.stdin.once('drain', r)), done]);
    if (i % (fps * 5) === 0) console.log(`${i}/${total}`);
  }
  ff.stdin.end(); const code = await done; await browser.close(); fs.unlinkSync(wav); if (code) process.exit(code);
  if (cfg.footage) { // ضبط نهائي على -14 LUFS: قياس ثم رفع ثم محدد ذروة
    const lufs = f => +/I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-af', 'ebur128', '-f', 'null', '-']).stderr.toString().split('Summary:')[1])[1]; let g = -14 - lufs(out); const fix = path.join(tmp, 'fix.mp4');
    for (let i = 0; i < 3; i++) { spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', out, '-c:v', 'copy', '-af', `volume=${g}dB,alimiter=limit=0.82:attack=3:release=60:level=false,aresample=48000`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', fix], { stdio: 'inherit' }); const d = -14 - lufs(fix); if (Math.abs(d) < .4) break; g += d; }
    fs.copyFileSync(fix, out); console.log('الصوت:', lufs(out), 'LUFS');
  }
  if (sheet) spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', out, '-vf', 'fps=2,scale=216:-1,tile=10x' + Math.ceil(info.total * 2 / 10), '-frames:v', '1', sheet], { stdio: 'inherit' });
  console.log('تم:', out);
})().catch(e => { console.error(e); process.exit(1); });
