import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../api/client';
import { formatDuration } from '../utils/time';
import { listUsers } from '../api/adminApi';
import { SearchInput, useSearch } from '../components/SearchInput';
import Card from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';

type CompareUser = {
  id: number;
  display_name: string;
  username: string;
  avatar_url?: string | null;
};

interface CompareRow {
  user_id: number;
  display_name: string;
  total_seconds: number;
}

interface SharedGamePlayer {
  user_id: number;
  display_name: string;
  total_seconds: number;
}

interface SharedGame {
  game_id: number;
  game_name: string;
  players: Record<string, SharedGamePlayer>;
}

function normalizeError(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object' && 'msg' in item) return String((item as { msg: unknown }).msg);
        return JSON.stringify(item);
      })
      .join('; ');
  }
  if (detail && typeof detail === 'object') {
    return JSON.stringify(detail);
  }
  return fallback;
}

function compareParams(guildId: number, userIds: number[]): URLSearchParams {
  const params = new URLSearchParams();
  params.set('guild_id', String(guildId));
  userIds.forEach((id) => params.append('user_ids', String(id)));
  return params;
}

export default function ComparePage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [users, setUsers] = useState<CompareUser[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [compareRows, setCompareRows] = useState<CompareRow[]>([]);
  const [sharedGames, setSharedGames] = useState<SharedGame[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const { query, setQuery, filtered: filteredUsers } = useSearch(users, ['display_name', 'username']);

  useEffect(() => {
    let cancelled = false;
    const loadUsers = async () => {
      try {
        const data = await listUsers(guildId);
        if (!cancelled) {
          setUsers(data as CompareUser[]);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(normalizeError(err, 'Failed to load users'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadUsers();
    return () => {
      cancelled = true;
    };
  }, [guildId]);

  useEffect(() => {
    let cancelled = false;
    const runCompare = async () => {
      if (selected.length < 2) {
        setCompareRows([]);
        setSharedGames([]);
        return;
      }
      try {
        const params = compareParams(guildId, selected);
        const [compareRes, sharedRes] = await Promise.all([
          client.get('/compare/users', { params }),
          client.get('/compare/shared-games', { params }),
        ]);
        if (cancelled) return;
        setCompareRows(compareRes.data);
        setSharedGames(sharedRes.data);
        setError(null);
      } catch (err) {
        if (!cancelled) setError(normalizeError(err, 'Failed to compare users'));
      }
    };
    void runCompare();
    return () => {
      cancelled = true;
    };
  }, [guildId, selected]);

  const toggle = (id: number) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAll = () => {
    setSelected(filteredUsers.map((u) => u.id));
  };

  const clearSelected = () => {
    setSelected([]);
  };

  const selectedNames = useMemo(
    () => users.filter((u) => selected.includes(u.id)).map((u) => u.display_name),
    [users, selected]
  );

  return (
    <div className="page-grid">
      <PageHeader
        title="Compare players"
        subtitle="Pick two or more players to compare combined totals and shared games."
      />

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      <Card
        title={
          <InfoTip text="Tick the players to compare; Totals and Shared games below update from this selection.">
            Choose players
          </InfoTip>
        }
        description={selected.length < 2 ? 'Select at least two players to run a comparison.' : undefined}
        actions={
          <div className="row-actions">
            <button type="button" className="btn btn-sm" onClick={selectAll} disabled={loading}>
              Select all
            </button>
            <button type="button" className="btn btn-sm" onClick={clearSelected} disabled={selected.length === 0}>
              Clear
            </button>
          </div>
        }
      >
        {loading ? (
          <div className="skeleton-card" />
        ) : (
          <>
            <SearchInput value={query} onChange={setQuery} placeholder="Search users..." ariaLabel="Search users" />
            <div className="chip-wrap mt-sm" role="group" aria-label="Players to compare">
              {filteredUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className={selected.includes(u.id) ? 'chip is-active' : 'chip'}
                  aria-pressed={selected.includes(u.id)}
                  onClick={() => toggle(u.id)}
                >
                  {u.avatar_url && <img src={u.avatar_url} alt="" className="avatar avatar-sm" loading="lazy" />}
                  {u.display_name}
                </button>
              ))}
              {filteredUsers.length === 0 && <div className="subtle">No players match your search.</div>}
            </div>
            <div className="subtle mt-sm">
              Selected: {selectedNames.join(', ') || 'None'}
            </div>
          </>
        )}
      </Card>

      {selected.length >= 2 && (
        <>
          <Card
            title={
              <InfoTip text="Each player's combined playtime across all games and all time; a dashboard range would not filter this.">
                Totals
              </InfoTip>
            }
            description="Combined playtime for the selected players."
          >
            <DataTable<CompareRow>
              columns={[
                {
                  key: 'display_name',
                  header: 'Player',
                  render: (row) => <Link to={`/users/${row.user_id}`}>{row.display_name}</Link>,
                },
                {
                  key: 'total_seconds',
                  header: 'Total playtime',
                  align: 'right',
                  render: (row) => formatDuration(row.total_seconds),
                },
              ]}
              rows={compareRows}
              rowKey={(row) => row.user_id}
              emptyMessage="No totals for the current selection."
              caption="Selected players by combined playtime"
            />
          </Card>

          <Card
            title={
              <InfoTip text="Games every selected player has tracked time in, with each player's own total beside it.">
                Shared games
              </InfoTip>
            }
            description="Games both players have tracked time in."
          >
            {sharedGames.length === 0 ? (
              <div className="state-box">
                <div className="state-box-title">No shared games for the current selection.</div>
              </div>
            ) : (
              sharedGames.map((game) => (
                <div key={game.game_id} className="session-item">
                  <div className="session-user">{game.game_name}</div>
                  {Object.values(game.players).map((player) => (
                    <div className="session-time" key={player.user_id}>
                      {player.display_name}: {formatDuration(player.total_seconds)}
                    </div>
                  ))}
                </div>
              ))
            )}
          </Card>
        </>
      )}
    </div>
  );
}
