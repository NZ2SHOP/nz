#!/usr/bin/env python3
"""عزل المدرس عن الخلفية لوضع studio: python3 matte.py raw.mp4 matte.mkv --model rvm_mobilenetv3_fp32.onnx [--from 0 --to 5]
النموذج (GPL-3.0، غير مضمّن هنا): github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/rvm_mobilenetv3_fp32.onnx
الناتج فيديو رمادي (أبيض = المدرس) بنفس توقيت الخام و30 إطار/ث."""
import argparse, json, subprocess, numpy as np, onnxruntime as ort
a = argparse.ArgumentParser(); a.add_argument('src'); a.add_argument('out'); a.add_argument('--model', required=True); a.add_argument('--fps', type=int, default=30); a = a.parse_args()
s = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation', '-of', 'json', a.src]))['streams'][0]
w, h = s['width'], s['height']
if any(abs(d.get('rotation', 0)) == 90 for d in s.get('side_data_list', [])): w, h = h, w
k = min(1, 720 / w); w, h = int(w * k) // 2 * 2, int(h * k) // 2 * 2
rd = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', a.src, '-vf', f'fps={a.fps},scale={w}:{h}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
wr = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', f'{w}x{h}', '-r', str(a.fps), '-i', '-', '-c:v', 'ffv1', a.out], stdin=subprocess.PIPE)
net = ort.InferenceSession(a.model, providers=['CPUExecutionProvider']); r = [np.zeros((1, 1, 1, 1), np.float32)] * 4; ratio = np.array([min(1, 400 / max(w, h) * 1.25)], np.float32); n = 0
while len(b := rd.stdout.read(w * h * 3)) == w * h * 3:
    x = np.frombuffer(b, np.uint8).reshape(1, h, w, 3).transpose(0, 3, 1, 2).astype(np.float32) / 255
    _, p, *r = net.run(None, {'src': x, 'r1i': r[0], 'r2i': r[1], 'r3i': r[2], 'r4i': r[3], 'downsample_ratio': ratio}); wr.stdin.write((p[0, 0].clip(0, 1) * 255).astype(np.uint8).tobytes()); n += 1
wr.stdin.close(); wr.wait(); print('إطارات:', n, f'{w}x{h}')
