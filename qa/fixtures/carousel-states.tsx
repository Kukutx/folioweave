"use client";

import { useState } from "react";
import { MediaCarousel } from "@/components/media/media-carousel";
import type { SiteMediaAsset } from "@/site/schema";

export function CarouselStates({
  images,
}: {
  images: readonly SiteMediaAsset[];
}) {
  const [populated, setPopulated] = useState(true);
  return (
    <>
      <button onClick={() => setPopulated((value) => !value)}>
        {populated ? "Clear carousel" : "Load carousel"}
      </button>
      <MediaCarousel images={populated ? images : []} />
    </>
  );
}
