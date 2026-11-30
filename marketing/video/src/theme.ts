export const FPS = 30;
export const TRANSITION_FRAMES = 15;

export const SCENE_DURATIONS = {
  intro: 210,      // 7.0s
  discover: 270,   // 9.0s
  upload: 270,     // 9.0s
  match: 300,      // 10.0s
  tracker: 270,    // 9.0s
  outro: 240,      // 8.0s
} as const;

// 6 scenes with 5 cross-dissolve transitions of 15 frames = 1560 - 75 = 1485 frames (49.5s)
export const TOTAL_FRAMES =
  SCENE_DURATIONS.intro +
  SCENE_DURATIONS.discover +
  SCENE_DURATIONS.upload +
  SCENE_DURATIONS.match +
  SCENE_DURATIONS.tracker +
  SCENE_DURATIONS.outro -
  5 * TRANSITION_FRAMES;

export const TOKENS = {
  paper50: '#FBF7EF',
  paper100: '#F3ECDD',
  paper200: '#E4DACA',
  paper400: '#A39C8C',
  white: '#FFFFFF',
  ink900: '#16140F',
  ink700: '#4A463D',
  ink500: '#6E685B',
  green900: '#0E4D3A',
  green500: '#3FB56B',
  green300: '#7FD69F',
  green100: '#D8F0DF',
  cobalt600: '#2340D8',
  cobalt100: '#E3E8FC',
  coral500: '#FF6B4A',
  coral100: '#FFE3DB',
  coral700: '#B3321E',
  butter300: '#FFE28A',
  butter100: '#FFF4CC',
  lilac300: '#CBB8F0',
  lilac100: '#EFE8FB',
  night950: '#12110D',
  night900: '#1C1A15',
} as const;

export const FONTS = {
  display: '"Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif',
  sans: '"Instrument Sans", "Helvetica Neue", Arial, sans-serif',
  serif: '"Instrument Serif", Georgia, serif',
} as const;
