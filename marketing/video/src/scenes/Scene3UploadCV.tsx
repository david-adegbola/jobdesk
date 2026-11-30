import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { PhoneFrame } from '../components/PhoneFrame';
import { SceneLayout } from '../components/SceneLayout';
import { FONTS, TOKENS } from '../theme';

const EXTRACTED_FIELDS = [
  { label: 'Name', value: 'Aino Mäkelä' },
  { label: 'Target role', value: 'Junior Data Analyst' },
  { label: 'Skills', value: 'Python, SQL, Git, Excel, Data reporting' },
  { label: 'Education', value: 'BBA Business IT · Example UAS (2023–2026)' },
  { label: 'Certifications', value: 'Occupational Safety Card (Työturvallisuuskortti)' },
];

export const Scene3UploadCV: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const isVertical = height > width;

  const phoneIn = spring({ frame, fps, config: { damping: 18, stiffness: 100 } });
  const phoneY = interpolate(phoneIn, [0, 1], [55, 0]);

  // Phase A (0-72): PDF file glides into dropzone
  const dropProgress = spring({ frame: frame - 22, fps, config: { damping: 16, stiffness: 90 } });
  const fileY = interpolate(dropProgress, [0, 1], [-120, 0]);
  const isDragOver = frame >= 34 && frame < 72;

  // Phase B (72-112): Parsing progress bar
  const isParsing = frame >= 72 && frame < 112;
  const parsePct = interpolate(frame, [72, 110], [8, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Phase C (112+): Pre-filled CV editor review
  const showEditor = frame >= 112;

  return (
    <SceneLayout
      eyebrow="02 · My CV"
      headline={
        <>
          Drop your existing CV.{' '}
          <span style={{ fontFamily: FONTS.serif, fontStyle: 'italic', fontWeight: 400 }}>
            Edit
          </span>{' '}
          in seconds.
        </>
      }
      subcopy="Upload any PDF or DOCX — Jobpult extracts your details, skills, experience and cards for you to review before saving."
      accentColor={TOKENS.cobalt600}
    >
      <div
        style={{
          transform: `translateY(${phoneY}px) rotate(${isVertical ? 0 : 1.5}deg)`,
          opacity: phoneIn,
        }}
      >
        <PhoneFrame width={isVertical ? 560 : 415} activeTab="cv">
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontFamily: FONTS.display, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
              My CV
            </div>
            <div style={{ fontSize: 13, color: TOKENS.ink500, marginTop: 2 }}>
              Private to your account · PDF &amp; DOCX ready
            </div>
          </div>

          {!showEditor ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 16 }}>
              {/* Dropzone */}
              <div
                style={{
                  border: `2px dashed ${isDragOver || isParsing ? TOKENS.green900 : TOKENS.ink700}`,
                  borderRadius: 20,
                  padding: '32px 20px',
                  background: isDragOver || isParsing ? TOKENS.green100 : TOKENS.paper100,
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                  position: 'relative',
                }}
              >
                <div style={{ fontSize: 16, fontWeight: 700 }}>
                  {isParsing ? 'Reading your CV…' : 'Drop an existing CV here'}
                </div>
                <div style={{ fontSize: 13, color: TOKENS.ink500 }}>
                  PDF or DOCX up to 5 MB
                </div>

                {/* Animated PDF file chip gliding into dropzone */}
                <div
                  style={{
                    marginTop: 8,
                    padding: '10px 16px',
                    borderRadius: 14,
                    background: TOKENS.white,
                    border: `1.5px solid ${TOKENS.ink900}`,
                    boxShadow: '0 10px 24px rgba(22, 20, 15, 0.14)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    transform: `translateY(${fileY}px) scale(${isParsing ? 0.94 : 1})`,
                    opacity: dropProgress,
                  }}
                >
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '3px 7px',
                      borderRadius: 6,
                      background: TOKENS.coral100,
                      color: TOKENS.coral700,
                    }}
                  >
                    PDF
                  </span>
                  <span style={{ fontSize: 13.5, fontWeight: 700 }}>Aino_Makela_CV.pdf</span>
                </div>

                {isParsing && (
                  <div
                    style={{
                      width: '100%',
                      height: 7,
                      borderRadius: 99,
                      background: TOKENS.white,
                      overflow: 'hidden',
                      marginTop: 8,
                    }}
                  >
                    <div
                      style={{
                        width: `${parsePct}%`,
                        height: '100%',
                        borderRadius: 99,
                        background: TOKENS.green900,
                      }}
                    />
                  </div>
                )}
              </div>

              <div
                style={{
                  textAlign: 'center',
                  fontSize: 13,
                  color: TOKENS.ink500,
                }}
              >
                Or start from scratch with a guided example
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Review Banner */}
              <div
                style={{
                  padding: '10px 13px',
                  borderRadius: 14,
                  background: TOKENS.butter100,
                  border: `1px solid ${TOKENS.butter300}`,
                  fontSize: 12.5,
                  lineHeight: 1.38,
                  color: TOKENS.ink900,
                }}
              >
                <strong>Imported from Aino_Makela_CV.pdf</strong> (12 fields filled). Review and edit below, then click Create CV.
              </div>

              {/* Pre-filled fields cascading in */}
              {EXTRACTED_FIELDS.map((field, idx) => {
                const fSpring = spring({
                  frame: frame - (114 + idx * 7),
                  fps,
                  config: { damping: 18, stiffness: 130 },
                });
                return (
                  <div
                    key={field.label}
                    style={{
                      opacity: fSpring,
                      transform: `translateY(${interpolate(fSpring, [0, 1], [14, 0])}px)`,
                    }}
                  >
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: TOKENS.ink700, marginBottom: 4 }}>
                      {field.label}
                    </div>
                    <div
                      style={{
                        padding: '9px 12px',
                        borderRadius: 12,
                        background: TOKENS.white,
                        border: `1.5px solid ${TOKENS.paper200}`,
                        fontSize: 13.5,
                        color: TOKENS.ink900,
                        lineHeight: 1.32,
                      }}
                    >
                      {field.value}
                    </div>
                  </div>
                );
              })}

              {/* Save CTA */}
              <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
                <div
                  style={{
                    padding: '9px 20px',
                    borderRadius: 999,
                    background: TOKENS.green900,
                    color: TOKENS.paper50,
                    fontSize: 13.5,
                    fontWeight: 700,
                  }}
                >
                  Create CV
                </div>
              </div>
            </div>
          )}
        </PhoneFrame>
      </div>
    </SceneLayout>
  );
};
