import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONTS, TOKENS } from '../theme';

interface SceneLayoutProps {
  eyebrow: string;
  headline: React.ReactNode;
  subcopy: string;
  accentColor?: string;
  children: React.ReactNode;
}

export const SceneLayout: React.FC<SceneLayoutProps> = ({
  eyebrow,
  headline,
  subcopy,
  accentColor = TOKENS.green900,
  children,
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const isVertical = height > width;

  const textIn = spring({ frame, fps, config: { damping: 20, stiffness: 110 } });
  const textY = interpolate(textIn, [0, 1], [28, 0]);
  const textOpacity = interpolate(textIn, [0, 1], [0, 1]);

  return (
    <AbsoluteFill
      style={{
        background: TOKENS.paper50,
        fontFamily: FONTS.sans,
        color: TOKENS.ink900,
        overflow: 'hidden',
      }}
    >
      {/* Subtle architectural warm glow behind focal device */}
      <div
        style={{
          position: 'absolute',
          right: isVertical ? '-10%' : '-6%',
          bottom: isVertical ? '-8%' : '-16%',
          width: isVertical ? 820 : 960,
          height: isVertical ? 820 : 960,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${accentColor}1C 0%, ${accentColor}00 70%)`,
          pointerEvents: 'none',
        }}
      />

      {isVertical ? (
        /* 9:16 Social Vertical Layout (1080 x 1920) */
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: '100%',
            padding: '110px 76px 86px',
            gap: 44,
          }}
        >
          <div
            style={{
              textAlign: 'center',
              maxWidth: 920,
              transform: `translateY(${textY}px)`,
              opacity: textOpacity,
            }}
          >
            <div
              style={{
                display: 'inline-block',
                padding: '8px 18px',
                borderRadius: 999,
                background: TOKENS.paper100,
                border: `1.5px solid ${TOKENS.paper200}`,
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                color: accentColor,
                marginBottom: 22,
              }}
            >
              {eyebrow}
            </div>
            <div
              style={{
                fontFamily: FONTS.display,
                fontSize: 82,
                fontWeight: 800,
                lineHeight: 1.02,
                letterSpacing: '-0.03em',
                marginBottom: 18,
              }}
            >
              {headline}
            </div>
            <div
              style={{
                fontSize: 34,
                lineHeight: 1.38,
                color: TOKENS.ink700,
              }}
            >
              {subcopy}
            </div>
          </div>

          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {children}
          </div>
        </div>
      ) : (
        /* 16:9 Primary Widescreen Layout (1920 x 1080) */
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1.05fr',
            alignItems: 'center',
            height: '100%',
            padding: '72px 110px',
            gap: 64,
          }}
        >
          <div
            style={{
              transform: `translateY(${textY}px)`,
              opacity: textOpacity,
              maxWidth: 760,
            }}
          >
            <div
              style={{
                display: 'inline-block',
                padding: '7px 16px',
                borderRadius: 999,
                background: TOKENS.paper100,
                border: `1.5px solid ${TOKENS.paper200}`,
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: accentColor,
                marginBottom: 24,
              }}
            >
              {eyebrow}
            </div>
            <div
              style={{
                fontFamily: FONTS.display,
                fontSize: 84,
                fontWeight: 800,
                lineHeight: 1.02,
                letterSpacing: '-0.035em',
                marginBottom: 24,
              }}
            >
              {headline}
            </div>
            <div
              style={{
                fontSize: 32,
                lineHeight: 1.42,
                color: TOKENS.ink700,
                maxWidth: 620,
              }}
            >
              {subcopy}
            </div>
          </div>

          <div
            style={{
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
            }}
          >
            {children}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
