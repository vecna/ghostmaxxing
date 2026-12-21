/**
 * @module ghostmaxxing/pose
 * @description
 * The direction of the head, from the MediaPipe face mesh, so that the
 * Showroom can tell which directions a Ghostyle was seen from.
 *
 * The position of the nose tip between the two sides of the face gives the
 * turn to the left or to the right; its position between the forehead and the
 * chin gives the turn up or down. Both are compared with the pose of the start
 * images, so a face that is a little turned at the start still counts as
 * centre. Left and right are the sides of the screen: the camera picture is a
 * mirror image, and the head turns towards the side where the face on the
 * screen turns.
 *
 * Limits: the thresholds were chosen by reasoning, not tuned on recordings;
 * they correspond to a turn of roughly 10 to 15 degrees. The estimate is
 * approximate when the face is close to the edge of the picture.
 */

/** Directions, in the order of the indicator: centre, then the four sides. */
export const DIRECTIONS = Object.freeze(['centre', 'left', 'right', 'up', 'down']);
/** Turn to the left or right, as a share of the width of the face. */
export const YAW_THRESHOLD = 0.07;
/** Turn up or down, as a share of the height of the face. */
export const PITCH_THRESHOLD = 0.05;

const NOSE_TIP = 1;
const RIGHT_SIDE = 234;
const LEFT_SIDE = 454;
const FOREHEAD = 10;
const CHIN = 152;

/**
 * Position of the nose tip in the face, from the mesh.
 * @param {?Array<{x: number, y: number}>} mesh Normalised landmarks.
 * @returns {?{yaw: number, pitch: number}} 0 is the middle of the face; null without a usable mesh.
 */
export function headPose(mesh) {
   const nose = mesh?.[NOSE_TIP];
   const right = mesh?.[RIGHT_SIDE];
   const left = mesh?.[LEFT_SIDE];
   const top = mesh?.[FOREHEAD];
   const chin = mesh?.[CHIN];
   if (![nose, right, left, top, chin].every(point => Number.isFinite(point?.x) && Number.isFinite(point?.y))) return null;
   const width = left.x - right.x;
   const height = chin.y - top.y;
   if (Math.abs(width) < 1e-6 || Math.abs(height) < 1e-6) return null;
   return {
      yaw: (nose.x - (left.x + right.x) / 2) / width,
      pitch: (nose.y - (top.y + chin.y) / 2) / height,
   };
}

/**
 * Mean pose of several meshes, for the reference.
 * @param {Array<?Array<{x: number, y: number}>>} meshes Meshes of the start images.
 * @returns {{yaw: number, pitch: number}} Mean pose; 0 and 0 without a usable mesh.
 */
export function meanPose(meshes) {
   const poses = meshes.map(headPose).filter(Boolean);
   if (!poses.length) return { yaw: 0, pitch: 0 };
   return {
      yaw: poses.reduce((sum, pose) => sum + pose.yaw, 0) / poses.length,
      pitch: poses.reduce((sum, pose) => sum + pose.pitch, 0) / poses.length,
   };
}

/**
 * The direction of a pose, compared with the reference.
 * @param {?{yaw: number, pitch: number}} pose Current pose.
 * @param {{yaw: number, pitch: number}} [reference] Pose of the start images.
 * @returns {?string} One of DIRECTIONS, or null without a pose.
 */
export function directionOf(pose, reference = { yaw: 0, pitch: 0 }) {
   if (!pose) return null;
   const yaw = (pose.yaw - reference.yaw) / YAW_THRESHOLD;
   const pitch = (pose.pitch - reference.pitch) / PITCH_THRESHOLD;
   if (Math.max(Math.abs(yaw), Math.abs(pitch)) < 1) return 'centre';
   // In the camera picture the nose moves right when the head turns to the
   // left of the person, which is the left of the mirrored screen.
   if (Math.abs(yaw) >= Math.abs(pitch)) return yaw > 0 ? 'left' : 'right';
   return pitch < 0 ? 'up' : 'down';
}
