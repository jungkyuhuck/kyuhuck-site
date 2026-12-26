/* Per-slide choreography for the KYU HYUK portfolio deck.
 *
 * deck.js animates every .clip generically from its data-* attributes, so slides
 * work without any hook here. These hooks only add ambient (looping) life that
 * runs while a slide is on screen during a live presentation; deck.js kills them
 * on slide change. Each hook is keyed by data-composition-id. All are guarded so
 * a missing element never throws.
 */
window.HF_SLIDES = {

  /* cover — dashed/solid rings drift slowly, like the symbol on kyuhuck.com */
  cover: {
    ambient(s, gsap) {
      const rings = s.querySelectorAll('.cring');
      if (!rings.length) return [];
      return Array.from(rings).map((r, i) =>
        gsap.to(r, {
          rotation: i % 2 ? -360 : 360,
          duration: 80 + i * 18,
          ease: 'none',
          repeat: -1,
          transformOrigin: '50% 50%',
        }));
    },
  },

  /* career — the current role node keeps a soft mint pulse */
  career: {
    ambient(s, gsap) {
      const now = s.querySelector('.era-node.now');
      if (!now) return [];
      return gsap.to(now, {
        boxShadow: '0 0 0 11px rgba(39,226,179,.28), 0 0 38px #27e2b3',
        duration: 1.2,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
      });
    },
  },

  /* closing — the flow sweep keeps moving under the thank-you line */
  closing: {
    ambient(s, gsap) {
      const blobs = s.querySelectorAll('.blob');
      if (!blobs.length) return [];
      return gsap.to(blobs, {
        scale: 1.12,
        duration: 4,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
        stagger: 0.6,
        transformOrigin: '50% 50%',
      });
    },
  },
};
