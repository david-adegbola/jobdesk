import React from 'react';
import { Composition, Folder } from 'remotion';
import './fonts.css';
import { JobpultDemo } from './JobpultDemo';
import { Scene1Intro } from './scenes/Scene1Intro';
import { Scene2Discover } from './scenes/Scene2Discover';
import { Scene3UploadCV } from './scenes/Scene3UploadCV';
import { Scene4MatchTailor } from './scenes/Scene4MatchTailor';
import { Scene5Tracker } from './scenes/Scene5Tracker';
import { Scene6Outro } from './scenes/Scene6Outro';
import { FPS, SCENE_DURATIONS, TOTAL_FRAMES } from './theme';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="JobpultDemo16x9"
        component={JobpultDemo}
        durationInFrames={TOTAL_FRAMES}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{ withAudio: true }}
      />
      <Composition
        id="JobpultDemo9x16"
        component={JobpultDemo}
        durationInFrames={TOTAL_FRAMES}
        fps={FPS}
        width={1080}
        height={1920}
        defaultProps={{ withAudio: true }}
      />
      <Folder name="Scenes">
        <Composition id="Scene1Intro" component={Scene1Intro} durationInFrames={SCENE_DURATIONS.intro} fps={FPS} width={1920} height={1080} />
        <Composition id="Scene2Discover" component={Scene2Discover} durationInFrames={SCENE_DURATIONS.discover} fps={FPS} width={1920} height={1080} />
        <Composition id="Scene3UploadCV" component={Scene3UploadCV} durationInFrames={SCENE_DURATIONS.upload} fps={FPS} width={1920} height={1080} />
        <Composition id="Scene4MatchTailor" component={Scene4MatchTailor} durationInFrames={SCENE_DURATIONS.match} fps={FPS} width={1920} height={1080} />
        <Composition id="Scene5Tracker" component={Scene5Tracker} durationInFrames={SCENE_DURATIONS.tracker} fps={FPS} width={1920} height={1080} />
        <Composition id="Scene6Outro" component={Scene6Outro} durationInFrames={SCENE_DURATIONS.outro} fps={FPS} width={1920} height={1080} />
      </Folder>
    </>
  );
};
