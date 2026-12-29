"use client";

import { useLayoutEffect } from "react";
import { applyColorMode } from "@/lib/colorMode";

/**
 * In development, React's Strict Mode remount strips the `data-theme` attribute
 * off <html>. This puts it back before paint; in production it changes nothing.
 */
export default function ColorModeSync() {
  useLayoutEffect(applyColorMode, []);
  return null;
}
