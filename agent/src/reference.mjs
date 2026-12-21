/**
 * @module agent/reference
 * @description Fixed texts that the server gives to an agent: the meaning of
 * the numbers, the limits of a result, the rules for the video and the names
 * of the tools. The same facts are in the documentation at
 * https://ghostmaxxing.vecna.eu/docs/. Keep the two in agreement.
 */

/** Short instructions that an MCP client can give to the model at the start. */
export const INSTRUCTIONS = [
   'Ghostmaxxing tests makeup patterns against a face-recognition model.',
   'A Ghostyle is a makeup pattern in one JSON file: shapes on the points of the face mesh. The tools draw it on a face in a video.',
   'The fuzzer_* tools use the Ghostyle Fuzzer on the computer of the user. A job takes from minutes to hours: start it, then check it with fuzzer_get_job. Do not wait in a loop without telling the user.',
   'The catalogue_* and research_* tools read public data from the Ghostmaxxing server.',
   'Use a video only if the person in it agreed to the test.',
   'When you report a result, give the numbers and say this: the result is for one model, one face and one video. It is not a guarantee against other face-recognition systems.',
   'Call the reference tool before you explain a number to the user.',
].join('\n');

export const TOPICS = {
   numbers: [
      'THE NUMBERS OF A GHOSTYLE FUZZER RESULT',
      '',
      'Match threshold: 0.60. The model says "same person" when the distance between two faces is at or below it.',
      'Clean pose (imprint): one frame of the video without makeup, with its head angle. The set of clean poses is the atlas.',
      'Escape percent: the part of the clean poses that escaped. Escape = lost + descriptor escape.',
      'Lost percent: the part of the poses where the detector found no face. There is no distance for these poses. This is the strongest result.',
      'Descriptor escape percent: the part of the poses where the detector found a face and its distance from all clean poses was above 0.60.',
      'Worst case distance: the smallest distance of the trial. It is the pose that the model recognises most easily. One recognised frame can be sufficient for a camera, thus a low worst case is a weak point.',
      'Median margin: the median of distance minus threshold. Positive means that most poses are above the threshold.',
      'Coverage percent: the part of the face that has paint on it. Less paint for the same escape is better for real makeup.',
      'Noise floor: the distance between two clean poses of the same face. A change smaller than the noise floor is not a result.',
      'Seed: the number that gives the same Ghostyle again, with the same recipe and the same video.',
      'Recipe: the rules for the random Ghostyles of one cell: shape, number of shapes, size, opacity, colours, face zones.',
      '',
      'How to compare two Ghostyles: a higher escape percent and a higher worst case distance are stronger. If one is higher on the first and lower on the second, neither is better: tell the user the two numbers.',
      'Do not compare escape percents from two videos with a different number of clean poses.',
   ].join('\n'),
   limits: [
      'WHY A RESULT IS NOT A GUARANTEE',
      '',
      'A result is true for one model (face-api), one face and one video. It is not a guarantee against other face-recognition systems. There are three reasons:',
      '1. The technology of a real surveillance system is not known. Each system has its own models and thresholds.',
      '2. Each face is different. A Ghostyle that works on one face can fail on another face.',
      '3. Other signals can identify a person: clothes, the way the person moves, a phone.',
      '',
      'A Ghostyle is a drawing on the video. Real makeup is a material on the skin. A Ghostyle that works in the fuzzer is a candidate: the user must paint it and measure it in the Makeup Lab.',
      '',
      'Do not tell the user that a Ghostyle makes a person invisible, anonymous or safe.',
      'Full text: https://ghostmaxxing.vecna.eu/docs/understand/#limits',
   ].join('\n'),
   video: [
      'THE VIDEO FOR THE GHOSTYLE FUZZER',
      '',
      'Record 15 to 60 seconds of one person who agrees to the test. A phone video in MP4 format is sufficient.',
      'The person has a clean face, without makeup.',
      'The person turns the head slowly to the left and to the right, then a small angle up and down, and goes back to the front.',
      'Keep the face large and sharp. Use stable, even light and a simple background.',
      'Do not change the camera distance, the zoom or the orientation. No fast movement, cuts, filters or other faces.',
      'Do not turn the head too far: the fuzzer cannot use a pose where the detector does not find the clean face.',
      '',
      'If the atlas has few clean poses, or the job fails at the step "Pose atlas", the video is the cause. More trials do not correct it. Ask for a new video.',
      'Guide: https://ghostmaxxing.vecna.eu/docs/guides/localfuzzer.html',
   ].join('\n'),
   names: [
      'THE GHOSTMAXXING TOOLS',
      '',
      'Makeup Lab: save a clean face, then compare real makeup with it on the live camera. https://ghostmaxxing.vecna.eu/lab.html',
      'Makeup Inspector: measure the change after each makeup step. https://ghostmaxxing.vecna.eu/realtime.html',
      'Video Analyser: compare moments of a recorded makeup video. https://ghostmaxxing.vecna.eu/loader.html',
      'Ghostyle Editor: try a Ghostyle on your face with the camera, draw one or edit its JSON. https://ghostmaxxing.vecna.eu/ghostyle-player.html',
      'Ghostyle Transfer: make a Ghostyle from two photos of the same face. https://ghostmaxxing.vecna.eu/ghostyle-transfer.html',
      'Ghostyle Fuzzer: find new Ghostyles for one face, on the computer of the user, with Docker. The fuzzer_* tools use it.',
      '',
      'To see a saved Ghostyle on the live camera: open the Ghostyle Editor on a desktop browser, select "Show JSON", replace the text with the text of the .json file, select "Reload".',
      'What a Ghostyle is: https://ghostmaxxing.vecna.eu/docs/understand/ghostyle.html',
   ].join('\n'),
};

/** The prompt that starts the usual task: find a Ghostyle for one video. */
export function findGhostylePrompt(videoPath) {
   return [
      `Find a Ghostyle for the face in this video: ${videoPath || '<ask the user for the path of the video>'}`,
      '',
      'Do these steps:',
      '1. Ask me to confirm that the person in the video agreed to this test. Stop if I do not confirm.',
      '2. Call fuzzer_status. If the fuzzer does not answer, tell me how to start it and stop.',
      '3. Call fuzzer_start_job with the video and the preset "quick". Tell me the job identifier and the estimated time.',
      '4. Check the job with fuzzer_get_job. Tell me the progress when I ask, or when it changes much. Do not call it more than one time each minute.',
      '5. When the job is done, call reference with the topic "numbers". Then show me the three best Ghostyles with their escape percent, lost percent, worst case distance and coverage percent.',
      '6. Call fuzzer_get_ghostyle for the best one and show me the image.',
      '7. Propose one new job that can give a better result, for example with other face zones or fewer colours, and say why. Start it only if I agree. Use from_job to use the same video again.',
      '8. When I select a Ghostyle, call fuzzer_save_ghostyle and tell me where the file is and how to open it in the Ghostyle Editor.',
      '9. End with the limits of the result. Call reference with the topic "limits" for the text.',
   ].join('\n');
}
