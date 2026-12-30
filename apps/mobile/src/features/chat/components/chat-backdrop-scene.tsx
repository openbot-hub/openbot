import { type ChatBackdropScene, paintChatBackdropScene } from "@openbot/brand/chat-backdrop-scenes";
import {
  AlphaType,
  Canvas,
  ColorType,
  createPicture,
  FilterMode,
  MipmapMode,
  Picture,
  Skia,
  type SkPaint,
  type SkPicture,
} from "@shopify/react-native-skia";
import { useCallback, useEffect, useRef, useState } from "react";
import { type LayoutChangeEvent, View } from "react-native";
import { type SharedValue, useSharedValue } from "react-native-reanimated";
import { scheduleOnUI } from "react-native-worklets";
import { type BackdropPixels, createBackdropPixels } from "../model/backdrop-pixels";

const CELL = 6;
const FRAME_MS = 66;
const RETAINED_FRAMES = 3;
const STILL_TIME = 42;
let lastTime = STILL_TIME;

const EMPTY = createPicture(() => undefined);

function displayPicture(picture: SharedValue<SkPicture>, next: SkPicture, expired: SkPicture | undefined) {
  "worklet";
  picture.value = next;
  expired?.dispose();
}

function clearPictures(picture: SharedValue<SkPicture>, empty: SkPicture, expired: SkPicture[]) {
  "worklet";
  picture.value = empty;
  for (const item of expired) item.dispose();
}

function framePicture(
  pixels: BackdropPixels,
  scene: ChatBackdropScene,
  width: number,
  height: number,
  time: number,
  dark: boolean,
  paint: SkPaint,
): SkPicture {
  paintChatBackdropScene(pixels, { scene, width, height, time, dark });
  const data = Skia.Data.fromBytes(pixels.bytes);
  let image: ReturnType<typeof Skia.Image.MakeImage>;
  try {
    image = Skia.Image.MakeImage(
      { width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Opaque },
      data,
      width * 4,
    );
  } finally {
    data.dispose();
  }
  if (!image) return EMPTY;
  const size = { width: width * CELL, height: height * CELL };
  const recorder = Skia.PictureRecorder();
  try {
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, size.width, size.height));
    canvas.drawImageRectOptions(
      image,
      Skia.XYWHRect(0, 0, width, height),
      Skia.XYWHRect(0, 0, size.width, size.height),
      FilterMode.Nearest,
      MipmapMode.None,
      paint,
    );
    return recorder.finishRecordingAsPicture();
  } finally {
    recorder.dispose();
    image.dispose();
  }
}

export function ChatBackdropSceneView({
  scene,
  dark,
  animate,
}: {
  scene: ChatBackdropScene;
  dark: boolean;
  animate: boolean;
}) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const picture = useSharedValue<SkPicture>(EMPTY);
  const retained = useRef<SkPicture[]>([]);
  const time = useRef(lastTime);
  const drawn = useRef<string | null>(null);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const width = Math.max(1, Math.ceil(event.nativeEvent.layout.width / CELL));
    const height = Math.max(1, Math.ceil(event.nativeEvent.layout.height / CELL));
    setSize((current) => (current?.width === width && current.height === height ? current : { width, height }));
  }, []);

  useEffect(
    () => () => {
      const expired = retained.current.splice(0);
      scheduleOnUI(clearPictures, picture, EMPTY, expired);
    },
    [picture],
  );

  useEffect(() => {
    if (!size) return;
    const pixels = createBackdropPixels(size.width, size.height);
    const paint = Skia.Paint();
    const look = `${scene}:${dark}:${size.width}x${size.height}`;
    const draw = (at: number) => {
      time.current = at;
      if (animate) lastTime = at;
      drawn.current = look;
      const next = framePicture(pixels, scene, size.width, size.height, at, dark, paint);
      if (next === EMPTY) {
        const expired = retained.current.splice(0);
        scheduleOnUI(clearPictures, picture, EMPTY, expired);
        return;
      }
      retained.current.push(next);
      const expired = retained.current.length > RETAINED_FRAMES ? retained.current.shift() : undefined;
      scheduleOnUI(displayPicture, picture, next, expired);
    };
    if (!animate) {
      if (drawn.current !== look) draw(time.current);
      return () => {
        paint.dispose();
      };
    }
    const from = time.current;
    const start = Date.now();
    draw(from);
    const timer = setInterval(() => draw(from + (Date.now() - start) / 1000), FRAME_MS);
    return () => {
      clearInterval(timer);
      paint.dispose();
    };
  }, [scene, dark, animate, size, picture]);

  return (
    <View style={{ flex: 1 }} onLayout={onLayout} pointerEvents="none">
      {size ? (
        <Canvas style={{ flex: 1 }} accessible={false} accessibilityElementsHidden pointerEvents="none">
          <Picture picture={picture} />
        </Canvas>
      ) : null}
    </View>
  );
}
