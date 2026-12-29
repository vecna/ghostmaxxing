#!/usr/bin/env python3
"""
Prepare the faces of the skin tone research. Three commands, each one can run again:

  masks    the skin of each image of a face list, with a face parsing model
  screen   learn from 800 random faces how the latent of the generator sets the
           L* of the skin, and list the seeds with the darkest predicted skin
  render   make the frontal image and the two other head poses of selected
           seeds, with the generator and the stages of
           scripts-dev/false-positives/synthetic/generate-faces.py

A mask is a PNG of the size of the image. Red: how much the pixel changes with
the skin (face, nose, ears, neck, eyebrows), 0 to 255. Green: the skin of the face
and the nose only. Blue: 10 x the class of the parser.

The weights are not in the repository:
  StyleGAN2   see scripts-dev/false-positives/synthetic/README.md
  BiSeNet     https://github.com/xinntao/facexlib/releases/download/v0.2.0/parsing_bisenet.pth

Requires: torch, numpy, pillow, facexlib. Runs on a CPU.
"""
import argparse
import hashlib
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

os.environ.setdefault('OMP_WAIT_POLICY', 'PASSIVE')
sys.dont_write_bytecode = True

import numpy as np  # noqa: E402
import torch  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SYNTHETIC = ROOT / 'scripts-dev' / 'false-positives' / 'synthetic'
WORK = ROOT / 'scratch' / 'research' / 'skin-tone'
PARSER_SHA256 = '468e13ca13a9b43cc0881a9f99083a430e9c0a38abd935431d1c28ee94b26567'
SKIN, NOSE, EARS, NECK, BROWS, HAIR = 1, 10, (7, 8), 14, (2, 3), 17
HAIRLINE = 6              # pixels at 512 x 512: how far the change of the skin fades into the hair
# The parser wants a face that fills the picture: it reads the generated part of the frame only.
FRAME_SCALE = 0.7
POSES = [('front', 0, 0), ('left', -20, 0), ('down', 0, -12)]
# Cheeks and forehead of the average face of the generator, in parts of the picture: x0, y0, x1, y1.
SCREEN_ZONES = [(0.30, 0.56, 0.40, 0.66), (0.60, 0.56, 0.70, 0.66), (0.42, 0.26, 0.58, 0.34)]


def log(message):
    print(message, file=sys.stderr, flush=True)


def load_script(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), SYNTHETIC / f'{name}.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def lightness(rgb):
    """L* of sRGB values from 0 to 1, in the last axis."""
    linear = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    y = linear @ np.array([0.2126729, 0.7151522, 0.0721750])
    return np.where(y > 216 / 24389, 116 * np.cbrt(y) - 16, y * 24389 / 27)


# ---------------------------------------------------------------------------
# masks
# ---------------------------------------------------------------------------

def load_parser(path):
    data = Path(path).read_bytes()
    # The file is a pickle, and a pickle can run code: only the known file is loaded.
    if hashlib.sha256(data).hexdigest() != PARSER_SHA256:
        sys.exit(f'faces: {path} is not the known file of the face parsing model. It is not loaded.')
    from facexlib.parsing.bisenet import BiSeNet
    model = BiSeNet(num_class=19)
    model.load_state_dict(torch.load(path, map_location='cpu', weights_only=False))
    return model.eval()


def parse(model, image):
    """The class of each pixel of the generated part of a framed image, at 512 x 512, and the place of this part."""
    width, _ = image.size
    side = int(round(width * FRAME_SCALE))
    at = (width - side) // 2
    crop = np.asarray(image.crop((at, at, at + side, at + side)).resize((512, 512), Image.BICUBIC), dtype=np.float32) / 255
    crop = (crop - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    return model(torch.from_numpy(crop.astype(np.float32)).permute(2, 0, 1)[None])[0][0].argmax(0).numpy(), at, side


def resize(values, side):
    return np.asarray(Image.fromarray(values.astype(np.uint8)).resize((side, side), Image.BILINEAR))


def skin_weight(classes):
    """
    The weight of the skin, 0 to 255. The eyebrows are in it: they are hair on
    skin, and eyebrows that stay the same on a darker skin become lighter than
    the skin. The parser gives a thin line of skin to the hair, thus the weight
    fades into the hair. It does not fade into the eyes, the lips or the background.
    """
    skin = np.isin(classes, (SKIN, NOSE, *EARS, NECK, *BROWS))
    near = Image.fromarray((skin * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(HAIRLINE))
    fade = np.minimum(255, 2 * np.asarray(near, dtype=np.float32)) * (classes == HAIR)
    return np.where(skin, 255, fade)


def command_masks(args):
    faces = json.loads(Path(args.faces).read_text())
    model = load_parser(args.parser)
    target = Path(args.output)
    todo = [(face, key) for face in faces['faces'] for key in face['images'] if not (target / f'{face["id"]}_{key}.png').exists()]
    target.mkdir(parents=True, exist_ok=True)
    for n, (face, key) in enumerate(todo):
        image = Image.open(Path(faces['root']) / face['images'][key]).convert('RGB')
        classes, at, side = parse(model, image)
        out = np.zeros((image.size[1], image.size[0], 3), dtype=np.uint8)
        near = np.asarray(Image.fromarray((classes * 10).astype(np.uint8)).resize((side, side), Image.NEAREST))
        out[at:at + side, at:at + side] = np.stack([resize(skin_weight(classes), side), resize(np.isin(classes, (SKIN, NOSE)) * 255, side), near], axis=-1)
        Image.fromarray(out).save(target / f'{face["id"]}_{key}.png')
        if n % 50 == 0:
            log(f'masks: {n} / {len(todo)}')
    print(f'masks: {len(todo)} new -> {target}')


# ---------------------------------------------------------------------------
# screen, render
# ---------------------------------------------------------------------------

def make_work(gf, args):
    work = gf.Work(argparse.Namespace(work=args.work, weights=args.weights, samples=args.samples, first_seed=args.first_sample,
                                      candidates=0, step=3.0, output=args.work, identities=0))
    return work


def set_probe(gf, tfjs_wasm):
    """The stages of generate-faces.py measure the poses with skin-tone.mjs. The three poses of this research are enough."""
    def probe(folder, output, age=False):
        command = ['node', str(HERE / 'skin-tone.mjs'), 'look', '--dir', str(folder), '--output', str(output)] + (['--age'] if age else [])
        subprocess.run(command + (['--tfjs-wasm', tfjs_wasm] if tfjs_wasm else []), check=True, cwd=ROOT)
        return json.loads(Path(output).read_text())
    gf.probe = probe
    gf.POSES = POSES


def prepare(args):
    gf = load_script('generate-faces')
    set_probe(gf, args.tfjs_wasm)
    work = gf.Work(argparse.Namespace(work=args.work, weights=args.weights, samples=args.samples, first_seed=args.first_sample,
                                      candidates=0, step=3.0))
    if not (work.dir / 'directions.npy').exists():
        gf.stage_sample(work)
        gf.stage_fit(work)
    return gf, work


def zone_lightness(file):
    """An approximate L* of the skin: the generator puts the eyes of each face in the same place."""
    picture = np.asarray(Image.open(file).convert('RGB'), dtype=np.float64) / 255
    size = picture.shape[0]
    zones = [picture[int(y0 * size):int(y1 * size), int(x0 * size):int(x1 * size)].reshape(-1, 3) for x0, y0, x1, y1 in SCREEN_ZONES]
    return float(np.median(lightness(np.concatenate(zones))))


def ridge(x, y, strength):
    centre, middle = x.mean(0), y.mean()
    a = x - centre
    b = np.linalg.solve(a.T @ a + strength * len(x) * np.eye(a.shape[1]), a.T @ (y - middle))
    return lambda new: (new - centre) @ b + middle


def command_screen(args):
    gf, work = prepare(args)
    files = sorted((work.dir / 'samples').glob('*.jpg'), key=lambda f: int(f.stem))
    x = torch.stack([work.latent(int(f.stem)) for f in files]).numpy().astype(np.float64)
    y = np.array([zone_lightness(f) for f in files])
    best = (-1, None)
    for strength in (0.01, 0.03, 0.1, 0.3, 1.0):
        predicted = np.zeros(len(y))
        for part in range(5):
            test = np.arange(len(y)) % 5 == part
            predicted[test] = ridge(x[~test], y[~test], strength)(x[test])
        best = max(best, (float(np.corrcoef(predicted, y)[0, 1]), strength))
    predict = ridge(x, y, best[1])
    seeds = np.arange(args.first_seed, args.first_seed + args.count)
    values = []
    for i in range(0, len(seeds), 4096):
        z = torch.cat([torch.randn(1, 512, generator=torch.Generator().manual_seed(int(s))) for s in seeds[i:i + 4096]])
        w = work.mean + gf.TRUNCATION * (work.g.mapping(z) - work.mean)
        values.append(predict(w.numpy().astype(np.float64)))
    values = np.concatenate(values)
    dark = [int(s) for s in seeds[np.argsort(values, kind='stable')[:args.dark]]]
    plain = [int(s) for s in seeds[:args.random]]
    report = {'samples': len(y), 'correlation': round(best[0], 3), 'strength': best[1], 'sampleL': [round(float(v), 1) for v in np.percentile(y, [0, 5, 50, 95, 100])],
              'screened': args.count, 'firstSeed': args.first_seed, 'random': len(plain), 'dark': len(dark), 'seeds': sorted(set(plain + dark))}
    Path(args.output).write_text(json.dumps(report) + '\n')
    print('screen:', {k: v for k, v in report.items() if k != 'seeds'}, '->', args.output)


def command_render(args):
    """Frontal, side and down image of each seed, framed as in version 0.1. Only a pose that is not near its target removes a face."""
    gf, work = prepare(args)
    fit = json.loads((work.dir / 'fit.json').read_text())
    fit['candidates'] = json.loads(Path(args.seeds).read_text())['seeds']
    (work.dir / 'fit.json').write_text(json.dumps(fit, indent=1))
    gf.stage_calibrate(work)
    gf.stage_render(work)
    gf.stage_frame(work)
    framed = json.loads((work.dir / 'framed.json').read_text())
    kept = [s for s in fit['candidates'] if f'{s}_front.jpg' in framed]
    faces = [{'id': f's{s}', 'seed': s, 'images': {key: f'{s}_{key}.jpg' for key, _, _ in POSES}} for s in kept]
    Path(args.output).write_text(json.dumps({'synthetic': True, 'root': str(work.dir / 'framed'), 'rendered': len(fit['candidates']), 'faces': faces}, indent=1))
    print(f'render: {len(fit["candidates"])} seeds, {len(faces)} with the three poses within {gf.TOLERANCE} degrees -> {args.output}')


def main():
    parser = argparse.ArgumentParser(description='Prepare the faces of the skin tone research.')
    commands = parser.add_subparsers(dest='command', required=True)
    masks = commands.add_parser('masks', help='find the skin of each image')
    masks.add_argument('--faces', required=True, help='face list: {"root": folder, "faces": [{"id", "images"}]}')
    masks.add_argument('--parser', required=True, help='parsing_bisenet.pth')
    masks.add_argument('--output', default=str(WORK / 'masks'))
    for name in ('screen', 'render'):
        p = commands.add_parser(name)
        p.add_argument('--weights', required=True, help='StyleGAN2 weights, converted with convert-weights.py')
        p.add_argument('--work', default=str(WORK / 'generator'))
        p.add_argument('--samples', type=int, default=800, help='random faces that give the two pose directions')
        p.add_argument('--first-sample', type=int, default=1000)
        p.add_argument('--output', required=True)
        p.add_argument('--tfjs-wasm', help='see FOLDER-DESCRIPTION.md')
        if name == 'screen':
            p.add_argument('--first-seed', type=int, default=100000)
            p.add_argument('--count', type=int, default=100000, help='seeds to predict')
            p.add_argument('--dark', type=int, default=160, help='seeds with the darkest prediction to keep')
            p.add_argument('--random', type=int, default=120, help='first seeds to keep without a look at the prediction')
        else:
            p.add_argument('--seeds', required=True, help='output of screen')
    args = parser.parse_args()
    torch.set_grad_enabled(False)
    {'masks': command_masks, 'screen': command_screen, 'render': command_render}[args.command](args)


if __name__ == '__main__':
    main()
