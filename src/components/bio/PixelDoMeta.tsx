"use client";

import { useEffect } from "react";
import { carregarPixelDoMeta } from "@/lib/bio/pixel-do-meta";

/** Carrega o pixel do Meta na página /grupo. O porquê está em `lib/bio/pixel-do-meta.ts`. */
export function PixelDoMeta() {
  useEffect(() => {
    carregarPixelDoMeta();
  }, []);
  return null;
}
