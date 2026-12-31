#!/usr/bin/env python3
"""تحليل فيديو خام: python3 analyze.py raw.mp4 outdir [--model large-v3-turbo] [--gap 0.5] [--lang ar]
يكتب words.json (كلمة + زمن) و transcript.txt و sheet.jpg و edit.json (مسودة قص بدون سكتات)."""
import argparse, json, os, subprocess, wave
os.environ.setdefault('HF_HUB_DISABLE_XET', '1')  # خادم xet محجوب في بيئة السحابة
a = argparse.ArgumentParser(); a.add_argument('src'); a.add_argument('out'); a.add_argument('--model', default='large-v3-turbo'); a.add_argument('--gap', type=float, default=.5); a.add_argument('--lang', default='ar'); a = a.parse_args()
os.makedirs(a.out, exist_ok=True); o = lambda f: os.path.join(a.out, f)
dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', a.src]))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.src, '-vf', f'fps={min(2, 40 / dur)},scale=200:-2,tile=10x4', '-frames:v', '1', o('sheet.jpg')], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.src, '-ac', '1', '-ar', '16000', o('a.wav')], check=True)
import numpy as np
from faster_whisper import WhisperModel
pcm = np.frombuffer(wave.open(o('a.wav')).readframes(-1), np.int16).astype(np.float32) / 32768
prompt = 'شرح درس رياضيات: معادلة، متغير، س، ص، جذر، كسر، مشتقة، تكامل، زاوية، مثلث، تحليل، المميز.' if a.lang == 'ar' else None
segs, _ = WhisperModel(a.model, device='cpu', compute_type='int8').transcribe(pcm, language=a.lang, word_timestamps=True, vad_filter=True, initial_prompt=prompt)
words, lines = [], []
for s in segs:
    lines.append(f'[{s.start:7.2f} → {s.end:7.2f}] {s.text.strip()}')
    words += [{'w': w.word.strip(), 's': round(w.start, 2), 'e': round(w.end, 2), 'p': round(w.probability, 2)} for w in s.words]
os.remove(o('a.wav'))
cuts = []
for w in words:
    s, e = max(0, w['s'] - .12), min(dur, w['e'] + .18)
    if cuts and w['s'] - cuts[-1][1] + .18 < a.gap: cuts[-1][1] = round(max(cuts[-1][1], e), 2)
    else: cuts.append([round(max(s, cuts[-1][1] if cuts else 0), 2), round(e, 2)])
json.dump(words, open(o('words.json'), 'w'), ensure_ascii=False, indent=0); open(o('transcript.txt'), 'w').write('\n'.join(lines))
json.dump({'theme': 'paper', 'brand': {'name': 'اسم المدرس'}, 'footage': {'src': os.path.relpath(a.src, a.out), 'focus': [.5, .38]}, 'words': 'words.json', 'cuts': cuts, 'overlays': []}, open(o('edit.json'), 'w'), ensure_ascii=False, indent=1)
print('\n'.join(lines)); low = [w for w in words if w['p'] < .5]
print(f"\nالخام {dur:.1f}s ← بعد القص {sum(b - x for x, b in cuts):.1f}s، {len(cuts)} مقطع. كلمات تحتاج مراجعة: " + '، '.join(f"{w['w']}@{w['s']}" for w in low))
