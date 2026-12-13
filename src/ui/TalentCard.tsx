import type { ReactNode } from 'react';
import type { Wrestler } from '../engine';
import { Avatar, Icon } from './art';

/** A tall portrait card with the name over the photo; a gold belt for champions. */
export function TalentCard({ w, sub, belt, corner, onOpen }: { w: Wrestler; sub: ReactNode; belt?: string; corner?: ReactNode; onOpen: () => void }) {
  return (
    <button className="talent-card" onClick={onOpen}>
      <Avatar w={w} size={200} shape="portrait" />
      {corner && <span className="talent-corner">{corner}</span>}
      {belt && <span className="talent-belt" title={belt}><Icon name="belt" size={14} /></span>}
      <span className="talent-name">
        <strong>{w.name}</strong>
        <span className="small">{sub}</span>
      </span>
    </button>
  );
}
