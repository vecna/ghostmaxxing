#!/usr/bin/env python3
"""
Convert the StyleGAN2 weights of the GFPGAN release to a file that
generate-faces.py can load with `weights_only=True`.

The released file is a pickle in the old PyTorch format. A pickle can run
code when it is loaded. This script first lists each name that the pickle
imports and stops if a name is not in the short list below. Then it loads the
file and writes only the `params_ema` tensors.

Usage:
  python3 scripts-dev/false-positives/synthetic/convert-weights.py <input.pth> <output.pt>

History:
  0.1.0  2026-12-19  First version.
"""
import pickletools
import sys

import torch

ALLOWED = {'collections OrderedDict', 'torch FloatStorage', 'torch._utils _rebuild_tensor_v2'}


def imported_names(path):
    names = set()
    with open(path, 'rb') as handle:
        for _ in range(8):
            try:
                for op, arg, _pos in pickletools.genops(handle):
                    if op.name in ('GLOBAL', 'INST') and arg:
                        names.add(str(arg))
                    if op.name == 'STACK_GLOBAL':
                        names.add('STACK_GLOBAL (name not listed)')
            except Exception:
                break
    return names


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    source, target = sys.argv[1], sys.argv[2]
    unknown = imported_names(source) - ALLOWED
    if unknown:
        sys.exit(f'convert-weights: the file imports names that are not expected: {sorted(unknown)}. It is not loaded.')
    state = torch.load(source, map_location='cpu', weights_only=False)
    torch.save(dict(state['params_ema']), target)
    print(f'convert-weights: {len(state["params_ema"])} tensors -> {target}')


if __name__ == '__main__':
    main()
