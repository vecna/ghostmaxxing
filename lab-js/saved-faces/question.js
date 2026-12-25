/**
 * @module saved-faces/question
 * @description
 * A question over the camera about the face in use, with its picture and two
 * answers. The style is in styles/face-question.css. The question does not
 * stop the camera and does not take the focus.
 */
import { t } from '../i18n.js';

/**
 * One answer of the question.
 * @typedef {object} FaceAnswer
 * @property {string} label Key in lab-js/i18n.js.
 * @property {object} [params] Values of the label.
 * @property {function(): void} run Called after the question is closed.
 */

/**
 * Creates the question. It is hidden until `ask`.
 * @param {HTMLElement} host Element that contains the camera. It must have a position.
 * @returns {{ask: function(object): void, close: function(): void, open: boolean}} The question.
 */
export function createFaceQuestion(host) {
   const box = document.createElement('section');
   box.className = 'face-question';
   box.setAttribute('role', 'group');
   box.hidden = true;
   const picture = document.createElement('img');
   picture.alt = '';
   const text = document.createElement('p');
   text.setAttribute('role', 'status');
   const actions = document.createElement('div');
   actions.className = 'face-question__answers';
   box.append(picture, text, actions);
   host.append(box);
   let shown = null;

   /** Writes the words again, also after a change of the language. */
   function write() {
      if (!shown) return;
      text.textContent = t(shown.message, shown.params);
      box.setAttribute('aria-label', text.textContent);
      [...actions.children].forEach((button, index) => {
         button.textContent = t(shown.answers[index].label, shown.answers[index].params);
      });
   }

   const question = {
      get open() { return shown !== null; },
      /**
       * Shows the question.
       * @param {object} content What to ask.
       * @param {?object} content.face Saved face, for the picture.
       * @param {string} content.message Key in lab-js/i18n.js.
       * @param {object} [content.params] Values of the message.
       * @param {FaceAnswer[]} content.answers The first one is the usual answer.
       */
      ask(content) {
         shown = content;
         picture.hidden = !content.face?.thumbnail;
         if (content.face?.thumbnail) picture.src = content.face.thumbnail;
         actions.replaceChildren(...content.answers.map(answer => {
            const button = document.createElement('button');
            button.type = 'button';
            button.addEventListener('click', () => {
               question.close();
               answer.run();
            });
            return button;
         }));
         write();
         box.hidden = false;
      },
      /** Closes the question without an answer. */
      close() {
         shown = null;
         box.hidden = true;
      },
   };
   window.addEventListener('i18n:localeChanged', write);
   return question;
}
