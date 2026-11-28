import { Composition } from 'remotion';
import { Pitch, pitchFrames } from './Pitch';

export const RemotionRoot = () => (
  <>
    <Composition id="MemoryPalacePitch" component={Pitch} durationInFrames={pitchFrames('default')} fps={30} width={1920} height={1080} defaultProps={{ narrator: 'default' as const }} />
    <Composition id="MemoryPalacePitchNatural" component={Pitch} durationInFrames={pitchFrames('natural')} fps={30} width={1920} height={1080} defaultProps={{ narrator: 'natural' as const }} />
  </>
);
