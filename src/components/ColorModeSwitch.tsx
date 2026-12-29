"use client";

import { useSyncExternalStore } from "react";
import {
  readColorMode,
  setColorMode,
  subscribeToColorMode,
  type ColorMode,
} from "@/lib/colorMode";
import { SegmentedControl } from "./ui/Toggle";

const OPTIONS: { key: ColorMode; label: string; title: string }[] = [
  { key: "light", label: "Light", title: "Always use light mode" },
  { key: "dark", label: "Dark", title: "Always use dark mode" },
  { key: "system", label: "Auto", title: "Match this device" },
];

export default function ColorModeSwitch() {
  const mode = useSyncExternalStore<ColorMode>(
    subscribeToColorMode,
    readColorMode,
    () => "system"
  );
  return <SegmentedControl options={OPTIONS} value={mode} onChange={setColorMode} />;
}
