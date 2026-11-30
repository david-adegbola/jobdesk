import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { PhoneFrame, TouchRipple } from '../components/PhoneFrame';
import { SceneLayout } from '../components/SceneLayout';
import { FONTS, TOKENS } from '../theme';

export const Scene5Tracker: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const isVertical = height > width;

  const phoneIn = spring({ frame, fps, config: { damping: 18, stiffness: 100 } });
  const phoneY = interpolate(phoneIn, [0, 1], [55, 0]);

  const moved = frame >= 82;
  const moveSpring = spring({ frame: frame - 82, fps, config: { damping: 16, stiffness: 120 } });
  const appliedCount = moved ? 3 : 4;
  const interviewCount = moved ? 2 : 1;

  return (
    <SceneLayout
      eyebrow="04 · Application Tracker"
      headline={
        <>
          Every application,{' '}
          <span style={{ fontFamily: FONTS.serif, fontStyle: 'italic', fontWeight: 400 }}>
            calmly
          </span>{' '}
          tracked.
        </>
      }
      subcopy="Move roles from Saved to Interview, see which CV you submitted, and export deadlines straight to your calendar."
      accentColor={TOKENS.coral500}
    >
      <div
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `translateY(${phoneY}px)`,
          opacity: phoneIn,
        }}
      >
        {/* Desktop satellite card straddling the lower-right margin in front of the phone (zero text covered) */}
        {!isVertical && (
          <div
            style={{
              position: 'absolute',
              right: -215,
              bottom: 118,
              width: 268,
              background: TOKENS.white,
              border: `1.5px solid ${TOKENS.ink900}`,
              borderRadius: 20,
              padding: '16px 18px',
              boxShadow: '0 22px 48px rgba(22, 20, 15, 0.18)',
              transform: `translateY(${interpolate(moveSpring, [0, 1], [12, 0])}px)`,
              zIndex: 4,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: TOKENS.ink500, marginBottom: 10 }}>
              Synced on Desktop
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 12,
                  background: moved ? TOKENS.butter300 : TOKENS.cobalt100,
                  color: TOKENS.ink900,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' }}>THU</span>
                <strong style={{ fontFamily: FONTS.display, fontSize: 20, lineHeight: 1 }}>14</strong>
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>Nordic Analytics</div>
                <div style={{ fontSize: 12.5, color: TOKENS.ink500, marginTop: 2 }}>
                  {moved ? 'Interview · 14:00' : 'Applied · CV v2'}
                </div>
              </div>
            </div>
          </div>
        )}

        <div style={{ position: 'relative', zIndex: 2, transform: `rotate(${isVertical ? 0 : 1.2}deg)` }}>
          <PhoneFrame width={isVertical ? 560 : 415} activeTab="apps">
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontFamily: FONTS.display, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
                Applications
              </div>
              <div style={{ fontSize: 13, color: TOKENS.ink500, marginTop: 2 }}>
                7 active · synced with calendar (.ics)
              </div>
            </div>

            {/* Stage Counters */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 14 }}>
              {[
                { label: 'Saved', count: 2, bg: TOKENS.paper100, fg: TOKENS.ink900 },
                { label: 'Applied', count: appliedCount, bg: TOKENS.cobalt100, fg: TOKENS.cobalt600 },
                { label: 'Interview', count: interviewCount, bg: TOKENS.butter300, fg: TOKENS.ink900 },
              ].map((st) => (
                <div
                  key={st.label}
                  style={{
                    background: st.bg,
                    color: st.fg,
                    borderRadius: 14,
                    padding: '10px 10px',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontFamily: FONTS.display, fontSize: 24, fontWeight: 800, lineHeight: 1 }}>
                    {st.count}
                  </div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 3 }}>{st.label}</div>
                </div>
              ))}
            </div>

            {/* Applied Stage */}
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: TOKENS.cobalt600, marginBottom: 6 }}>
                Applied · {appliedCount}
              </div>

              {!moved && (
                <div
                  style={{
                    background: TOKENS.white,
                    border: `1.5px solid ${TOKENS.cobalt600}`,
                    borderRadius: 16,
                    padding: '13px 15px',
                    marginBottom: 8,
                    boxShadow: '0 6px 16px rgba(35, 64, 216, 0.1)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 700 }}>Junior Data Analyst</div>
                      <div style={{ fontSize: 12.5, color: TOKENS.ink500, marginTop: 2 }}>
                        Nordic Analytics Oy · CV: Data Analyst (EN)
                      </div>
                    </div>
                  </div>
                  <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                    <div
                      style={{
                        padding: '6px 13px',
                        borderRadius: 999,
                        background: TOKENS.butter300,
                        color: TOKENS.ink900,
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      Move to Interview →
                    </div>
                  </div>
                </div>
              )}

              <div
                style={{
                  background: TOKENS.white,
                  border: `1.5px solid ${TOKENS.paper200}`,
                  borderRadius: 16,
                  padding: '12px 15px',
                }}
              >
                <div style={{ fontSize: 14.5, fontWeight: 700 }}>Software Trainee, Python</div>
                <div style={{ fontSize: 12.5, color: TOKENS.ink500, marginTop: 2 }}>
                  Polar Systems · Applied 2 days ago
                </div>
              </div>
            </div>

            {/* Interview Stage */}
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: TOKENS.ink700, marginBottom: 6 }}>
                Interview · {interviewCount}
              </div>

              {moved && (
                <div
                  style={{
                    background: TOKENS.white,
                    border: `2px solid ${TOKENS.ink900}`,
                    borderRadius: 16,
                    padding: '13px 15px',
                    marginBottom: 8,
                    transform: `translateY(${interpolate(moveSpring, [0, 1], [-32, 0])}px) scale(${interpolate(moveSpring, [0, 0.5, 1], [1.03, 1.02, 1])})`,
                    opacity: moveSpring,
                    boxShadow: '0 10px 24px rgba(22, 20, 15, 0.12)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 700 }}>Junior Data Analyst</div>
                      <div style={{ fontSize: 12.5, color: TOKENS.ink500, marginTop: 2 }}>
                        Nordic Analytics Oy · Tailored CV sent
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: '4px 10px',
                        borderRadius: 999,
                        background: TOKENS.butter300,
                        color: TOKENS.ink900,
                      }}
                    >
                      Thu 14:00
                    </span>
                  </div>
                </div>
              )}

              <div
                style={{
                  background: TOKENS.white,
                  border: `1.5px solid ${TOKENS.paper200}`,
                  borderRadius: 16,
                  padding: '12px 15px',
                }}
              >
                <div style={{ fontSize: 14.5, fontWeight: 700 }}>Forestry GIS Intern</div>
                <div style={{ fontSize: 12.5, color: TOKENS.ink500, marginTop: 2 }}>
                  Metsähallitus · Next week
                </div>
              </div>
            </div>

            <TouchRipple x={294} y={248} startFrame={55} />
          </PhoneFrame>
        </div>
      </div>
    </SceneLayout>
  );
};
