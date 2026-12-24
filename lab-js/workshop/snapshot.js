/** @module workshop/snapshot */
import { deliverMedia, drawCameraPart, partSize } from './media.js';

const CREDIT = 'Ghostmaxxing · https://ghostmaxxing.vecna.eu/';

/**
 * Copies the current camera composite as a PNG with its context both drawn on
 * the image and available to paste as plain text.
 * @param {HTMLVideoElement} video Live camera.
 * @param {HTMLCanvasElement[]} layers Visible layers in compositing order.
 * @param {string} [detail] Available match or Ghostyle information.
 * @param {number[]} [opacities] Optional visible opacity for each layer.
 * @param {module:workshop/media~PicturePart} [part] Part of the picture to copy. The default is the whole picture.
 * @returns {Promise<'copied'|'shared'|'downloaded'|'cancelled'>} Delivery outcome.
 */
export function copySnapshot(video, layers, detail, opacities, part = { x: 0, y: 0, width: video.videoWidth, height: video.videoHeight }) {
   const lines = detail ? [CREDIT, detail] : [CREDIT];
   const { width, height } = partSize(part, video);
   const fontSize = Math.max(12, Math.min(28, Math.round(width / 42)));
   const margin = Math.round(fontSize * 0.8);
   const lineHeight = Math.round(fontSize * 1.45);
   const canvas = document.createElement('canvas');
   canvas.width = width;
   canvas.height = height + margin * 2 + lineHeight * lines.length;
   drawCameraPart(video, canvas, layers, opacities, part, { width, height });

   const context = canvas.getContext('2d');
   context.fillStyle = '#061f1a';
   context.fillRect(0, height, width, canvas.height - height);
   context.font = '550 ' + fontSize + 'px system-ui';
   context.textBaseline = 'middle';
   context.fillStyle = '#fff1cf';
   for (let index = 0; index < lines.length; index++) {
      context.fillText(lines[index], margin, height + margin + lineHeight * (index + 0.5), width - margin * 2);
   }

   const png = new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
         if (blob) resolve(blob);
         else reject(new Error('Could not encode the snapshot as PNG'));
      }, 'image/png');
   });
   return deliverMedia(png, 'ghostmaxxing.png', 'image/png', lines.join('\n'));
}
