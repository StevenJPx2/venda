import { Composition } from 'remotion';
import { FPS, Tour, tourFrames } from './Tour';

export const Root = () => (
  <Composition
    id="VendaTour"
    component={Tour}
    durationInFrames={tourFrames}
    fps={FPS}
    width={1920}
    height={1080}
  />
);
