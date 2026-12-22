#!/usr/bin/env python3
"""
Make the synthetic face set of the false-positive analysis, version 0.1.

The set is a placeholder. It lets the analysis run before a set of real faces
with consent is ready. Each identity is one random face of a StyleGAN2
generator. The eight head poses are the same face, moved along two directions
of the generator's latent space that change the yaw and the pitch.

Stages (each one keeps its files in the work folder, so a stage can run again):

  sample     draw random faces and write one image for each
  fit        read the measured pose of the samples, fit the yaw and the pitch
             direction, and select the candidate identities
  calibrate  for each candidate, write images at known steps along the two
             directions, to learn how many degrees one step gives on that face
  render     for each candidate, solve the steps for the nine target poses and
             write the nine images
  frame      put each face that has its nine poses in a larger grey frame, as a
             camera shows a head, and measure the framed images
  export     keep the identities where each pose is near its target and the
             lab's detector finds each face, and write the face set

Between the stages, scripts-dev/false-positives.cjs probe measures the head
pose (MediaPipe), the detector score and the estimated age (face-api) of the
images. `all` runs the stages and the probes in order.

Usage:
  python3 scripts-dev/false-positives/synthetic/generate-faces.py all \
      --weights <stylegan2 .pt> --output ../gstmxx-backend/storage/research/false-positives/v0.1

The weights are not in the repository. See README.md in this folder.
Requires: torch, numpy, pillow. Runs on a CPU.

History:
  0.1.0  2026-12-19  First version.
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

# The idle threads of PyTorch must sleep while the browser measures the images.
os.environ.setdefault('OMP_WAIT_POLICY', 'PASSIVE')

import numpy as np  # noqa: E402
import torch  # noqa: E402
from PIL import Image  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stylegan2_cpu as sg2  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
VERSION = json.loads((ROOT / 'package.json').read_text())['version']
CLI = ROOT / 'scripts-dev' / 'false-positives.cjs'

# Nine poses: the frontal image and eight directions, as if the person looks
# at the four sides and the four corners of the picture. Degrees; yaw > 0 when
# the nose points to the image's right, pitch > 0 when the chin goes up.
POSES = [
    ('front', 0, 0),
    ('left', -20, 0), ('right', 20, 0), ('up', 0, 12), ('down', 0, -12),
    ('up-left', -15, 10), ('up-right', 15, 10), ('down-left', -15, -10), ('down-right', 15, -10),
]
TRUNCATION = 0.7          # how far a random face may be from the average face of the generator
POSE_LAYERS = 6           # the pose directions change the first layers only (4 to 16 px), where the head pose is set
CALIBRATION_STEPS = [-1.0, 1.0]
MIN_AGE = 22              # estimated by the face-api age model; faces of children are not used
MAX_START_ANGLE = 15      # a candidate starts near the front
TOLERANCE = 5.0           # degrees: largest accepted error of a rendered pose
FRAME_SCALE = 0.7         # the generated picture is this share of the width of the final image
FRAME_GREY = 128          # the generator crops the face tightly, and the lab's detector does not find a face that fills the picture
MIN_SCORE = 0.5           # the detector threshold of the lab (lab-js/config.js DETECTOR_OPTIONS)


def log(message):
    print(message, file=sys.stderr, flush=True)


def save_images(batch, paths):
    for array, path in zip(sg2.to_uint8(batch), paths):
        path.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(array).save(path, quality=88)


def probe(folder, output, age=False):
    command = ['node', str(CLI), 'probe', '--dir', str(folder), '--output', str(output)] + (['--age'] if age else [])
    subprocess.run(command, check=True, cwd=ROOT)
    return json.loads(Path(output).read_text())


class Work:
    def __init__(self, args):
        self.dir = Path(args.work)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.args = args
        self._g = None
        self._mean = None

    @property
    def g(self):
        if self._g is None:
            self._g = sg2.load(self.args.weights)
        return self._g

    @property
    def mean(self):
        """Average latent of the generator, from a fixed seed."""
        if self._mean is None:
            file = self.dir / 'w-mean.npy'
            if not file.exists():
                rng = torch.Generator().manual_seed(20261219)
                np.save(file, self.g.mapping(torch.randn(8192, 512, generator=rng)).mean(0).numpy())
            self._mean = torch.from_numpy(np.load(file))
        return self._mean

    def latent(self, seed):
        """The latent of one random face. The seed is the name of the face."""
        z = torch.randn(1, 512, generator=torch.Generator().manual_seed(int(seed)))
        return self.mean + TRUNCATION * (self.g.mapping(z)[0] - self.mean)

    def synth(self, w, steps=None, directions=None):
        """Images for latents w (n, 512). steps (n, 2) moves the first POSE_LAYERS layers along the yaw and pitch directions."""
        wplus = w[:, None, :].repeat(1, self.g.n_latent, 1)
        if steps is not None:
            wplus[:, :POSE_LAYERS] += (steps @ directions)[:, None, :]
        return self.g.synthesis(wplus)


def stage_sample(work):
    folder = work.dir / 'samples'
    seeds = list(range(work.args.first_seed, work.args.first_seed + work.args.samples))
    todo = [s for s in seeds if not (folder / f'{s}.jpg').exists()]
    for i in range(0, len(todo), 4):
        chunk = todo[i:i + 4]
        w = torch.stack([work.latent(s) for s in chunk])
        save_images(work.synth(w), [folder / f'{s}.jpg' for s in chunk])
        if (i // 4) % 25 == 0:
            log(f'sample: {i + len(chunk)} / {len(todo)}')
    probe(folder, work.dir / 'samples.json', age=True)


def stage_fit(work):
    rows = json.loads((work.dir / 'samples.json').read_text())
    seeds, poses = [], []
    for name, row in rows.items():
        if row['pose'] is None:
            continue
        seeds.append(int(Path(name).stem))
        poses.append([row['pose']['yaw'], row['pose']['pitch']])
    w = torch.stack([work.latent(s) for s in seeds]).numpy().astype(np.float64)
    y = np.array(poses)
    wc, yc = w - w.mean(0), y - y.mean(0)
    # Ridge regression from the latent to the two angles. Each direction is the regression weight, scaled to unit length.
    lam = 1.0 * len(seeds)
    beta = np.linalg.solve(wc.T @ wc + lam * np.eye(512), wc.T @ yc)
    predicted = wc @ beta
    r2 = 1 - ((yc - predicted) ** 2).sum(0) / (yc ** 2).sum(0)
    directions = (beta / np.linalg.norm(beta, axis=0)).T
    np.save(work.dir / 'directions.npy', directions.astype(np.float32))
    candidates = []
    for seed in seeds:
        row = rows[f'{seed}.jpg']
        if row['score'] is None or row['score'] < MIN_SCORE or row['age'] is None or row['age'] < MIN_AGE:
            continue
        if abs(row['pose']['yaw']) > MAX_START_ANGLE or abs(row['pose']['pitch']) > MAX_START_ANGLE:
            continue
        candidates.append(seed)
    candidates = sorted(candidates)[:work.args.candidates]
    (work.dir / 'fit.json').write_text(json.dumps({
        'samples': len(rows), 'withPose': len(seeds), 'r2': {'yaw': round(float(r2[0]), 3), 'pitch': round(float(r2[1]), 3)},
        'cosineYawPitch': round(float(directions[0] @ directions[1]), 3), 'candidates': candidates,
    }, indent=1))
    log(f'fit: {len(seeds)} samples with a pose, R2 yaw {r2[0]:.2f} pitch {r2[1]:.2f}, {len(candidates)} candidates')


def stage_calibrate(work):
    fit = json.loads((work.dir / 'fit.json').read_text())
    directions = torch.from_numpy(np.load(work.dir / 'directions.npy'))
    folder = work.dir / 'calibration'
    scale = work.args.step
    plan = [(0.0, 0.0)] + [(s * scale, 0.0) for s in CALIBRATION_STEPS] + [(0.0, s * scale) for s in CALIBRATION_STEPS]
    for n, seed in enumerate(fit['candidates']):
        paths = [folder / f'{seed}_{k}.jpg' for k in range(len(plan))]
        if all(p.exists() for p in paths):
            continue
        w = work.latent(seed)[None].repeat(len(plan), 1)
        save_images(work.synth(w, torch.tensor(plan), directions), paths)
        if n % 20 == 0:
            log(f'calibrate: {n} / {len(fit["candidates"])}')
    (work.dir / 'calibration-plan.json').write_text(json.dumps(plan))
    probe(folder, work.dir / 'calibration.json')


def solve_steps(plan, measured):
    """Least squares: pose = base + J · step. Returns base (2,) and J (2, 2), or None when a pose is missing."""
    if any(m is None for m in measured):
        return None
    a = np.array([[1.0, s[0], s[1]] for s in plan])
    y = np.array([[m['yaw'], m['pitch']] for m in measured])
    coef, *_ = np.linalg.lstsq(a, y, rcond=None)
    return coef[0], coef[1:].T


def stage_render(work):
    fit = json.loads((work.dir / 'fit.json').read_text())
    plan = json.loads((work.dir / 'calibration-plan.json').read_text())
    rows = json.loads((work.dir / 'calibration.json').read_text())
    directions = torch.from_numpy(np.load(work.dir / 'directions.npy'))
    folder = work.dir / 'faces'
    steps_used = {}
    for n, seed in enumerate(fit['candidates']):
        solved = solve_steps(plan, [rows[f'{seed}_{k}.jpg']['pose'] for k in range(len(plan))])
        if solved is None:
            continue
        base, jac = solved
        if abs(np.linalg.det(jac)) < 1e-6:
            continue
        steps = np.array([np.linalg.solve(jac, np.array([yaw, pitch]) - base) for _, yaw, pitch in POSES])
        steps_used[str(seed)] = steps.round(4).tolist()
        paths = [folder / f'{seed}_{key}.jpg' for key, _, _ in POSES]
        if all(p.exists() for p in paths):
            continue
        w = work.latent(seed)[None].repeat(len(POSES), 1)
        for i in range(0, len(POSES), 3):
            save_images(work.synth(w[i:i + 3], torch.tensor(steps[i:i + 3], dtype=torch.float32), directions), paths[i:i + 3])
        if n % 20 == 0:
            log(f'render: {n} / {len(fit["candidates"])}')
    (work.dir / 'steps.json').write_text(json.dumps(steps_used))
    probe(folder, work.dir / 'faces.json', age=True)


def pose_error(rows, seed):
    """Largest difference between a measured angle and its target, in degrees. None when a pose has no measurement."""
    measured = [rows.get(f'{seed}_{key}.jpg') for key, _, _ in POSES]
    if any(m is None or m['pose'] is None for m in measured):
        return None
    return max(max(abs(m['pose']['yaw'] - yaw), abs(m['pose']['pitch'] - pitch)) for m, (_, yaw, pitch) in zip(measured, POSES))


def stage_frame(work):
    rows = json.loads((work.dir / 'faces.json').read_text())
    steps = json.loads((work.dir / 'steps.json').read_text())
    folder = work.dir / 'framed'
    size = int(round(512 * FRAME_SCALE))
    offset = (512 - size) // 2
    count = 0
    for seed in sorted(int(s) for s in steps):
        error = pose_error(rows, seed)
        if error is None or error > TOLERANCE:
            continue
        for key, _, _ in POSES:
            target = folder / f'{seed}_{key}.jpg'
            if target.exists():
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            canvas = Image.new('RGB', (512, 512), (FRAME_GREY,) * 3)
            canvas.paste(Image.open(work.dir / 'faces' / f'{seed}_{key}.jpg').resize((size, size), Image.LANCZOS), (offset, offset))
            canvas.save(target, quality=90)
        count += 1
    log(f'frame: {count} faces')
    probe(folder, work.dir / 'framed.json', age=True)


def stage_export(work):
    rows = json.loads((work.dir / 'framed.json').read_text())
    steps = json.loads((work.dir / 'steps.json').read_text())
    fit = json.loads((work.dir / 'fit.json').read_text())
    output = Path(work.args.output)
    kept, rejected = [], {'pose': 0, 'detector': 0, 'age': 0}
    for seed in sorted(int(s) for s in steps):
        measured = [rows.get(f'{seed}_{key}.jpg') for key, _, _ in POSES]
        error = pose_error(rows, seed)
        if error is None or error > TOLERANCE:
            rejected['pose'] += 1
            continue
        if any(m['score'] is None or m['score'] < MIN_SCORE for m in measured):
            rejected['detector'] += 1
            continue
        if measured[0]['age'] is None or measured[0]['age'] < MIN_AGE:
            rejected['age'] += 1
            continue
        kept.append(seed)
        if len(kept) == work.args.identities:
            break
    identities = []
    for n, seed in enumerate(kept):
        identity = f'{n + 1:03d}'
        images = {}
        for key, _, _ in POSES:
            target = output / 'faces' / identity / f'{key}.jpg'
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes((work.dir / 'framed' / f'{seed}_{key}.jpg').read_bytes())
            images[key] = f'faces/{identity}/{key}.jpg'
        identities.append({'id': identity, 'seed': seed, 'images': images})
    dataset = {
        'version': '0.1',
        'synthetic': True,
        'description': 'Placeholder face set. Each identity is one random face of a StyleGAN2 generator. No image shows a real person.',
        'generator': {
            'script': f'scripts-dev/false-positives/synthetic/generate-faces.py {VERSION}',
            'model': 'StyleGAN2, 512 px, trained on FFHQ',
            'weights': 'StyleGAN2_512_Cmul1_FFHQ_B12G4_scratch_800k.pth (TencentARC/GFPGAN release v0.1.0)',
            'truncation': TRUNCATION, 'poseLayers': POSE_LAYERS, 'frameScale': FRAME_SCALE,
            'fit': {'samples': fit['samples'], 'r2': fit['r2']},
            'selection': {'minAge': MIN_AGE, 'poseToleranceDeg': TOLERANCE, 'minDetectorScore': MIN_SCORE,
                          'candidates': len(steps), 'rejected': rejected, 'kept': len(kept)},
        },
        'poses': [{'key': key, 'yaw': yaw, 'pitch': pitch} for key, yaw, pitch in POSES],
        'identities': identities,
    }
    (output / 'dataset.json').write_text(json.dumps(dataset, indent=1) + '\n')
    log(f'export: {len(kept)} identities -> {output} (rejected: {rejected})')


STAGES = {'sample': stage_sample, 'fit': stage_fit, 'calibrate': stage_calibrate, 'render': stage_render, 'frame': stage_frame, 'export': stage_export}


def main():
    parser = argparse.ArgumentParser(description='Make the synthetic face set of the false-positive analysis.')
    parser.add_argument('stage', choices=list(STAGES) + ['all'])
    parser.add_argument('--weights', required=True, help='StyleGAN2 weights, converted with convert-weights.py')
    parser.add_argument('--work', default=str(ROOT / 'scratch' / 'false-positives' / 'synthetic'), help='folder for the intermediate files')
    parser.add_argument('--output', default=str(ROOT / 'data' / 'false-positives' / 'v0.1'), help='folder of the face set')
    parser.add_argument('--samples', type=int, default=800, help='random faces used to fit the pose directions')
    parser.add_argument('--first-seed', type=int, default=1000)
    parser.add_argument('--candidates', type=int, default=220, help='largest number of faces to calibrate and render')
    parser.add_argument('--identities', type=int, default=100)
    parser.add_argument('--step', type=float, default=3.0, help='size of the calibration step in latent units')
    args = parser.parse_args()
    torch.set_grad_enabled(False)
    work = Work(args)
    for name in (list(STAGES) if args.stage == 'all' else [args.stage]):
        log(f'== {name}')
        STAGES[name](work)


if __name__ == '__main__':
    main()
