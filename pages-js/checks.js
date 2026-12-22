/* Homepage face check.
 *
 * Two groups of radio buttons set the mark of styles/face-check.css: the
 * detection (the two squares) and the matching (the circle). Without a face
 * there is no distance, thus the matching group is off when the two
 * detections find no face. The section explains the steps: it has no number
 * and no measurement.
 */
(function () {
    'use strict';

    var mark = document.getElementById('checksMark');
    var say = document.getElementById('checksSay');
    var detectionGroup = document.getElementById('checksDetection');
    var resultGroup = document.getElementById('checksResult');
    if (!mark || !say || !detectionGroup || !resultGroup) return;

    // The same sentences as face_check_* in lab-js/i18n.js.
    var DETECTION_WORDS = {
        standard: 'Standard detection: face found. Approximate detection: not necessary.',
        approximate: 'Standard detection: no face found. Approximate detection: face found.',
        none: 'Standard detection: no face found. Approximate detection: no face found. There is no distance.'
    };
    var RESULT_WORDS = { matched: 'Match.', near: 'Near the threshold.', far: 'No match.' };

    function chosen(group) {
        var input = group.querySelector('input:checked');
        return input ? input.value : null;
    }

    /* The heading and the sentence below the mark. */
    function words(detection, status) {
        if (detection === 'none') {
            return ['Weak point 1: detection',
                'The system finds no face. Without a face there is no distance, thus there is nothing to compare.'];
        }
        var found = detection === 'standard'
            ? 'The system finds the face'
            : 'The system finds the face only at the second try';
        if (status === 'far') {
            return ['Weak point 2: matching', found + ', but it does not match it with the reference image.'];
        }
        if (status === 'near') {
            return ['Near the threshold', found + '. The distance is above the threshold by 0.05 or less.'];
        }
        return [detection === 'standard' ? 'Face recognition works' : 'A weaker detection, the same result',
            found + ' and matches it with the reference image.'];
    }

    function render() {
        var detection = chosen(detectionGroup) || 'standard';
        var status = chosen(resultGroup) || 'matched';
        var none = detection === 'none';
        mark.setAttribute('data-detection', detection);
        if (none) mark.removeAttribute('data-status');
        else mark.setAttribute('data-status', status);
        mark.setAttribute('aria-label', DETECTION_WORDS[detection] + (none ? '' : ' ' + RESULT_WORDS[status]));
        resultGroup.disabled = none;

        var text = words(detection, status);
        var heading = document.createElement('b');
        heading.textContent = text[0];
        say.textContent = '';
        say.appendChild(heading);
        say.appendChild(document.createTextNode(text[1]));
    }

    detectionGroup.addEventListener('change', render);
    resultGroup.addEventListener('change', render);
    render();
})();
