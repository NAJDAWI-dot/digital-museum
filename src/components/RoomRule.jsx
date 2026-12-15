import React from 'react';
import { useTranslation } from 'react-i18next';
import './RoomRule.css';

// Between rooms of the museum: a hairline with a small catalogue plate on it.
export default function RoomRule({ numeral, label }) {
  const { t } = useTranslation();
  const text = `${t('rooms.room', { n: numeral })} · ${label}`;
  return (
    <div className="room-rule" role="separator" aria-label={text}>
      <span className="room-rule-plate mono">{text}</span>
    </div>
  );
}
