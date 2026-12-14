import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig
} from 'remotion';
import { colors, mono } from './theme';

interface Line {
  readonly at: number;
  readonly text: string;
  readonly typed?: boolean;
  readonly tone?: 'dim' | 'green' | 'plain';
}

// Real output from the local site, after the post above was written in the admin.
const LINES: readonly Line[] = [
  { at: 0.3, text: 'venda pull site', typed: true },
  { at: 1.3, text: 'Pulled 19 files into site', tone: 'dim' },
  {
    at: 1.7,
    text: 'cat site/journal/morning-in-the-high-meadow.md',
    typed: true
  },
  { at: 3.3, text: '---', tone: 'green' },
  { at: 3.35, text: 'title: Morning in the high meadow', tone: 'green' },
  {
    at: 3.4,
    text: 'cover: /api/media/Opx21lrNObND9gs7/alpine-meadow.jpg',
    tone: 'green'
  },
  { at: 3.45, text: 'publishedAt: 2026-12-20T03:30:14.516Z', tone: 'green' },
  { at: 3.5, text: '---', tone: 'green' },
  {
    at: 3.55,
    text: 'Fog sat in the valley until nine, then lifted all at once. **Bellflowers** everywhere.'
  },
  {
    at: 3.6,
    text: '<Callout tone="info">Bring a jacket: it is 4°C before sunrise.</Callout>'
  },
  { at: 4.6, text: 'venda push -m "Add the walk back"', typed: true },
  { at: 6.1, text: 'Published 1 file', tone: 'dim' },
  {
    at: 6.15,
    text: '  changed journal/morning-in-the-high-meadow.md',
    tone: 'dim'
  }
];
const TYPE_SECONDS = 0.035;
const toneColor = { dim: '#9a9cb8', green: '#86d9a8', plain: '#ececf7' };

const Row = ({ line, second }: { line: Line; second: number }) => {
  if (second < line.at) return null;

  const shown = line.typed
    ? line.text.slice(0, Math.floor((second - line.at) / TYPE_SECONDS))
    : line.text;

  return (
    <div style={{ color: toneColor[line.tone ?? 'plain'], whiteSpace: 'pre' }}>
      {line.typed && <span style={{ color: colors.accent }}>$ </span>}
      {shown}
    </div>
  );
};

export const Terminal = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const second = frame / fps;
  const enter = spring({ frame: frame - 4, fps, config: { damping: 200 } });

  return (
    <AbsoluteFill
      style={{ alignItems: 'center', justifyContent: 'center', gap: 40 }}
    >
      <div style={{ textAlign: 'center', color: colors.ink, opacity: enter }}>
        <div style={{ fontSize: 56, fontWeight: 700, letterSpacing: -1 }}>
          Every entry is a file
        </div>
        <div style={{ fontSize: 30, color: colors.muted, marginTop: 10 }}>
          Pull, edit and push from the command line. Scripts and agents can too.
        </div>
      </div>
      <div
        style={{
          width: 1500,
          height: 600,
          borderRadius: 16,
          background: '#0c0b1d',
          boxShadow:
            '0 40px 120px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.08)',
          padding: '36px 44px',
          fontFamily: mono,
          fontSize: 25,
          lineHeight: 1.65,
          opacity: enter,
          transform: `scale(${interpolate(enter, [0, 1], [0.96, 1])})`
        }}
      >
        {LINES.map(line => (
          <Row key={line.at} line={line} second={second} />
        ))}
      </div>
    </AbsoluteFill>
  );
};
