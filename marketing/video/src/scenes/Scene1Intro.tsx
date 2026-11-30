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

const CLUTTER_CARDS = [
  {
    title: '14 open job tabs',
    meta: 'Finnish required? Unclear…',
    accent: TOKENS.coral500,
    x: -360,
    y: -155,
    rot: -7,
  },
  {
    title: 'CV_final_v3_edit2.pdf',
    meta: 'Which version did I send?',
    accent: TOKENS.cobalt600,
    x: 340,
    y: -120,
    rot: 6,
  },
  {
    title: 'applications_2026.xlsx',
    meta: 'Deadline missed · 3 days ago',
    accent: TOKENS.ink700,
    x: 40,
    y: 195,
    rot: -3,
  },
];

export const Scene1Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const isVertical = height > width;

  // Beat 1 (0–90): Fragmented job search problem
  // Beat 2 (90–210): Clutter clears -> Jobpult calm desk reveal
  const reveal = spring({ frame: frame - 88, fps, config: { damping: 18, stiffness: 95 } });
  const problemOpacity = interpolate(frame, [0, 14, 76, 98], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const problemY = interpolate(frame, [0, 20], [24, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const brandScale = interpolate(reveal, [0, 1], [0.92, 1]);
  const brandOpacity = interpolate(frame, [88, 108], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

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
      {/* Subtle paper radial warmth */}
      <div
        style={{
          position: 'absolute',
          width: 1100,
          height: 1100,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${TOKENS.green100}88 0%, ${TOKENS.paper50}00 68%)`,
          opacity: brandOpacity,
        }}
      />

      {/* Beat 1: Scattered clutter cards that drift away on reveal */}
      {CLUTTER_CARDS.map((card, i) => {
        const enter = spring({ frame: frame - i * 8, fps, config: { damping: 16, stiffness: 120 } });
        const exit = interpolate(frame, [74, 106], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });
        const scaleX = isVertical ? 0.52 : 1;
        const scaleY = isVertical ? 1.45 : 1;
        const tx = card.x * scaleX * (1 + exit * 0.9);
        const ty = card.y * scaleY * (1 + exit * 0.6) + (1 - enter) * 40;
        const op = enter * (1 - exit);

        return (
          <div
            key={card.title}
            style={{
              position: 'absolute',
              transform: `translate(${tx}px, ${ty}px) rotate(${card.rot + exit * card.rot}deg)`,
              opacity: op,
              background: TOKENS.white,
              border: `1.5px solid ${TOKENS.paper200}`,
              borderRadius: 20,
              padding: '22px 28px',
              minWidth: 340,
              boxShadow: '0 16px 36px rgba(22, 20, 15, 0.08)',
              display: 'flex',
              alignItems: 'center',
              gap: 16,
            }}
          >
            <div
              style={{
                width: 12,
                height: 44,
                borderRadius: 6,
                background: card.accent,
                flexShrink: 0,
              }}
            />
            <div>
              <div style={{ fontSize: 24, fontWeight: 700, color: TOKENS.ink900 }}>{card.title}</div>
              <div style={{ fontSize: 18, color: TOKENS.ink500, marginTop: 4 }}>{card.meta}</div>
            </div>
          </div>
        );
      })}

      {/* Beat 1 Headline */}
      <div
        style={{
          position: 'absolute',
          textAlign: 'center',
          maxWidth: isVertical ? 880 : 1120,
          padding: '0 64px',
          opacity: problemOpacity,
          transform: `translateY(${problemY}px)`,
        }}
      >
        <div
          style={{
            fontFamily: FONTS.display,
            fontSize: isVertical ? 76 : 86,
            fontWeight: 800,
            lineHeight: 1.05,
            letterSpacing: '-0.03em',
          }}
        >
          Job searching shouldn&apos;t live across{' '}
          <span style={{ fontFamily: FONTS.serif, fontStyle: 'italic', fontWeight: 400 }}>
            ten tabs.
          </span>
        </div>
      </div>

      {/* Beat 2: Calm Jobpult Reveal */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          maxWidth: isVertical ? 900 : 1200,
          padding: '0 64px',
          opacity: brandOpacity,
          transform: `scale(${brandScale})`,
        }}
      >
        <Img
          src={staticFile('brand/pult-hello.svg')}
          style={{ width: isVertical ? 170 : 148, height: isVertical ? 170 : 148, marginBottom: 16 }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 24 }}>
          <Img
            src={staticFile('brand/jobpult-mark.svg')}
            style={{ width: 64, height: 64 }}
          />
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 64,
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
            fontSize: isVertical ? 78 : 88,
            fontWeight: 800,
            lineHeight: 1.03,
            letterSpacing: '-0.035em',
            marginBottom: 22,
          }}
        >
          Your job search, all at{' '}
          <span style={{ fontFamily: FONTS.serif, fontStyle: 'italic', fontWeight: 400 }}>
            one desk.
          </span>
        </div>
        <div style={{ fontSize: isVertical ? 34 : 32, color: TOKENS.ink700 }}>
          Discover, tailor your CV, and track every application in Finland.
        </div>
      </div>
    </AbsoluteFill>
  );
};
