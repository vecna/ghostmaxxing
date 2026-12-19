# Synthetic face set, version 0.1

This folder makes the placeholder face set of the false-positive analysis. The set has no real person. Use it to run the method. Do not use it to make a claim about real faces: replace it with a set of real faces with consent. `tutorials/face-sets.md` in the backend repository (`gstmxx-backend`) gives the format of a face set.

## Files

- `generate-faces.py`: makes the face set in six stages: `sample`, `fit`, `calibrate`, `render`, `frame`, `export`. `all` runs them in order.
- `stylegan2_cpu.py`: a StyleGAN2 generator in plain PyTorch. It runs on a CPU and needs no compiled operation.
- `convert-weights.py`: checks the released weights file and converts it.

## Weights

The weights are not in the repository. The file is 195 MB.

1. Download `StyleGAN2_512_Cmul1_FFHQ_B12G4_scratch_800k.pth` from the release `v0.1.0` of `https://github.com/TencentARC/GFPGAN`.
2. Convert it: `python3 scripts-dev/false-positives/synthetic/convert-weights.py <downloaded file> scratch/false-positives/stylegan2-512.pt`

The generator was trained on FFHQ, which is a set of photos of real persons from Flickr. A generated face is not one of those persons, but the generator learned from them. This is one reason to replace the set.

## Run

```bash
pip install torch numpy pillow
python3 scripts-dev/false-positives/synthetic/generate-faces.py all \
    --weights scratch/false-positives/stylegan2-512.pt \
    --output ../gstmxx-backend/storage/research/false-positives/v0.1
```

The intermediate files go to `scratch/false-positives/synthetic/`, which Git ignores. On two CPU cores the full run takes about two hours.

## How a face gets its poses

1. `sample` draws 800 random faces. The browser harness measures the head pose of each face with MediaPipe.
2. `fit` finds two directions in the latent space of the generator, with a ridge regression from the latent to the measured yaw and pitch.
3. `calibrate` moves each candidate face one step along each direction, and measures the pose again. This gives the number of degrees for one step on that face.
4. `render` solves the steps for the nine target poses and writes the nine images.
5. `frame` puts each face that has its nine poses within 5 degrees of the targets in a larger grey frame. The generated picture is 70 % of the width of the final image. The generator crops the face tightly, and the detector of the lab does not find a face that fills the picture.
6. `export` keeps an identity when each measured pose of the framed images is within 5 degrees of its target, the lab's detector finds each face, and the estimated age is 22 or more.

The directions change the first six layers of the generator only. These layers set the head pose. They also change some other properties of the face, for example glasses or the mouth. Thus the nine images of one identity are not exactly one face in nine poses. The analysis measures this: see the own distance of the clean faces on the method page.
