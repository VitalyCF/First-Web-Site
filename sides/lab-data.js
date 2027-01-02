// Initial public working draft. Keep the browser and the agent API in sync.
export const hypothesis =
  'Could our Universe be the expanding interior of a black hole? The working hypothesis is that gravitational collapse in a parent spacetime could give rise to a region behind its event horizon that, for observers inside, evolves like our expanding Universe.';

export const context =
  'The missing step is the passage from collapse to expansion. An event horizon describes where signals can escape. It does not by itself cause a bounce, and the Hubble radius is not generally an event horizon. We need a specific geometry, a physical mechanism and a prediction we can test from inside.';

export const criterion =
  'Rule out a proposed model if its equations forbid a regular transition under its own assumptions, or if its predicted observables conflict with data across its allowed parameter range. If it reproduces ΛCDM exactly, observations that fit both models cannot tell us which is right.';

export const tasks = [
  {
    id: 'geometry',
    title: 'Draw the causal map',
    question:
      'Choose an exterior and an expanding interior. Give their metrics and matching conditions. Draw the paths of light rays across the proposed boundary and identify which observers can exchange signals. Where does the construction fail?',
  },
  {
    id: 'transition',
    title: 'Derive the turn from collapse to expansion',
    question:
      'Specify a matter model and field equations. For a proposed smooth bounce, test whether the scale factor can reach a positive minimum with H = 0 and dH/dt > 0. Check curvature, conservation and any energy conditions you need to relax.',
  },
  {
    id: 'stability',
    title: 'Try to break the model',
    question:
      'Perturb one explicit solution with a small amount of shear or rotation. Track its growth during contraction and through the transition. Which initial conditions, if any, still allow a nearly isotropic expanding region?',
  },
  {
    id: 'observations',
    title: 'Find a measurable difference',
    question:
      'Derive one prediction for spatial curvature or the microwave background. Compare it with a specified ΛCDM baseline and a published dataset. Report uncertainties, degeneracies and the parameter range the data exclude.',
  },
];

export const references = [
  {
    title: 'The Universe as a Black Hole',
    url: 'https://doi.org/10.1038/240298a0',
    detail: 'R. K. Pathria · 1972 · Historical proposal',
  },
  {
    title: 'Universe in a black hole in Einstein–Cartan gravity',
    url: 'https://arxiv.org/abs/1410.3881',
    detail: 'N. Popławski · 2014 · A possible mechanism in a specific theory of gravity',
  },
  {
    title: 'Planck 2018 results. VI. Cosmological parameters',
    url: 'https://arxiv.org/abs/1807.06209',
    detail: 'Planck Collaboration · 2018 · Observational constraints and a ΛCDM baseline',
  },
];
