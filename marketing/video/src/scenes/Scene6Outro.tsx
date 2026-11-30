import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FONTS, TOKENS } from '../theme';

const BLOCKS = [
  { label: 'Open without Finnish', value: '24', bg: TOKENS.coral500, fg: TOKENS.ink900 },
  { label: 'CVs ready', value: '3', bg: TOKENS.butter300, fg: TOKENS.ink900 },
  { label: 'Active applications', value: '7', bg: TOKENS.lilac300, fg: TOKENS.ink900 },
  { label: 'Interviews booked', value: '2', bg: TOKENS.green900, fg: TOKENS.paper50 },
];

export const Scene6Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const isVertical = height > width;

  // Beat 1 (0-88): Colour-block summary tiles pop in, then dissolve into brand lockup
  const tilesOut = interpolate(frame, [72, 96], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Beat 2 (88-240): Clean Jobpult brand finale
  const finale = spring({ frame: frame - 88, fps, config: { damping: 18, stiffness: 90 } });
  const finaleOpacity = interpolate(frame, [88, 108], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const finaleScale = interpolate(finale, [0, 1], [0.92, 1]);

  return (
    <AbsoluteFill
      style={{
        background: TOKENS.paper50,
        fontFamily: FONTS.sans,
        color: TOKENS.ink900,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {/* Beat 1: Tori x Muistikirja colour-block summary */}
      <div
        style={{
          position: 'absolute',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: isVertical ? 22 : 28,
          width: isVertical ? 880 : 1040,
          opacity: tilesOut,
          transform: `scale(${interpolate(tilesOut, [0, 1], [0.94, 1])})`,
        }}
      >
        {BLOCKS.map((b, i) => {
          const s = spring({ frame: frame - i * 6, fps, config: { damping: 16, stiffness: 120 } });
          return (
            <div
              key={b.label}
              style={{
                background: b.bg,
                color: b.fg,
                borderRadius: 28,
                padding: isVertical ? '38px 32px' : '40px 44px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: isVertical ? 260 : 230,
                transform: `translateY(${interpolate(s, [0, 1], [32, 0])}px)`,
                opacity: s,
              }}
            >
              <div style={{ fontSize: isVertical ? 26 : 24, fontWeight: 700 }}>{b.label}</div>
              <div
                style={{
                  fontFamily: FONTS.display,
                  fontSize: isVertical ? 96 : 108,
                  fontWeight: 800,
                  lineHeight: 0.92,
                  letterSpacing: '-0.04em',
                }}
              >
                {b.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Beat 2: Brand Lockup & CTA */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          padding: '0 72px',
          maxWidth: isVertical ? 920 : 1240,
          opacity: finaleOpacity,
          transform: `scale(${finaleScale})`,
        }}
      >
        <Img
          src={staticFile('brand/pult-yay.svg')}
          style={{ width: isVertical ? 190 : 164, height: isVertical ? 190 : 164, marginBottom: 18 }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 22 }}>
          <Img src={staticFile('brand/jobpult-mark.svg')} style={{ width: 72, height: 72 }} />
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 76,
              fontWeight: 800,
              letterSpacing: '-0.03em',
            }}
          >
            jobpult
          </span>
        </div>

        <div
          style={{
            fontFamily: FONTS.display,
            fontSize: isVertical ? 76 : 86,
            fontWeight: 800,
            lineHeight: 1.04,
            letterSpacing: '-0.035em',
            marginBottom: 26,
          }}
        >
          Your future,{' '}
          <span style={{ fontFamily: FONTS.serif, fontStyle: 'italic', fontWeight: 400 }}>
            one desk
          </span>{' '}
          at a time.
        </div>

        <div
          style={{
            padding: '18px 40px',
            borderRadius: 999,
            background: TOKENS.green900,
            color: TOKENS.paper50,
            fontSize: isVertical ? 34 : 30,
            fontWeight: 700,
            letterSpacing: '-0.01em',
            boxShadow: '0 16px 36px rgba(14, 77, 58, 0.25)',
          }}
        >
          jobpult.com
        </div>
      </div>
    </AbsoluteFill>
  );
};
