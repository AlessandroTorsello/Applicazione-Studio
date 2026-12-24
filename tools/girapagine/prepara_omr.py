#!/usr/bin/env python3
"""Prepara la cartella «omr» dell'app (5.2, SPEC § 28.4): il riconoscimento delle note dai PDF dentro l'app.
Modelli TrOMR di homr (https://github.com/liebharc/homr, AGPL-3.0): encoder quantizzato a 8 bit (53 → 15 MB, stesse
note sulle prove), decoder già a 8 bit (47 MB); onnxruntime-web 1.20.1 (MIT) in versione solo WASM; vocabolario.
Fuori dal repository (pesa circa 75 MB): build.py la copia da <cartella> (quinto argomento o variabile OMR).
Uso: /tmp/homrenv/bin/python tools/girapagine/prepara_omr.py <cartella> <node_modules di onnxruntime-web>"""
import json, os, shutil, sys
from onnxruntime.quantization import quantize_dynamic, QuantType
import homr
from homr.transformer.configs import Config

out, ortw = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
c = Config()
enc = c.filepaths.encoder_path; dec = c.filepaths.decoder_path
if not os.path.exists(enc):
    sys.exit('Modelli di homr mancanti: lancia homr una volta per scaricarli')
quantize_dynamic(enc, os.path.join(out, 'encoder.onnx'), weight_type=QuantType.QUInt8)
shutil.copy(dec, os.path.join(out, 'decoder.onnx'))
inv = lambda d: [k for k, _ in sorted(d.items(), key=lambda kv: kv[1])]
json.dump({'rhythm': inv(c.rhythm_vocab), 'pitch': inv(c.pitch_vocab), 'lift': inv(c.lift_vocab), 'position': inv(c.position_vocab),
           'articulation_n': len(c.articulation_vocab), 'slur_n': len(c.slur_vocab), 'eos': c.eos_token, 'max_seq_len': c.max_seq_len,
           'heads': c.decoder_heads, 'head_dim': c.decoder_dim // c.decoder_heads, 'depth': c.decoder_depth,
           'mean': 0.7931, 'std': 0.1738, 'h': c.max_height, 'w': c.max_width},
          open(os.path.join(out, 'vocab.json'), 'w'))
d = os.path.join(ortw, 'dist')
for f in ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']:
    shutil.copy(os.path.join(d, f), out)
[shutil.copy(os.path.join(ortw, f), os.path.join(out, f + '-onnxruntime')) for f in os.listdir(ortw) if f.upper().startswith('LICENSE')]
open(os.path.join(out, 'LEGGIMI.txt'), 'w').write('Modelli TrOMR di homr (AGPL-3.0, https://github.com/liebharc/homr), onnxruntime-web 1.20.1 (MIT).\n')
print('ok', sorted(os.listdir(out)))
