"use client";

import { useState } from "react";
import { Play } from "lucide-react";

/** Thumbnail that loads YouTube's player only when clicked. */
export default function VideoThumb({ id, title, start, end, duration }: { id: string; title: string; start?: number; end?: number; duration: string }) {
  const [playing, setPlaying] = useState(false);
  const range = `${start ? `&start=${start}` : ""}${end ? `&end=${end}` : ""}`;
  return (
    <div className="thumb">
      {playing ? (
        <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0${range}`} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <button type="button" aria-label={`Play here: ${title}`} onClick={() => setPlaying(true)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- YouTube serves it already sized */}
          <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" width={320} height={180} loading="lazy" />
          <span className="play"><span><Play size={20} fill="currentColor" aria-hidden="true" /></span></span>
          <time>{duration}</time>
        </button>
      )}
    </div>
  );
}
