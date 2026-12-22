import type { TranslatedLocale } from "@openbot/i18n/mobile";
import { Image } from "expo-image";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { Image as NativeImage, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  LANGUAGE_SCENE_ART,
  type SkyGroup,
  type SkyMotion,
  type SkyPlace,
} from "@/features/settings/model/language-scene-art";
import { useReducedMotion } from "@/shared/lib/motion";

export interface LanguageStage {
  width: number;
  height: number;
}

const CLOCK_SECONDS = 3600;
const REDUCED_SECONDS = 3.2;
const RISE_MS = 720;
const SINK_MS = 420;
const GROUND_DELAY_MS = 120;
const LANDMARK_DELAY_MS = 260;
const GROUND_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const LANDMARK_EASING = Easing.bezier(0.22, 1.12, 0.36, 1);
const SINK_EASING = Easing.bezier(0.5, 0, 0.9, 0.4);
const FADE_EASING = Easing.out(Easing.quad);
const LANDMARK_WIDTH_SHARE = 0.5;
const LANDMARK_HEIGHT_SHARE = 0.56;
const LANDMARK_EDGE_SHARE = 0.03;
const STAGE_WIDTH_SHARE = 0.72;
const STAGE_HEIGHT_SHARE = 0.5;
const CROSS_SECONDS = 7;
const CROSS_DISTANCE = 2;
const FLOAT_SECONDS = 3.4;
const RISE_SECONDS = 7;
const VEHICLE_SPEED = 0.2;
const VEHICLE_GAP = 0.2;

export function languageStage(width: number, height: number): LanguageStage {
  return { width, height: Math.min(width * STAGE_WIDTH_SHARE, height * STAGE_HEIGHT_SHARE) };
}

function heightFor(source: number, width: number): number {
  const asset = NativeImage.resolveAssetSource(source);
  return asset?.width && asset.height ? (width * asset.height) / asset.width : width;
}

interface SkyPose {
  opacity: number;
  x: number;
  y: number;
  tilt: number;
  facing: number;
}

function share(value: number): number {
  "worklet";
  return Math.min(Math.max(value, 0), 1);
}

function skyPose(motion: SkyMotion, place: SkyPlace, seconds: number, stage: LanguageStage, width: number): SkyPose {
  "worklet";
  const homeX = place.x * stage.width;
  const homeY = place.y * stage.height;
  const offset = place.phase * 20;
  switch (motion) {
    case "cross": {
      const crossed = (seconds % CROSS_SECONDS) / CROSS_SECONDS;
      const wave = seconds * 2.2 + place.phase * 6;
      return {
        opacity: 1,
        x: (crossed * CROSS_DISTANCE - 0.2) * stage.width - homeX - width,
        y: homeY + Math.sin(wave) * 5,
        tilt: Math.cos(wave) * 3,
        facing: 1,
      };
    }
    case "float": {
      const lifted = 1 - (1 - share((seconds - place.phase * 3) / FLOAT_SECONDS)) ** 2;
      const wave = seconds * 0.8 + offset;
      return {
        opacity: 1,
        x: homeX + Math.sin(wave) * 12,
        y: stage.height * (0.95 + (place.y - 0.95) * lifted) + Math.cos(wave * 1.3) * 6,
        tilt: Math.sin(wave + 1) * 3,
        facing: 1,
      };
    }
    case "rise": {
      const since = seconds - place.phase * RISE_SECONDS;
      const risen = since < 0 ? 0 : (since % RISE_SECONDS) / RISE_SECONDS;
      const wave = seconds * 1.3 + offset;
      return {
        opacity: interpolate(risen, [0, 0.04, 0.72, 0.96], [0, 1, 1, 0], "clamp"),
        x: homeX + Math.sin(wave) * 6,
        y: stage.height * (0.95 - risen),
        tilt: Math.sin(wave + 1) * 3,
        facing: 1,
      };
    }
    case "hover": {
      const shown = share((seconds - place.phase * 4) / 0.7);
      return {
        opacity: shown,
        x: homeX + Math.sin(seconds * 1.7 + offset) * 12,
        y: homeY + (1 - shown) * 30 + Math.cos(seconds * 2.3 + offset) * 7,
        tilt: Math.sin(seconds * 2.1 + offset) * 7,
        facing: 1,
      };
    }
    case "fall": {
      const fallSeconds = 3.4 + place.scale * 1.2;
      const since = seconds - place.phase * 9;
      const round = Math.max(Math.floor(since / fallSeconds), 0);
      const fallen = since < 0 ? 0 : (since % fallSeconds) / fallSeconds;
      return {
        opacity: interpolate(fallen, [0, 0.1, 0.85, 1], [0, 1, 1, 0]),
        x:
          ((place.x + round * 0.37) % 1) * stage.width -
          15 +
          30 * fallen * place.scale +
          Math.sin(fallen * 8 + offset) * 12,
        y: stage.height * fallen - 10,
        tilt: place.phase * 700 + fallen * 260,
        facing: Math.cos((fallen * 400 * Math.PI) / 180),
      };
    }
  }
}

function SkyFrame({
  source,
  index,
  flapsPerSecond,
  phase,
  clock,
}: {
  source: number;
  index: number;
  flapsPerSecond: number;
  phase: number;
  clock: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    if (flapsPerSecond === 0) return { opacity: 1 };
    const beat = clock.get() * flapsPerSecond + phase;
    const shown = Math.sin(beat * Math.PI * 2) > 0 ? 0 : 1;
    return { opacity: shown === index ? 1 : 0 };
  });
  return (
    <Animated.View style={[{ position: "absolute", inset: 0 }, style]}>
      <Image source={source} style={{ flex: 1 }} contentFit="contain" />
    </Animated.View>
  );
}

function SkyFlyer({
  group,
  place,
  clock,
  stage,
}: {
  group: SkyGroup;
  place: SkyPlace;
  clock: SharedValue<number>;
  stage: LanguageStage;
}) {
  const { motion, frames, flapsPerSecond } = group;
  const width = stage.width * group.widthShare * place.scale;
  const style = useAnimatedStyle(() => {
    const pose = skyPose(motion, place, clock.get(), stage, width);
    return {
      opacity: pose.opacity,
      transform: [
        { translateX: pose.x },
        { translateY: pose.y },
        { rotate: `${pose.tilt}deg` },
        { scaleX: pose.facing },
      ],
    };
  });
  return (
    <Animated.View
      style={[{ position: "absolute", top: 0, left: 0, width, height: heightFor(frames[0] ?? 0, width) }, style]}
    >
      {frames.map((source, index) => (
        <SkyFrame
          key={source}
          source={source}
          index={index}
          flapsPerSecond={flapsPerSecond}
          phase={place.phase}
          clock={clock}
        />
      ))}
    </Animated.View>
  );
}

function SkyLayer({
  groups,
  clock,
  stage,
}: {
  groups: readonly SkyGroup[];
  clock: SharedValue<number>;
  stage: LanguageStage;
}) {
  return groups.map((group) =>
    group.places.map((place) => (
      <SkyFlyer
        key={`${group.frames[0]}:${place.x}:${place.phase}`}
        group={group}
        place={place}
        clock={clock}
        stage={stage}
      />
    )),
  );
}

function ScenePicture({
  source,
  style,
  onReady,
}: {
  source: number;
  style: ComponentProps<typeof Animated.View>["style"];
  onReady: () => void;
}) {
  return (
    <Animated.View style={[{ position: "absolute", bottom: 0 }, style]}>
      <Image source={source} style={{ flex: 1 }} contentFit="contain" onLoad={onReady} />
    </Animated.View>
  );
}

function Scene({
  locale,
  stage,
  leaving,
  onLeft,
}: {
  locale: TranslatedLocale;
  stage: LanguageStage;
  leaving: boolean;
  onLeft: () => void;
}) {
  const art = LANGUAGE_SCENE_ART[locale];
  const reduced = useReducedMotion();
  const left = useRef(onLeft);
  left.current = onLeft;
  const [loaded, setLoaded] = useState(0);
  const ready = loaded >= 3;
  const clock = useSharedValue(0);
  const opacity = useSharedValue(0);
  const ground = useSharedValue(0);
  const landmark = useSharedValue(0);

  const landmarkRatio = heightFor(art.landmark, 1);
  const landmarkHeight = Math.min(
    stage.width * LANDMARK_WIDTH_SHARE * landmarkRatio,
    stage.width * LANDMARK_HEIGHT_SHARE,
    stage.height,
  );
  const groundHeight = heightFor(art.ground, stage.width);
  const { vehicleShare, sky } = art;
  const flying = sky.filter((group) => group.motion !== "fall");
  const falling = sky.filter((group) => group.motion === "fall");
  const vehicleWidth = stage.width * vehicleShare;

  useEffect(() => {
    if (!ready) return;
    if (reduced) {
      cancelAnimation(clock);
      clock.set(REDUCED_SECONDS);
      return;
    }
    clock.set(0);
    clock.set(
      withRepeat(withTiming(CLOCK_SECONDS, { duration: CLOCK_SECONDS * 1000, easing: Easing.linear }), -1, false),
    );
    return () => cancelAnimation(clock);
  }, [clock, ready, reduced]);

  useEffect(() => {
    if (leaving) {
      const finish = () => left.current();
      if (!reduced) {
        ground.set(withTiming(0, { duration: SINK_MS, easing: SINK_EASING }));
        landmark.set(withTiming(0, { duration: SINK_MS, easing: SINK_EASING }));
      }
      opacity.set(
        withTiming(0, { duration: SINK_MS, easing: SINK_EASING, reduceMotion: ReduceMotion.Never }, (finished) => {
          if (finished) scheduleOnRN(finish);
        }),
      );
      return;
    }
    if (!ready) return;
    if (reduced) {
      ground.set(1);
      landmark.set(1);
    } else {
      ground.set(withDelay(GROUND_DELAY_MS, withTiming(1, { duration: RISE_MS, easing: GROUND_EASING })));
      landmark.set(withDelay(LANDMARK_DELAY_MS, withTiming(1, { duration: RISE_MS, easing: LANDMARK_EASING })));
    }
    opacity.set(withTiming(1, { duration: SINK_MS, easing: FADE_EASING, reduceMotion: ReduceMotion.Never }));
  }, [ground, landmark, leaving, opacity, ready, reduced]);

  const sceneStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const groundStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - ground.get()) * groundHeight }] }));
  const landmarkStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - landmark.get()) * landmarkHeight }],
  }));
  const vehicleStyle = useAnimatedStyle(() => {
    const driven = (clock.get() * VEHICLE_SPEED) % (1 + vehicleShare + VEHICLE_GAP);
    return { transform: [{ translateX: stage.width * (driven - vehicleShare) }] };
  });
  const onReady = () => setLoaded((count) => count + 1);

  return (
    <Animated.View style={[{ flex: 1, overflow: "hidden" }, sceneStyle]}>
      <SkyLayer groups={flying} clock={clock} stage={stage} />
      <ScenePicture
        source={art.landmark}
        onReady={onReady}
        style={[
          {
            right: stage.width * LANDMARK_EDGE_SHARE,
            height: landmarkHeight,
            width: landmarkHeight / landmarkRatio,
          },
          landmarkStyle,
        ]}
      />
      <ScenePicture
        source={art.ground}
        onReady={onReady}
        style={[{ left: 0, width: stage.width, height: groundHeight }, groundStyle]}
      />
      <ScenePicture
        source={art.vehicle}
        onReady={onReady}
        style={[{ left: 0, width: vehicleWidth, height: heightFor(art.vehicle, vehicleWidth) }, vehicleStyle]}
      />
      {reduced ? null : <SkyLayer groups={falling} clock={clock} stage={stage} />}
    </Animated.View>
  );
}

export function LanguageScene({ locale, stage }: { locale: TranslatedLocale; stage: LanguageStage }) {
  const [shown, setShown] = useState(locale);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: stage.height,
        direction: "ltr",
      }}
    >
      {stage.width > 0 ? (
        <Scene key={shown} locale={shown} stage={stage} leaving={shown !== locale} onLeft={() => setShown(locale)} />
      ) : null}
    </View>
  );
}
