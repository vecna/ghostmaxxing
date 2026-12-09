# Research to do

The homepage makes two statements that have no published measurement. When an experiment is done, publish the result as a blog post and change the link on the homepage to that post.

## Head turn

**Statement on the homepage (card 8):** "a head turn alone moves the reading by about 0.15".

**Status:** not measured. The value is an estimate from use of the tools.

**Experiment:**

1. Use the Makeup Inspector with a clean face. Set the baseline with the face to the front.
2. Turn the head to the left and to the right in steps of about 10 degrees, to 40 degrees. Do the same up and down.
3. For each step, record the distance from the baseline. The inspector does not use frames that are far from the baseline pose, thus use the Ghostyle Fuzzer atlas for the same video and read the distance between the clean imprints.
4. Repeat with five persons or more, with different skin tones, and with two cameras.

**Report:** the distance for each angle, with the median and the range. Give the camera, the light and the model version.

**Question to answer:** how much of a change after makeup can come from pose alone?

## Skin tone

**Statement on the homepage (card 5):** skin tone is one possible cause when a Ghostyle that works on one face fails on another.

**Status:** not measured. The homepage shows one reading on one synthetic face.

**Experiment:**

1. Select faces with different skin tones. Use synthetic faces with the "AI Gen" badge, or persons who give consent.
2. Use the same Ghostyles on all faces, with the same pose, light and camera. `scripts-dev/lab-capture.cjs render` and `measure` give the same frame for each face.
3. For each face and Ghostyle, record: face found or not, and the distance.
4. Change only the colours of the Ghostyle and measure again. This separates the effect of the colours from the effect of the shapes.

**Report:** one table with a row for each face and a column for each Ghostyle. Give the contrast between the skin and the colours of the Ghostyle.

**Question to answer:** does the contrast between the skin and the paint change the result, when the shapes are the same?

**Known research:** the detector and the descriptor of face recognition models do not work the same for all skin tones. See [How the Makeup Inspector measures](/docs/develop/makeup-inspector.html#demographic-differentials).
