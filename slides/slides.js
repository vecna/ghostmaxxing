/**
 * @module slides
 * @description
 * Starts reveal.js for a slide deck of Ghostmaxxing, and shows where the
 * speaker is: the number of the slide, the number of slides and the part of
 * the talk.
 *
 * The keys of the speaker:
 *   Right arrow, Space, Page Down, N   the next main slide
 *   Left arrow, Page Up, P             the main slide before
 *   Down arrow, Up arrow               the deep-dive slides below a main slide
 *   S                                  the notes of the speaker, in a new window
 *   Esc or O                           all the slides
 *   F                                  full screen
 *
 * A remote control for presentations sends Page Down and Page Up: it moves on
 * the main slides only. A deep-dive slide needs the down arrow.
 */
(function () {
   'use strict';

   var Reveal = window.Reveal;
   var number = document.getElementById('gmPagerNumber');
   var total = document.getElementById('gmPagerTotal');
   var section = document.getElementById('gmPagerSection');
   var more = document.getElementById('gmPagerMore');

   /** The slides of a main slide: one slide, or a main slide and its deep-dive slides. */
   function slidesOf(horizontal) {
      if (!horizontal.classList.contains('stack')) return [horizontal];
      return Array.prototype.slice.call(horizontal.querySelectorAll(':scope > section'));
   }

   /** Goes to a main slide. It always shows the main slide, not a deep-dive slide seen before. */
   function goMain(step) {
      var count = Reveal.getHorizontalSlides().length;
      var target = Math.min(Math.max(Reveal.getIndices().h + step, 0), count - 1);
      Reveal.slide(target, 0);
   }

   function next() { goMain(1); }
   function previous() { goMain(-1); }
   function space(event) { goMain(event && event.shiftKey ? -1 : 1); }

   /** Writes the number of the slide and the part of the talk. */
   function updatePager() {
      var indices = Reveal.getIndices();
      var horizontals = Reveal.getHorizontalSlides();
      var here = slidesOf(horizontals[indices.h]);
      var deepDives = here.length - 1;
      var v = indices.v || 0;

      number.textContent = v > 0 ? (indices.h + 1) + '.' + v : String(indices.h + 1);
      total.textContent = '/ ' + horizontals.length;

      // The part of the talk is on the first slide of the part: look back.
      var label = '';
      for (var h = indices.h; h >= 0 && !label; h -= 1) {
         label = slidesOf(horizontals[h])[0].getAttribute('data-section') || '';
      }
      section.textContent = label;

      if (deepDives > 0) {
         more.hidden = false;
         more.textContent = v === 0
            ? '\u2193 ' + deepDives + (deepDives === 1 ? ' deep dive' : ' deep dives')
            : 'deep dive ' + v + ' of ' + deepDives + (v < deepDives ? ' \u2193' : ' \u2191');
      } else {
         more.hidden = true;
         more.textContent = '';
      }

      var slide = Reveal.getCurrentSlide();
      var root = document.documentElement;
      root.classList.toggle('gm-on-dark', !!slide && /\b(dark|night|ink)\b/.test(slide.className));
      root.classList.toggle('gm-on-cream', !!slide && /\bcream\b/.test(slide.className));
      root.classList.toggle('gm-on-title', !!slide && /\btitle\b/.test(slide.className));
   }

   Reveal.initialize({
      width: 1920,
      height: 1080,
      margin: 0,
      minScale: 0.1,
      maxScale: 4,
      center: false,
      display: 'flex',
      hash: true,
      hashOneBasedIndex: true,
      controls: true,
      controlsTutorial: false,
      controlsLayout: 'bottom-right',
      controlsBackArrows: 'visible',
      progress: true,
      slideNumber: false,
      fragments: false,
      navigationMode: 'default',
      transition: 'slide',
      transitionSpeed: 'fast',
      backgroundTransition: 'none',
      pdfSeparateFragments: false,
      keyboard: {
         39: next,      // right arrow
         37: previous,  // left arrow
         34: next,      // Page Down, the key of a remote control
         33: previous,  // Page Up
         78: next,      // N
         80: previous,  // P
         32: space,     // Space, and Shift+Space to go back
      },
      markdown: { smartypants: false },
      plugins: [window.RevealMarkdown, window.RevealNotes],
   }).then(function () {
      updatePager();
      Reveal.on('slidechanged', updatePager);
      document.documentElement.classList.add('gm-ready');
   });
})();
