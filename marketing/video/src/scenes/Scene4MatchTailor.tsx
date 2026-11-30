import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { PhoneFrame, TouchRipple } from '../components/PhoneFrame';
import { SceneLayout } from '../components/SceneLayout';
import { FONTS, TOKENS } from '../theme';

export const Scene4MatchTailor: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const isVertical = height > width;

  const phoneIn = spring({ frame, fps, config: { damping: 18, stiffness: 100 } });
  const phoneY = interpolate(phoneIn, [0, 1], [55, 0]);

  // Fit score ring animates 0 -> 88% between frames 25 and 85
  const scoreProgress = spring({ frame: frame - 24, fps, config: { damping: 22, stiffness: 65 } });
  const score = Math.round(interpolate(scoreProgress, [0, 1], [0, 88]));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - (score / 100));

  // Tab switches from "Fit check" to "Tailored CV" at frame 168
  const showTailored = frame >= 168;
  const tailoredSpring = spring({ frame: frame - 168, fps, config: { damping: 18, stiffness: 120 } });

  return (
    <SceneLayout
      eyebrow="03 · Match & Tailor"
      headline={
        <>
          Tailor your CV —{' '}
          <span style={{ fontFamily: FONTS.serif, fontStyle: 'italic', fontWeight: 400 }}>
            honestly.
          </span>
        </>
      }
      subcopy="See real strengths and genuine gaps against every ad, then export a tailored PDF or DOCX grounded strictly in your facts."
      accentColor={TOKENS.green500}
    >
      <div
        style={{
          transform: `translateY(${phoneY}px) rotate(${isVertical ? 0 : -1.5}deg)`,
          opacity: phoneIn,
        }}
      >
        <PhoneFrame width={isVertical ? 560 : 415} activeTab="apps">
          {/* Header */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: TOKENS.ink500 }}>
              Nordic Analytics Oy
            </div>
            <div style={{ fontFamily: FONTS.display, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>
              Junior Data Analyst
            </div>
          </div>

          {/* Segmented Tabs */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 4,
              padding: 4,
              borderRadius: 999,
              background: TOKENS.paper100,
              border: `1.5px solid ${TOKENS.ink900}`,
              marginBottom: 14,
            }}
          >
            <div
              style={{
                textAlign: 'center',
                padding: '7px 10px',
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 700,
                background: !showTailored ? TOKENS.ink900 : 'transparent',
                color: !showTailored ? TOKENS.paper50 : TOKENS.ink700,
              }}
            >
              CV Fit check
            </div>
            <div
              style={{
                textAlign: 'center',
                padding: '7px 10px',
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 700,
                background: showTailored ? TOKENS.ink900 : 'transparent',
                color: showTailored ? TOKENS.paper50 : TOKENS.ink700,
              }}
            >
              Tailored CV
            </div>
          </div>

          {!showTailored ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Fit Ring Hero Card */}
              <div
                style={{
                  background: TOKENS.white,
                  border: `1.5px solid ${TOKENS.paper200}`,
                  borderRadius: 18,
                  padding: '16px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 18,
                }}
              >
                <div style={{ position: 'relative', width: 92, height: 92, flexShrink: 0 }}>
                  <svg width="92" height="92" viewBox="0 0 92 92">
                    <circle cx="46" cy="46" r={radius} fill="none" stroke={TOKENS.paper100} strokeWidth="9" />
                    <circle
                      cx="46"
                      cy="46"
                      r={radius}
                      fill="none"
                      stroke={TOKENS.green500}
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 46 46)"
                    />
                  </svg>
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: FONTS.display,
                      fontSize: 24,
                      fontWeight: 800,
                    }}
                  >
                    {score}%
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: TOKENS.green900 }}>Strong match</div>
                  <div style={{ fontSize: 12.5, color: TOKENS.ink700, marginTop: 4, lineHeight: 1.38 }}>
                    Recommended: tailor your <strong>Data Analyst (EN)</strong> CV to highlight SQL &amp; reporting first.
                  </div>
                </div>
              </div>

              {/* Strengths */}
              <div
                style={{
                  background: TOKENS.green100,
                  borderRadius: 16,
                  padding: '13px 15px',
                  opacity: interpolate(frame, [78, 96], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: TOKENS.green900, marginBottom: 6 }}>
                  Strengths in your CV
                </div>
                <div style={{ fontSize: 13.5, color: TOKENS.ink900, lineHeight: 1.45 }}>
                  • Python &amp; SQL reporting experience
                  <br />• Business IT studies (UEF / UAS)
                  <br />• English working language match
                </div>
              </div>

              {/* Honest Gap */}
              <div
                style={{
                  background: TOKENS.coral100,
                  borderRadius: 16,
                  padding: '13px 15px',
                  opacity: interpolate(frame, [96, 114], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: TOKENS.coral700, marginBottom: 4 }}>
                  Genuine gap flagged (never fabricated)
                </div>
                <div style={{ fontSize: 13.5, color: TOKENS.ink900, lineHeight: 1.4 }}>
                  Ad mentions <strong>Power BI DAX</strong> — noted honestly for you to address.
                </div>
              </div>
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                opacity: tailoredSpring,
                transform: `translateY(${interpolate(tailoredSpring, [0, 1], [16, 0])}px)`,
              }}
            >
              {/* Tailored CV Preview Card */}
              <div
                style={{
                  background: TOKENS.white,
                  border: `1.5px solid ${TOKENS.ink900}`,
                  borderRadius: 18,
                  padding: '16px 16px',
                  boxShadow: '0 8px 22px rgba(22, 20, 15, 0.08)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>Aino Mäkelä · Tailored CV</span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: TOKENS.lilac100,
                      color: TOKENS.ink900,
                    }}
                  >
                    100% CV-grounded
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: TOKENS.ink700, lineHeight: 1.45, marginBottom: 10 }}>
                  <strong>Summary optimised:</strong> Business IT student with hands-on SQL &amp; Python analytics and weekly delivery reporting.
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                  {['SQL', 'Python', 'Excel', 'Git', 'Reporting'].map((s) => (
                    <span
                      key={s}
                      style={{
                        fontSize: 11.5,
                        fontWeight: 600,
                        padding: '3px 9px',
                        borderRadius: 8,
                        background: '#E1ECF4',
                        color: '#58739F',
                      }}
                    >
                      {s}
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <div
                    style={{
                      flex: 1,
                      textAlign: 'center',
                      padding: '9px 12px',
                      borderRadius: 999,
                      background: TOKENS.green900,
                      color: TOKENS.paper50,
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    Download PDF
                  </div>
                  <div
                    style={{
                      flex: 1,
                      textAlign: 'center',
                      padding: '9px 12px',
                      borderRadius: 999,
                      border: `1.5px solid ${TOKENS.ink900}`,
                      color: TOKENS.ink900,
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    Download DOCX
                  </div>
                </div>
              </div>

              {/* Grounded cover letter check pill */}
              <div
                style={{
                  background: TOKENS.paper100,
                  borderRadius: 14,
                  padding: '12px 14px',
                  fontSize: 12.5,
                  color: TOKENS.ink700,
                }}
              >
                <strong style={{ color: TOKENS.green900 }}>Cover letter verified:</strong> Every sentence checked against your CV facts.
              </div>
            </div>
          )}

          <TouchRipple x={286} y={76} startFrame={165} />
        </PhoneFrame>
      </div>
    </SceneLayout>
  );
};
