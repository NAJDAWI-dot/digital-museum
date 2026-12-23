import React from 'react';
import { useTranslation } from 'react-i18next';
import { useMuseum } from '../context/MuseumContext';
import Stage3D from '../stage/Stage3D';
import { has3D } from '../stage/gate';
import './RoomRule.css';

// Between rooms of the museum: a vaulted doorway the visitor scrolls through,
// or, without 3D, a hairline with a small catalogue plate on it. `behind` is
// what can be seen in the next room.
export default function RoomRule({ numeral, label, behind }) {
  const { t } = useTranslation();
  const { volunteering } = useMuseum();
  const text = `${t('rooms.room', { n: numeral })} · ${label}`;
  const plate = <span className="room-rule-plate mono">{text}</span>;
  if (!has3D()) return <div className="room-rule" role="separator" aria-label={text}>{plate}</div>;
  const prints = behind === 'prints' ? volunteering.filter(v => v.photos?.length).slice(0, 5).map(v => v.photos[0]) : [];
  return (
    <div className="room-door" role="separator" aria-label={text}>
      <Stage3D name="doorway" data={{ numeral, kind: behind, prints }} fallback={<div className="room-rule" />} />
      {plate}
    </div>
  );
}
