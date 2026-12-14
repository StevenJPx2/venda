import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig
} from 'remotion';
import { colors } from './theme';

const useRise = (delay: number) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({
    frame: frame - delay,
    fps,
    config: { damping: 200 }
  });

  return {
    opacity: progress,
    transform: `translateY(${interpolate(progress, [0, 1], [24, 0])}px)`
  };
};

const Mark = () => (
  <div
    style={{
      width: 120,
      height: 120,
      borderRadius: 30,
      background: colors.accent,
      display: 'grid',
      placeItems: 'center',
      fontSize: 76,
      fontWeight: 700,
      color: '#fff',
      boxShadow: `0 24px 80px ${colors.glow}`,
      ...useRise(0)
    }}
  >
    V
  </div>
);

const Centered = ({ children }: { children: React.ReactNode }) => (
  <AbsoluteFill
    style={{
      alignItems: 'center',
      justifyContent: 'center',
      gap: 28,
      color: colors.ink,
      textAlign: 'center'
    }}
  >
    {children}
  </AbsoluteFill>
);

export const Title = () => (
  <Centered>
    <Mark />
    <div
      style={{
        fontSize: 132,
        fontWeight: 700,
        letterSpacing: -4,
        ...useRise(6)
      }}
    >
      Venda
    </div>
    <div style={{ fontSize: 44, color: colors.muted, ...useRise(14) }}>
      A CMS that runs on Cloudflare.
    </div>
  </Centered>
);

export const Outro = () => (
  <Centered>
    <Mark />
    <div
      style={{
        fontSize: 96,
        fontWeight: 700,
        letterSpacing: -3,
        ...useRise(6)
      }}
    >
      Venda
    </div>
    <div style={{ fontSize: 38, color: colors.muted, ...useRise(14) }}>
      Workers for the API, D1 for content, R2 for media, KV for cache.
    </div>
    <div
      style={{
        marginTop: 18,
        fontSize: 36,
        fontWeight: 600,
        padding: '16px 34px',
        borderRadius: 999,
        background: 'rgba(255, 255, 255, 0.1)',
        ...useRise(24)
      }}
    >
      venda.stevenjohn.co
    </div>
  </Centered>
);
