import { useRef } from 'react';
import { Play } from 'lucide-react';

export function PlayableMedia({ title, image, video }: { title: string; image: string; video?: string | null }) {
  const player = useRef<HTMLVideoElement>(null);

  return <div
    className="relative aspect-[9/16] overflow-hidden bg-muted"
    onMouseEnter={() => {
      if (!player.current) return;
      player.current.currentTime = 0;
      void player.current.play().catch(() => undefined);
    }}
    onMouseLeave={() => {
      if (!player.current) return;
      player.current.pause();
      player.current.currentTime = 0;
    }}
  >
    {video
      ? <video ref={player} src={video} poster={image} className="h-full w-full object-cover" preload="none" loop muted playsInline />
      : <img src={image} alt={title} className="h-full w-full object-cover" loading="lazy" />}
    <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
      <Play className="h-10 w-10 fill-white text-white" />
    </div>
  </div>;
}
