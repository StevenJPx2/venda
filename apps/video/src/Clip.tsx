import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig
} from 'remotion';
import { aim, framing } from './camera';
import type { ClipScene } from './scenes';
import { colors } from './theme';

const WIDTH = 1600;
const HEIGHT = 1000;
const BAR = 40;

const Window = ({ scene }: { scene: ClipScene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shot = aim(scene.shots, (frame / fps) * scene.rate);

  return (
    <div
      style={{
        position: 'absolute',
        left: (1920 - WIDTH) / 2,
        top: 24,
        width: WIDTH,
        height: HEIGHT + BAR,
        borderRadius: 14,
        overflow: 'hidden',
        background: '#fff',
        boxShadow:
          '0 40px 120px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.08)'
      }}
    >
      <div
        style={{
          height: BAR,
          background: '#eef0ee',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          paddingLeft: 16
        }}
      >
        {['#ff5f57', '#febc2e', '#28c840'].map(color => (
          <span
            key={color}
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              background: color
            }}
          />
        ))}
        <span
          style={{
            marginLeft: 'auto',
            marginRight: 'auto',
            fontSize: 15,
            color: '#5b625d',
            paddingRight: 76
          }}
        >
          your-site.com/admin
        </span>
      </div>
      <div
        style={{
          position: 'relative',
          width: WIDTH,
          height: HEIGHT,
          overflow: 'hidden'
        }}
      >
        <OffthreadVideo
          src={staticFile(`clips/${scene.clip}.mp4`)}
          playbackRate={scene.rate}
          muted
          style={{
            width: WIDTH,
            height: HEIGHT,
            transformOrigin: '0 0',
            transform: framing(shot, WIDTH, HEIGHT)
          }}
        />
      </div>
    </div>
  );
};

const Caption = ({ scene }: { scene: ClipScene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - 8, fps, config: { damping: 200 } });

  return (
    <div
      style={{
        position: 'absolute',
        left: 120,
        bottom: 56,
        padding: '26px 34px',
        borderRadius: 18,
        background: colors.caption,
        backdropFilter: 'blur(12px)',
        boxShadow: '0 20px 60px rgba(0, 0, 0, 0.4)',
        opacity: enter,
        transform: `translateY(${interpolate(enter, [0, 1], [30, 0])}px)`
      }}
    >
      <div
        style={{
          fontSize: 46,
          fontWeight: 700,
          color: colors.ink,
          letterSpacing: -0.8
        }}
      >
        {scene.title}
      </div>
      <div style={{ fontSize: 27, color: colors.muted, marginTop: 8 }}>
        {scene.line}
      </div>
    </div>
  );
};

export const Clip = ({ scene }: { scene: ClipScene }) => (
  <AbsoluteFill>
    <Window scene={scene} />
    <Caption scene={scene} />
  </AbsoluteFill>
);
