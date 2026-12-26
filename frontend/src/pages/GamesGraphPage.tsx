import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import TopGamesChart from '../charts/TopGamesChart';
import TopUsersChart from '../charts/TopUsersChart';
import { getGameUsers, getTopGames } from '../api/trackerApi';
import Card from '../components/ui/Card';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/StatCard';
import ViewToggle from '../components/ui/ViewToggle';
import { LoadingState } from '../components/ui/StateViews';
import { GameUserPlaytime, RankedPlaytime } from '../types';
import { formatDuration } from '../utils/time';

const ROW_LIMITS = [30, 50, 100, 250, 0];
const ALL_ROWS_LIMIT = 5000;
const PALETTE = ['#22d3ee', '#f97316', '#4ade80', '#f43f5e', '#facc15', '#a78bfa', '#14b8a6', '#60a5fa'];

export default function GamesGraphPage() {
  const navigate = useNavigate();
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [rowLimit, setRowLimit] = useState<number>(50);
  const [rows, setRows] = useState<RankedPlaytime[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<number>(0);
  const [selectedUsers, setSelectedUsers] = useState<GameUserPlaytime[]>([]);
  const [splitByPlayer, setSplitByPlayer] = useState(false);
  const [showLegend, setShowLegend] = useState(true);
  const [showValues, setShowValues] = useState(true);
  const [splitRows, setSplitRows] = useState<Array<Record<string, string | number>>>([]);
  const [splitPlayers, setSplitPlayers] = useState<Array<{ key: string; name: string; color: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getTopGames(guildId, 'combined', rowLimit <= 0 ? ALL_ROWS_LIMIT : rowLimit);
        if (!cancelled) {
          setRows(data);
          setSelectedGameId((current) => (data.some((row) => row.id === current) ? current : data[0]?.id || 0));
        }
      } catch (err) {
        if (!cancelled)
          setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Failed to load games graph');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [guildId, rowLimit, reloadTick]);

  useEffect(() => {
    let cancelled = false;
    const loadUsers = async () => {
      if (!selectedGameId) {
        setSelectedUsers([]);
        return;
      }
      try {
        const users = await getGameUsers(guildId, selectedGameId);
        if (!cancelled) setSelectedUsers(users.slice(0, 12));
      } catch {
        if (!cancelled) setSelectedUsers([]);
      }
    };
    void loadUsers();
    return () => {
      cancelled = true;
    };
  }, [guildId, selectedGameId]);

  useEffect(() => {
    let cancelled = false;
    const buildSplitRows = async () => {
      if (!splitByPlayer || rows.length === 0) {
        setSplitRows([]);
        setSplitPlayers([]);
        return;
      }

      try {
        const targetGames = rows.slice(0, 10);
        const breakdown = await Promise.all(
          targetGames.map(async (game) => ({ game, users: (await getGameUsers(guildId, game.id)).slice(0, 12) }))
        );

        const totalsByPlayer = new Map<string, number>();
        for (const item of breakdown) {
          for (const user of item.users) {
            totalsByPlayer.set(user.name, (totalsByPlayer.get(user.name) || 0) + Number(user.total_seconds || 0));
          }
        }

        const topPlayers = [...totalsByPlayer.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([name], idx) => ({ key: `player_${idx + 1}`, name, color: PALETTE[idx % PALETTE.length] }));

        const nextRows = breakdown.map(({ game, users }) => {
          const row: Record<string, string | number> = {
            id: game.id,
            name: game.name,
            total_seconds: game.total_seconds,
          };
          for (const player of topPlayers) {
            row[player.key] = Number(users.find((u) => u.name === player.name)?.total_seconds || 0);
          }
          return row;
        });

        if (!cancelled) {
          setSplitPlayers(topPlayers);
          setSplitRows(nextRows);
        }
      } catch {
        if (!cancelled) {
          setSplitRows([]);
          setSplitPlayers([]);
        }
      }
    };

    void buildSplitRows();
    return () => {
      cancelled = true;
    };
  }, [splitByPlayer, rows, guildId]);

  const totalSeconds = useMemo(() => rows.reduce((sum, row) => sum + row.total_seconds, 0), [rows]);
  const topGame = rows[0];
  const selectedGame = rows.find((r) => r.id === selectedGameId);
  const selectedGameColors = useMemo(
    () =>
      splitByPlayer
        ? splitPlayers.reduce((acc, player) => {
            acc[player.name] = player.color;
            return acc;
          }, {} as Record<string, string>)
        : undefined,
    [splitByPlayer, splitPlayers]
  );

  return (
    <div className="page-grid">
      <PageHeader
        title="Games chart"
        subtitle="Combined game playtime, with an optional player-contribution breakdown."
        actions={<ViewToggle listPath="/games" chartPath="/games-graph" />}
      />

      <div className="dashboard-toolbar">
        <label className="inline-check">
          Rows
          <select value={String(rowLimit)} onChange={(e) => setRowLimit(Number(e.target.value))}>
            {ROW_LIMITS.map((limit) => (
              <option key={limit} value={limit}>
                {limit <= 0 ? 'All' : limit}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-check">
          <input type="checkbox" checked={splitByPlayer} onChange={(e) => setSplitByPlayer(e.target.checked)} />
          Split by player
          <InfoTip
            edge
            label="About splitting by player"
            text="Stacks each game's bar by the top 6 players across the top 10 games, so you can see who drives each game's total. The Legend only applies in this mode."
          />
        </label>
        <label className="inline-check">
          <input
            type="checkbox"
            checked={showLegend}
            onChange={(e) => setShowLegend(e.target.checked)}
            disabled={!splitByPlayer}
          />
          Legend
          <InfoTip
            label="About the legend"
            text="Shows the player colour key. Enabled only while Split by player is on — plain bars are one colour per game."
          />
        </label>
        <label className="inline-check">
          <input type="checkbox" checked={showValues} onChange={(e) => setShowValues(e.target.checked)} />
          Values
        </label>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="btn" onClick={() => setReloadTick((tick) => tick + 1)}>
            Retry
          </button>
        </div>
      )}

      {loading && rows.length === 0 ? (
        <Card>
          <LoadingState label="Loading games chart…" />
        </Card>
      ) : (
        <>
          <section className="stat-grid" aria-label="Chart summary">
            <StatCard label="Games compared" value={String(rows.length)} />
            <StatCard
              label={
                <InfoTip text="Sum of only the games shown in the chart (the Rows limit) — not every game ever tracked. Raise Rows or pick All for a wider total.">
                  Total playtime
                </InfoTip>
              }
              value={formatDuration(totalSeconds)}
              sub="Combined, in view"
            />
            <StatCard label="Top game" value={topGame ? topGame.name : '—'} sub={topGame ? formatDuration(topGame.total_seconds) : undefined} />
          </section>

          <Card
            title={
              <InfoTip text="Ranking of games by combined playtime within the Rows limit; click a game row or bar to drill into its players.">
                {splitByPlayer ? 'All games — split by player' : 'All games comparison'}
              </InfoTip>
            }
            description="Click a game row or bar to break it down by player."
          >
            <TopGamesChart
              data={rows}
              selectedGameId={selectedGameId}
              onGameSelect={setSelectedGameId}
              onGameOpen={(id) => navigate(`/games/${id}`)}
              splitMode={splitByPlayer}
              splitRows={splitRows}
              splitPlayers={splitPlayers}
              showLegend={showLegend}
              showValues={showValues}
              title=""
              frameless
              height={Math.max(460, rows.length * 30 + 120)}
            />
          </Card>

          <Card
            title={selectedGame ? `Most active in ${selectedGame.name}` : 'Select a game'}
            description={selectedGame ? 'Top 12 players for the selected game.' : 'Click a game row or bar above.'}
          >
            {selectedUsers.length === 0 ? (
              <LoadingState label={selectedGame ? 'No player breakdown for this game.' : 'Loading…'} />
            ) : (
              <TopUsersChart
                data={selectedUsers}
                title=""
                height={360}
                showValues={showValues}
                rowColorsByName={selectedGameColors}
              />
            )}
          </Card>
        </>
      )}
    </div>
  );
}
