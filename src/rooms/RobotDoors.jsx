import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { canPlayFilm } from '../film/gate';
import { enterRoom } from './rooms';
import './RobotDoors.css';

const SUMO = 'p1782930214093';

/* The two ways to get your hands on robot 311, wherever it is shown. With an
   exhibit's id, only for the robot's own. */
export default function RobotDoors({ exhibit = SUMO }) {
  const { t } = useTranslation();
  const [drives] = useState(() => exhibit === SUMO && canPlayFilm());
  if (exhibit !== SUMO) return null;
  return (
    <div className="robot-doors">
      {drives && <button type="button" className="robot-door" onClick={() => enterRoom('drive')}>{t('drive.open')}</button>}
      <button type="button" className="robot-door" onClick={() => enterRoom('parts')}>{t('bench.open')}</button>
    </div>
  );
}
