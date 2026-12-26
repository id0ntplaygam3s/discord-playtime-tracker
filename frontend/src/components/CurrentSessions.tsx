import dayjs from 'dayjs';
import { ActiveSession } from '../types';

function elapsedSince(startedAt: string): string {
  const minutes = Math.max(0, dayjs().diff(dayjs(startedAt), 'minute'));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/**
 * "Playing now" tiles. Quiet by design: an empty state is a single muted
 * line, not a full empty-state box - the rest of the dashboard carries it.
 */
export default function CurrentSessions({ sessions }: { sessions: ActiveSession[] }) {
  if (sessions.length === 0) {
    return <div className="playing-empty">Nobody is playing right now.</div>;
  }
  return (
    <div className="playing-grid">
      {sessions.map((s) => (
        <div key={s.session_id} className="playing-tile">
          <span className="playing-avatar" aria-hidden="true">
            {s.avatar_url ? (
              <img src={s.avatar_url} alt="" loading="lazy" />
            ) : (
              (s.user_name.trim()[0] || '?').toUpperCase()
            )}
          </span>
          <span className="playing-text">
            <span className="playing-name">{s.user_name}</span>
            <span className="playing-meta">
              {s.game_name} · {elapsedSince(s.started_at)}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}