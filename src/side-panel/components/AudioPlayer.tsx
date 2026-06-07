import { useEffect, useState } from "react";

type AudioPlayerProps = {
  blob?: Blob;
};

export function AudioPlayer({ blob }: AudioPlayerProps) {
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!blob) {
      setUrl("");
      return;
    }

    const nextUrl = URL.createObjectURL(blob);
    setUrl(nextUrl);

    return () => {
      URL.revokeObjectURL(nextUrl);
    };
  }, [blob]);

  if (!blob || !url) {
    return <div className="empty-audio">No audio captured yet</div>;
  }

  return <audio className="audio-player" src={url} controls preload="metadata" />;
}
