import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONTS, TOKENS } from '../theme';

// StageShow real iPhone 18 Pro geometry: 402 x 874 true points, superellipse corners,
// Dynamic Island 95 x 37 at 14pt from top, home indicator 144 x 5 at 8pt from bottom.
const SCREEN_W = 402;
const SCREEN_H = 874;
const CORNER_A = 71;
const CORNER_N = 2.31;
const BAND = 3;
const GLASS = 10;
const EDGE = BAND + GLASS;

function superellipsePath(w: number, h: number, a: number, n: number): string {
  const steps = 28;
  const e = 2 / n;
  const pts: string[] = [];
  const corners: [number, number, number, number][] = [
    [w - a, a, 1, -1],
    [w - a, h - a, 1, 1],
    [a, h - a, -1, 1],
    [a, a, -1, -1],
  ];
  corners.forEach(([cx, cy, sx, sy], c) => {
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * (Math.PI / 2);
      const u = c % 2 === 0 ? Math.sin(t) : Math.cos(t);
      const v = c % 2 === 0 ? Math.cos(t) : Math.sin(t);
      pts.push(
        `${(cx + sx * a * Math.pow(u, e)).toFixed(2)} ${(cy + sy * a * Math.pow(v, e)).toFixed(2)}`
      );
    }
  });
  return `M${pts.join('L')}Z`;
}

export type ActiveTab = 'home' | 'discover' | 'myjobs' | 'apps' | 'cv';

interface PhoneFrameProps {
  width: number;
  activeTab: ActiveTab;
  time?: string;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

const TAB_ITEMS: { id: ActiveTab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'M3 11 12 4l9 7v9h-6v-6H9v6H3z' },
  { id: 'discover', label: 'Discover', icon: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4-4' },
  { id: 'myjobs', label: 'My jobs', icon: 'M6 3h12v18l-6-4-6 4z' },
  { id: 'apps', label: 'Apps', icon: 'M4 5h4v14H4zM10 5h4v10h-4zM16 5h4v6h-4z' },
  { id: 'cv', label: 'CV', icon: 'M6 3h9l4 4v14H6zM9 12h7M9 16h5' },
];

export const PhoneFrame: React.FC<PhoneFrameProps> = ({
  width,
  activeTab,
  time = '9:41',
  children,
  style,
}) => {
  const s = width / (SCREEN_W + EDGE * 2);
  const pt = (n: number) => n * s;
  const totalH = pt(SCREEN_H + EDGE * 2);
  const outline = superellipsePath(pt(SCREEN_W), pt(SCREEN_H), pt(CORNER_A), CORNER_N);

  return (
    <div
      style={{
        position: 'relative',
        width,
        height: totalH,
        borderRadius: pt(64 + EDGE),
        boxShadow:
          '0 36px 80px rgba(22, 20, 15, 0.22), 0 12px 28px rgba(22, 20, 15, 0.12)',
        ...style,
      }}
    >
      {/* Titanium & glass bezel drawn from true superellipse path */}
      <svg
        width={width}
        height={totalH}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}
      >
        <defs>
          <linearGradient id="jp-phone-titanium" x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0%" stopColor="#58544B" />
            <stop offset="28%" stopColor="#2E2C27" />
            <stop offset="55%" stopColor="#49453D" />
            <stop offset="82%" stopColor="#1D1B17" />
            <stop offset="100%" stopColor="#3B3831" />
          </linearGradient>
        </defs>
        <g transform={`translate(${pt(EDGE)} ${pt(EDGE)})`} strokeLinejoin="round">
          <path d={outline} fill="none" stroke="url(#jp-phone-titanium)" strokeWidth={pt(26)} />
          <path d={outline} fill="none" stroke="#181715" strokeWidth={pt(20)} />
          <path d={outline} fill="none" stroke="#0B0B0A" strokeWidth={pt(18.5)} />
        </g>
      </svg>

      {/* Clipped 402x874 true-point iOS viewport scaled cleanly */}
      <div
        style={{
          position: 'absolute',
          left: pt(EDGE),
          top: pt(EDGE),
          width: pt(SCREEN_W),
          height: pt(SCREEN_H),
          borderRadius: pt(52),
          overflow: 'hidden',
          background: TOKENS.paper50,
        }}
      >
        <div
          style={{
            width: SCREEN_W,
            height: SCREEN_H,
            transform: `scale(${s})`,
            transformOrigin: 'top left',
            display: 'flex',
            flexDirection: 'column',
            fontFamily: FONTS.sans,
            color: TOKENS.ink900,
            background: TOKENS.paper50,
            position: 'relative',
          }}
        >
          {/* iOS Status Bar + Dynamic Island */}
          <div
            style={{
              height: 58,
              padding: '0 26px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              position: 'relative',
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.02em' }}>{time}</span>
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: 12,
                transform: 'translateX(-50%)',
                width: 95,
                height: 30,
                borderRadius: 20,
                background: '#0B0B0A',
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <svg width="16" height="11" viewBox="0 0 16 11" fill={TOKENS.ink900}>
                <rect x="0" y="7" width="3" height="4" rx="0.8" />
                <rect x="4.3" y="5" width="3" height="6" rx="0.8" />
                <rect x="8.6" y="2.5" width="3" height="8.5" rx="0.8" />
                <rect x="12.9" y="0" width="3" height="11" rx="0.8" />
              </svg>
              <div
                style={{
                  width: 24,
                  height: 12,
                  borderRadius: 3.5,
                  border: `1.5px solid ${TOKENS.ink900}`,
                  padding: 1.5,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <div style={{ width: '82%', height: '100%', borderRadius: 1.5, background: TOKENS.ink900 }} />
              </div>
            </div>
          </div>

          {/* Screen Content */}
          <div
            style={{
              flex: 1,
              position: 'relative',
              overflow: 'hidden',
              padding: '4px 18px 10px',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {children}
          </div>

          {/* Authentic Jobpult Mobile PWA Bottom Tab Bar */}
          <div
            style={{
              borderTop: `1.5px solid ${TOKENS.ink900}`,
              background: TOKENS.white,
              padding: '8px 6px 22px',
              display: 'flex',
              justifyContent: 'space-around',
              position: 'relative',
              flexShrink: 0,
            }}
          >
            {TAB_ITEMS.map((item) => {
              const active = item.id === activeTab;
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 3,
                    minWidth: 62,
                    color: active ? TOKENS.ink900 : TOKENS.ink500,
                    fontWeight: active ? 700 : 500,
                    fontSize: 11,
                  }}
                >
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={active ? 2.3 : 1.7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={item.icon} />
                  </svg>
                  <span>{item.label}</span>
                </div>
              );
            })}
            {/* Native iOS Home Indicator */}
            <div
              style={{
                position: 'absolute',
                bottom: 7,
                left: '50%',
                transform: 'translateX(-50%)',
                width: 134,
                height: 5,
                borderRadius: 99,
                background: TOKENS.ink900,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

// StageShow touch cursor: a subtle finger tap & ripple, never a desktop arrow on a phone.
export const TouchRipple: React.FC<{ x: number; y: number; startFrame: number }> = ({
  x,
  y,
  startFrame,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const local = frame - startFrame;
  if (local < 0 || local > 26) return null;

  const p = spring({ frame: local, fps, config: { damping: 18, stiffness: 160 } });
  const ringScale = interpolate(p, [0, 1], [0.4, 1.85]);
  const ringOpacity = interpolate(local, [0, 6, 24], [0, 0.55, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const dotOpacity = interpolate(local, [0, 4, 14], [0, 0.85, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        transform: 'translate(-50%, -50%)',
        pointerEvents: 'none',
        zIndex: 50,
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: '50%',
          border: `2.5px solid ${TOKENS.green900}`,
          background: 'rgba(14, 77, 58, 0.14)',
          transform: `scale(${ringScale})`,
          opacity: ringOpacity,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: 16,
          height: 16,
          borderRadius: '50%',
          background: TOKENS.green900,
          transform: 'translate(-50%, -50%)',
          opacity: dotOpacity,
        }}
      />
    </div>
  );
};
