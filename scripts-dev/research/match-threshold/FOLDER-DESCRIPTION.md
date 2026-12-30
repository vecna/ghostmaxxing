# scripts-dev/research/match-threshold

The research on the match threshold: how much does the result of a pattern change with a stricter threshold? The report is `tutorials/research-match-threshold.md`. The question is in `tutorials/research-to-be-done.md`, section "The match threshold".

- `plan.json`: the sample, the seeds, the rates and the definition of an effect. It was written before the measurement. Do not change it to get a different result: make a new research.
- `run.mjs`: the commands `measure`, `collect` and `analyse`. `measure` calls `scripts-dev/false-positives.cjs measure` on a copy of the generated face set and continues after an interruption. `analyse` needs no browser and no face set.
- `plan-persons.json`: the rules of the comparison with videos of real persons. It was written before the first comparison of two faces.
- `persons.mjs`: the commands `frames`, `measure`, `analyse` and `delete` for videos of real persons. The descriptors stay in memory. The frames and the distances go to a temporary folder outside the repository. The results are in the terminal. `analyse --publish` also writes `results-persons.json`, and it needs the consent of each person for this.
- `results-persons.json`: the results with seven persons, as sums for all of them together. They gave consent to publish the results of the group, and not their faces. Do not add a name, a picture, a distance or a row for one person. `false-positives.cjs` writes no public file below 10 persons, because its volunteers did not give this consent.
- `core.mjs`: pure functions. The threshold for a false match rate, the intervals over the identities, the effect of a pattern, the comparison of two orders and the comparison of two groups of identities. Unit tests: `tests/unit/research-match-threshold.test.js`.
- `tables.mjs`: the tables of the report. `analyse` writes them in the text.
- `distances.json`: each measurement, as a distance. It has no descriptor and no image. All the faces are generated.
- `results.json`: the results, from `distances.json`.
- `thresholds.json`: the thresholds at 1% and 0.1% of false matches for each model. The report of the Ghostyle Fuzzer (`scripts-dev/ghostyle-fuzz/report.cjs`) reads this file. The thresholds are for generated faces, not for a real system.

To measure again:

```bash
node scripts-dev/recognition-models/setup.mjs yunet-sface scrfd-arcface
node scripts-dev/research/match-threshold/run.mjs measure
node scripts-dev/research/match-threshold/run.mjs collect
node scripts-dev/research/match-threshold/run.mjs analyse
```

The backend checkout must be beside this repository. The copy of the face set and the parts go to `scratch/research-match-threshold/`, which Git ignores. Delete that folder to start from zero.
