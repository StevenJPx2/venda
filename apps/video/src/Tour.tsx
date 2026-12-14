import { linearTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { Fragment } from 'react';
import { AbsoluteFill } from 'remotion';
import { Clip } from './Clip';
import clipSeconds from './clips.json';
import { Outro, Title } from './Cards';
import { type Scene, scenes } from './scenes';
import { Terminal } from './Terminal';
import { colors, fontFamily } from './theme';

export const FPS = 30;
const FADE = 15;

export const sceneFrames = (scene: Scene) =>
  scene.kind === 'clip'
    ? Math.floor((clipSeconds[scene.clip] * FPS) / scene.rate)
    : Math.round(scene.seconds * FPS);

export const tourFrames = scenes.reduce(
  (total, scene) => total + sceneFrames(scene),
  -FADE * (scenes.length - 1)
);

const SceneView = ({ scene }: { scene: Scene }) => {
  if (scene.kind === 'clip') return <Clip scene={scene} />;
  if (scene.kind === 'terminal') return <Terminal />;
  if (scene.kind === 'outro') return <Outro />;

  return <Title />;
};

export const Tour = () => (
  <AbsoluteFill style={{ background: colors.backdrop, fontFamily }}>
    <TransitionSeries>
      {scenes.map((scene, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <TransitionSeries.Transition
              presentation={fade()}
              timing={linearTiming({ durationInFrames: FADE })}
            />
          )}
          <TransitionSeries.Sequence durationInFrames={sceneFrames(scene)}>
            {/* Opaque, so a fade shows one scene over the other, not both at once. */}
            <AbsoluteFill style={{ background: colors.backdrop }}>
              <SceneView scene={scene} />
            </AbsoluteFill>
          </TransitionSeries.Sequence>
        </Fragment>
      ))}
    </TransitionSeries>
  </AbsoluteFill>
);
