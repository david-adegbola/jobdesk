import React from 'react';
import { AbsoluteFill, Audio, staticFile } from 'remotion';
import { TransitionSeries, linearTiming } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { SCENE_DURATIONS, TRANSITION_FRAMES } from './theme';
import { Scene1Intro } from './scenes/Scene1Intro';
import { Scene2Discover } from './scenes/Scene2Discover';
import { Scene3UploadCV } from './scenes/Scene3UploadCV';
import { Scene4MatchTailor } from './scenes/Scene4MatchTailor';
import { Scene5Tracker } from './scenes/Scene5Tracker';
import { Scene6Outro } from './scenes/Scene6Outro';

export const JobpultDemo: React.FC<{ withAudio?: boolean }> = ({ withAudio = true }) => {
  const transition = (
    <TransitionSeries.Transition
      presentation={fade()}
      timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
    />
  );

  return (
    <AbsoluteFill>
      {withAudio && <Audio src={staticFile('audio/soundtrack.wav')} volume={0.92} />}
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={SCENE_DURATIONS.intro} name="01-Intro">
          <Scene1Intro />
        </TransitionSeries.Sequence>
        {transition}
        <TransitionSeries.Sequence durationInFrames={SCENE_DURATIONS.discover} name="02-Discover">
          <Scene2Discover />
        </TransitionSeries.Sequence>
        {transition}
        <TransitionSeries.Sequence durationInFrames={SCENE_DURATIONS.upload} name="03-UploadCV">
          <Scene3UploadCV />
        </TransitionSeries.Sequence>
        {transition}
        <TransitionSeries.Sequence durationInFrames={SCENE_DURATIONS.match} name="04-MatchTailor">
          <Scene4MatchTailor />
        </TransitionSeries.Sequence>
        {transition}
        <TransitionSeries.Sequence durationInFrames={SCENE_DURATIONS.tracker} name="05-Tracker">
          <Scene5Tracker />
        </TransitionSeries.Sequence>
        {transition}
        <TransitionSeries.Sequence durationInFrames={SCENE_DURATIONS.outro} name="06-Outro">
          <Scene6Outro />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
};
