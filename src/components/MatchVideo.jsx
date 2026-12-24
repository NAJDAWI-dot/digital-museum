import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { photoAt, resolveAsset } from '../lib/assets';
import './MatchVideo.css';

const youtube = (url) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/))([\w-]{11})/.exec(url)?.[1];

/* The exhibit filmed for real: a video file, or a YouTube link. Nothing of
   YouTube's is loaded until the visitor presses play. */
export default function MatchVideo({ src, poster, title }) {
  const { t } = useTranslation();
  const [on, setOn] = useState(false);
  const id = youtube(src);
  if (!id) return <video className="match-video" src={resolveAsset(src)} poster={photoAt(poster, 960)} controls playsInline preload="none" aria-label={title} />;
  if (on) return (
    <iframe
      className="match-video" src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={title}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
    />
  );
  return (
    <button type="button" className="match-video match-video--shut" style={{ backgroundImage: poster ? `url(${photoAt(poster, 960)})` : undefined }} onClick={() => setOn(true)}>
      <span>▶ {t('modal.playVideo')}</span>
    </button>
  );
}
