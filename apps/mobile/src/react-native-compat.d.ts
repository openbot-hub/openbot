// Type-only compatibility names for react-native 0.83 (SDK 55).
// The app source was written against newer react-native type names.
import type { ComponentRef } from "react";
import type { ScrollView, TextInput, View } from "react-native";

declare module "react-native" {
  export type ViewInstance = ComponentRef<typeof View>;
  export type ScrollViewInstance = ComponentRef<typeof ScrollView>;
  export type TextInputInstance = ComponentRef<typeof TextInput>;
  export type ListViewToken = ViewToken;
}

// react-native-webrtc 124 extends EventTarget at runtime, but its typings omit addEventListener.
declare module "react-native-webrtc" {
  interface RTCPeerConnection {
    addEventListener(type: string, listener: (event: any) => void): void;
  }
  interface RTCDataChannel {
    addEventListener(type: string, listener: (event: any) => void): void;
  }
}

declare module "react-native-webrtc/lib/typescript/RTCDataChannel" {
  interface RTCDataChannel {
    addEventListener(type: string, listener: (event: any) => void): void;
  }
}
