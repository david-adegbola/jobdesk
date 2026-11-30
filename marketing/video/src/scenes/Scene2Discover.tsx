import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { PhoneFrame, TouchRipple } from '../components/PhoneFrame';
import { SceneLayout } from '../components/SceneLayout';
import { FONTS, TOKENS } from '../theme';

export const Scene2Discover: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const isVertical = height > width;

  const phoneIn = spring({ frame, fps, config: { damping: 18, stiffness: 100 } });
  const phoneY = interpolate(phoneIn, [0, 1], [60, 0]);

  const filterOn = frame >= 48;
  const filterSpring = spring({ frame: frame - 48, fps, config: { damping: 20, stiffness: 140 } });
  const saved = frame >= 158;
  const toastSpring = spring({ frame: frame - 160, fps, config: { damping: 18, stiffness: 150 } });

  // Non-matching Finnish-required listing collapses smoothly after filter toggle
  const hiddenCardHeight = interpolate(filterSpring, [0, 1], [116, 0]);
  const hiddenCardOpacity = interpolate(filterSpring, [0, 0.5], [1, 0], {
    extrapolateRight: 'clamp',
  });

  return (
    <SceneLayout
      eyebrow="01 · Discover"
      headline={
        <>
          Find roles you can{' '}
          <span style={{ fontFamily: FONTS.serif, fontStyle: 'italic', fontWeight: 400 }}>
            actually
          </span>{' '}
          apply to.
        </>
      }
      subcopy="Filter open jobs and internships across Finland — with verified Finnish-language quotes from every ad."
      accentColor={TOKENS.green900}
    >
      <div
        style={{
          transform: `translateY(${phoneY}px) rotate(${isVertical ? 0 : -1.5}deg)`,
          opacity: phoneIn,
        }}
      >
        <PhoneFrame width={isVertical ? 560 : 415} activeTab="discover">
          {/* App Header */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontFamily: FONTS.display, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
              Discover jobs
            </div>
            <div style={{ fontSize: 13, color: TOKENS.ink500, marginTop: 2 }}>
              {filterOn ? '24 roles open without fluent Finnish' : '68 open roles in your fields'}
            </div>
          </div>

          {/* Filter Pills */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
            <div
              style={{
                padding: '7px 13px',
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 700,
                background: filterOn ? TOKENS.green900 : TOKENS.green100,
                color: filterOn ? TOKENS.paper50 : TOKENS.green900,
                border: `1.5px solid ${TOKENS.green900}`,
              }}
            >
              Finnish not required {filterOn ? '· 24' : ''}
            </div>
            <div
              style={{
                padding: '7px 13px',
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 600,
                background: TOKENS.white,
                color: TOKENS.ink700,
                border: `1.5px solid ${TOKENS.paper200}`,
              }}
            >
              Summer jobs
            </div>
          </div>

          {/* Collapsing Finnish-required card */}
          <div
            style={{
              height: hiddenCardHeight,
              opacity: hiddenCardOpacity,
              overflow: 'hidden',
              marginBottom: filterOn ? 0 : 10,
            }}
          >
            <div
              style={{
                background: TOKENS.white,
                border: `1.5px solid ${TOKENS.paper200}`,
                borderRadius: 16,
                padding: '13px 15px',
              }}
            >
              <div style={{ fontSize: 15, fontWeight: 700 }}>Asiakaspalveluneuvoja</div>
              <div style={{ fontSize: 13, color: TOKENS.ink500, marginTop: 2 }}>Kunta Oy · Tampere</div>
              <div style={{ marginTop: 8 }}>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    padding: '3px 9px',
                    borderRadius: 999,
                    background: TOKENS.coral100,
                    color: TOKENS.coral700,
                  }}
                >
                  Finnish required
                </span>
              </div>
            </div>
          </div>

          {/* Hero Job Card */}
          <div
            style={{
              background: TOKENS.white,
              border: `1.5px solid ${saved ? TOKENS.green900 : TOKENS.paper200}`,
              borderRadius: 18,
              padding: '15px 16px',
              marginBottom: 11,
              boxShadow: '0 6px 18px rgba(22, 20, 15, 0.05)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.25 }}>Junior Data Analyst</div>
                <div style={{ fontSize: 13, color: TOKENS.ink500, marginTop: 3 }}>
                  Nordic Analytics Oy · Helsinki
                </div>
              </div>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  background: TOKENS.green500,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    background: TOKENS.white,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: FONTS.display,
                    fontWeight: 800,
                    fontSize: 12.5,
                  }}
                >
                  88%
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: TOKENS.green100,
                  color: TOKENS.green900,
                }}
              >
                No Finnish needed
              </span>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: TOKENS.paper100,
                  color: TOKENS.ink700,
                }}
              >
                Hybrid · Internship
              </span>
            </div>

            <div
              style={{
                marginTop: 10,
                padding: '8px 10px',
                borderRadius: 10,
                background: TOKENS.paper50,
                fontSize: 12,
                color: TOKENS.ink700,
                lineHeight: 1.35,
              }}
            >
              “Working language is English; Finnish is not required.”
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
              <span style={{ fontSize: 12, color: TOKENS.ink500 }}>Closes in 9 days</span>
              <div
                style={{
                  padding: '7px 16px',
                  borderRadius: 999,
                  fontSize: 13,
                  fontWeight: 700,
                  background: saved ? TOKENS.green100 : TOKENS.green900,
                  color: saved ? TOKENS.green900 : TOKENS.paper50,
                }}
              >
                {saved ? 'Saved ✓' : 'Save job'}
              </div>
            </div>
          </div>

          {/* Second Matching Job Card */}
          <div
            style={{
              background: TOKENS.white,
              border: `1.5px solid ${TOKENS.paper200}`,
              borderRadius: 18,
              padding: '14px 16px',
              marginBottom: 10,
            }}
          >
            <div style={{ fontSize: 15.5, fontWeight: 700 }}>Software Trainee, Python</div>
            <div style={{ fontSize: 13, color: TOKENS.ink500, marginTop: 2 }}>Polar Systems · Espoo</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 9 }}>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: 999,
                  background: TOKENS.butter100,
                  color: TOKENS.ink900,
                }}
              >
                Finnish an advantage
              </span>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: '3px 9px',
                  borderRadius: 999,
                  background: TOKENS.paper100,
                  color: TOKENS.ink700,
                }}
              >
                Summer 2026
              </span>
            </div>
          </div>

          {/* Confirmation Toast */}
          {saved && (
            <div
              style={{
                position: 'absolute',
                left: 18,
                right: 18,
                bottom: 14,
                padding: '11px 16px',
                borderRadius: 14,
                background: TOKENS.ink900,
                color: TOKENS.paper50,
                fontSize: 13,
                fontWeight: 600,
                display: 'flex',
                justifyContent: 'space-between',
                transform: `translateY(${interpolate(toastSpring, [0, 1], [30, 0])}px)`,
                opacity: toastSpring,
                boxShadow: '0 10px 24px rgba(22, 20, 15, 0.22)',
              }}
            >
              <span>Saved to My jobs</span>
              <span style={{ color: TOKENS.green300 }}>CV matching ready</span>
            </div>
          )}

          {/* Touch ripples */}
          <TouchRipple x={112} y={76} startFrame={45} />
          <TouchRipple x={316} y={292} startFrame={155} />
        </PhoneFrame>
      </div>
    </SceneLayout>
  );
};
