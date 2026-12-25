/**
 * @module saved-faces/new-face
 * @description
 * The "+" in the bar of a tool, at the right of the saved faces. It takes a new
 * face in the tool that is open. The other saved faces stay.
 */

/**
 * Connects the button to the tool.
 * @param {function(): void} take Takes a new face.
 * @returns {{setEnabled: function(boolean): void}} The button. It is off until the tool can take a face.
 */
export function createNewFaceButton(take) {
   const button = document.querySelector('.tool-bar__new-face');
   button.addEventListener('click', () => take());
   return {
      /** @param {boolean} enabled Whether the tool can take a new face now. */
      setEnabled(enabled) { button.disabled = !enabled; },
   };
}
