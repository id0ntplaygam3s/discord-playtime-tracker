import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  addAdjustment,
  addManualPlaytime,
  addOwnAdjustment,
  addOwnManualPlaytime,
  deleteManualPlaytime,
  deleteOwnManualPlaytime,
  getMe,
  listGames,
  listManualPlaytime,
  listOwnManualPlaytime,
  listUsers,
  setOwnTotal,
  setTotal,
} from '../api/adminApi';
import Card from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import { formatDuration, formatSignedDuration } from '../utils/time';

type OptionRow = {
  id: number;
  display_name: string;
};

function normalizeRows(payload: any): OptionRow[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.rows)) return payload.rows;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
}

// Mirrors the backend schema for manual/adjustment payloads: whole,
// non-negative hours and 0-59 whole minutes. An empty field (NaN) counts as
// zero; callers reject a fully empty duration with a friendlier message.
function durationRangeError(hours: number, minutes: number, what: string): string | null {
  if (!Number.isNaN(hours) && (!Number.isInteger(hours) || hours < 0)) {
    return `${what}: hours must be a whole number of 0 or more`;
  }
  if (!Number.isNaN(minutes) && (!Number.isInteger(minutes) || minutes < 0 || minutes > 59)) {
    return `${what}: minutes must be a whole number from 0 to 59`;
  }
  return null;
}

function zeroIfEmpty(value: number): number {
  return Number.isNaN(value) ? 0 : value;
}

const HOURS_TIP = 'Whole hours, 0 or more. Fractions are not accepted - put leftovers in minutes.';
const MINUTES_TIP = 'Minutes on top of the hours, from 0 to 59.';
const SIGN_TIP = 'Direction of the adjustment: + adds time, - subtracts it.';

type ManualEntry = {
  row_key?: string;
  entry_kind?: 'manual' | 'adjustment';
  id: number;
  user_id: number;
  game_id: number;
  game_display_name?: string;
  canonical_game_id?: number;
  duration_seconds: number;
  source: 'historical' | 'imported' | 'correction' | 'adjustment';
  note?: string | null;
  created_at?: string;
  can_delete?: boolean;
};

export default function PlaytimeManagementPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [users, setUsers] = useState<OptionRow[]>([]);
  const [games, setGames] = useState<OptionRow[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingGames, setLoadingGames] = useState(false);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<ManualEntry[]>([]);
  const [canManageAll, setCanManageAll] = useState(false);
  const [currentTrackedUserId, setCurrentTrackedUserId] = useState<number | null>(null);
  const [initialized, setInitialized] = useState(false);

  const [userId, setUserId] = useState<number>(0);
  const [gameId, setGameId] = useState<number>(0);
  // NaN means "empty": a controlled number input cannot hold '', and coercing
  // '' back to 0 makes the field snap shut so a leading zero can never be
  // cleared. Render '' for NaN and let the placeholder show.
  const [hours, setHours] = useState<number>(Number.NaN);
  const [minutes, setMinutes] = useState<number>(Number.NaN);
  const [source, setSource] = useState<'historical' | 'imported' | 'correction'>('historical');
  const [note, setNote] = useState('');
  const [useCustomGame, setUseCustomGame] = useState(false);
  const [customGameTitle, setCustomGameTitle] = useState('');

  const [adjHours, setAdjHours] = useState<number>(Number.NaN);
  const [adjMinutes, setAdjMinutes] = useState<number>(Number.NaN);
  const [adjSign, setAdjSign] = useState<number>(1);
  const [adjReason, setAdjReason] = useState('');

  const [targetHours, setTargetHours] = useState<number>(Number.NaN);
  const [targetMinutes, setTargetMinutes] = useState<number>(Number.NaN);
  const [targetReason, setTargetReason] = useState('');

  const upsertGameOption = (id: number, displayName?: string) => {
    if (!id) return;
    setGames((current) => {
      if (current.some((g) => g.id === id)) return current;
      return [{ id, display_name: displayName || `Game #${id}` }, ...current];
    });
  };

  const refreshOptions = async (manageAll: boolean = canManageAll) => {
    if (!manageAll) {
      setLoadingGames(true);
      try {
        const gamesResult = await listGames(guildId);
        const nextGames = normalizeRows(gamesResult);
        setGames((current) => {
          const currentOption = current.find((g) => g.id === gameId);
          if (currentOption && !nextGames.some((g) => g.id === currentOption.id)) {
            return [currentOption, ...nextGames];
          }
          return nextGames;
        });
        setGameId((current) => (current > 0 ? current : nextGames[0]?.id || 0));
      } catch (err: any) {
        setGames([]);
        setError(err?.response?.data?.detail || 'Failed to load games');
      } finally {
        setLoadingGames(false);
      }
      return;
    }

    setLoadingUsers(true);
    setLoadingGames(true);

    const [usersResult, gamesResult] = await Promise.allSettled([listUsers(guildId), listGames(guildId)]);

    if (usersResult.status === 'fulfilled') {
      const nextUsers = normalizeRows(usersResult.value);
      setUsers(nextUsers);
      setUserId((current) => (nextUsers.some((u) => u.id === current) ? current : nextUsers[0]?.id || 0));
    } else {
      setUsers([]);
      setError(usersResult.reason?.response?.data?.detail || 'Failed to load users');
    }

    if (gamesResult.status === 'fulfilled') {
      const nextGames = normalizeRows(gamesResult.value);
      setGames((current) => {
        const currentOption = current.find((g) => g.id === gameId);
        if (currentOption && !nextGames.some((g) => g.id === currentOption.id)) {
          return [currentOption, ...nextGames];
        }
        return nextGames;
      });
      setGameId((current) => (current > 0 ? current : nextGames[0]?.id || 0));
    } else {
      setGames([]);
      setError(gamesResult.reason?.response?.data?.detail || 'Failed to load games');
    }

    setLoadingUsers(false);
    setLoadingGames(false);
  };

  const refreshEntries = async (nextUserId?: number, nextGameId?: number, manageAll: boolean = canManageAll) => {
    setLoadingEntries(true);
    try {
      const rows = manageAll
        ? await listManualPlaytime(guildId, nextUserId || userId || undefined, nextGameId || gameId || undefined, 40)
        : await listOwnManualPlaytime(guildId, nextGameId || gameId || undefined, 40);
      setEntries(Array.isArray(rows) ? rows : []);
      setError((current) => (current === 'Failed to load manual entries' ? null : current));
    } catch (err: any) {
      setEntries([]);
      setError(err?.response?.data?.detail || 'Failed to load manual entries');
    } finally {
      setLoadingEntries(false);
    }
  };

  useEffect(() => {
    void (async () => {
      try {
        const me = await getMe();
        const permissionSet = new Set(me.permissions || []);
        const all = permissionSet.has('playtime.manage_all');
        setCanManageAll(all);
        setCurrentTrackedUserId(me.tracked_user_id || null);
        if (!all && me.tracked_user_id) {
          setUserId(me.tracked_user_id);
          setUsers([{ id: me.tracked_user_id, display_name: me.username }]);
        }
        await refreshOptions(all);
        await refreshEntries(me.tracked_user_id || undefined, undefined, all);
        setInitialized(true);
        return;
      } catch {
        setCanManageAll(false);
      }
      await refreshOptions();
      await refreshEntries();
      setInitialized(true);
    })();
  }, [guildId]);

  useEffect(() => {
    if (!initialized) return;
    void refreshEntries();
  }, [userId, gameId, canManageAll, initialized]);

  const selectedUser = useMemo(() => users.find((u) => u.id === Number(userId)), [users, userId]);
  const selectedGame = useMemo(() => games.find((g) => g.id === Number(gameId)), [games, gameId]);
  const gameLabel = useCustomGame ? customGameTitle.trim() : selectedGame?.display_name;
  const canUseSavedGame = gameId > 0;
  const hasUnsavedCustomTarget =
    useCustomGame &&
    customGameTitle.trim().length > 0 &&
    (selectedGame?.display_name || '').trim().toLowerCase() !== customGameTitle.trim().toLowerCase();

  const handleManual = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const customTitle = customGameTitle.trim();
    const targetUserId = canManageAll ? Number(userId) : Number(currentTrackedUserId || userId);
    if (!targetUserId) {
      setError('Select a user before saving manual playtime');
      return;
    }
    if (!useCustomGame && !gameId) {
      setError('Select a game before saving manual playtime');
      return;
    }
    if (useCustomGame && !customTitle) {
      setError('Enter a custom game title or uncheck override');
      return;
    }
    if (zeroIfEmpty(hours) * 60 + zeroIfEmpty(minutes) <= 0) {
      setError('Enter hours or minutes greater than zero');
      return;
    }
    const rangeError = durationRangeError(hours, minutes, 'Manual time');
    if (rangeError) {
      setError(rangeError);
      return;
    }

    try {
      const payload = {
        guild_id: guildId,
        user_id: targetUserId,
        game_id: useCustomGame ? undefined : Number(gameId),
        use_custom_game_title: useCustomGame,
        custom_game_title: useCustomGame ? customTitle : undefined,
        hours: zeroIfEmpty(hours),
        minutes: zeroIfEmpty(minutes),
        source,
        note: note.trim() || undefined,
      };
      const result = canManageAll ? await addManualPlaytime(payload) : await addOwnManualPlaytime(payload);
      if (result?.game_id) {
        setGameId(Number(result.game_id));
      }
      setMessage('Manual playtime saved.');
      await refreshOptions();
      await refreshEntries(targetUserId, result?.game_id ? Number(result.game_id) : undefined, canManageAll);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to save manual playtime');
    }
  };

  const handleAdjustment = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const customTitle = customGameTitle.trim();
    if (!userId || (!useCustomGame && !gameId) || (useCustomGame && !customTitle)) {
      setError('Select a user and game before saving an adjustment');
      return;
    }
    if (!adjReason.trim()) {
      setError('Enter a reason - the entry history shows why the total changed');
      return;
    }
    if (zeroIfEmpty(adjHours) * 60 + zeroIfEmpty(adjMinutes) <= 0) {
      setError('Enter hours or minutes greater than zero');
      return;
    }
    const rangeError = durationRangeError(adjHours, adjMinutes, 'Adjustment');
    if (rangeError) {
      setError(rangeError);
      return;
    }
    try {
      const payload = {
        guild_id: guildId,
        user_id: canManageAll ? Number(userId) : Number(currentTrackedUserId || userId),
        game_id: useCustomGame ? undefined : Number(gameId),
        use_custom_game_title: useCustomGame,
        custom_game_title: useCustomGame ? customTitle : undefined,
        hours: zeroIfEmpty(adjHours),
        minutes: zeroIfEmpty(adjMinutes),
        sign: Number(adjSign),
        reason: adjReason.trim(),
      };
      const result = canManageAll ? await addAdjustment(payload) : await addOwnAdjustment(payload);
      if (result?.game_id) {
        upsertGameOption(Number(result.game_id), result?.game_display_name);
        setGameId(Number(result.game_id));
      }
      setMessage('Adjustment saved.');
      await refreshOptions();
      await refreshEntries(payload.user_id, result?.game_id ? Number(result.game_id) : undefined, canManageAll);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to save adjustment');
    }
  };

  const handleSetTotal = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const customTitle = customGameTitle.trim();
    if (!userId || (!useCustomGame && !gameId) || (useCustomGame && !customTitle)) {
      setError('Select a user and game before applying an absolute total');
      return;
    }
    if (!targetReason.trim()) {
      setError('Enter a reason - the entry history shows why the total changed');
      return;
    }
    // A zero total is meaningful here (it corrects the game back to nothing),
    // so only the shape of the numbers is validated - but both fields empty
    // is a mistake, not a zero.
    if (Number.isNaN(targetHours) && Number.isNaN(targetMinutes)) {
      setError('Enter the total you want to set');
      return;
    }
    const rangeError = durationRangeError(targetHours, targetMinutes, 'Absolute total');
    if (rangeError) {
      setError(rangeError);
      return;
    }
    try {
      const desiredTotalSeconds = zeroIfEmpty(targetHours) * 3600 + zeroIfEmpty(targetMinutes) * 60;
      const payload = {
        guild_id: guildId,
        user_id: canManageAll ? Number(userId) : Number(currentTrackedUserId || userId),
        game_id: useCustomGame ? undefined : Number(gameId),
        use_custom_game_title: useCustomGame,
        custom_game_title: useCustomGame ? customTitle : undefined,
        desired_total_seconds: desiredTotalSeconds,
        reason: targetReason.trim(),
      };
      const result = canManageAll ? await setTotal(payload) : await setOwnTotal(payload);
      if (result?.game_id) {
        upsertGameOption(Number(result.game_id), result?.game_display_name);
        setGameId(Number(result.game_id));
      }
      setMessage('Absolute total correction applied via adjustment.');
      await refreshOptions();
      await refreshEntries(payload.user_id, result?.game_id ? Number(result.game_id) : undefined, canManageAll);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to set absolute total');
    }
  };

  const handleDeleteEntry = async (entryId: number) => {
    setError(null);
    setMessage(null);
    try {
      if (canManageAll) {
        await deleteManualPlaytime(guildId, entryId);
      } else {
        await deleteOwnManualPlaytime(guildId, entryId);
      }
      setMessage('Manual entry deleted.');
      await refreshEntries();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to delete manual entry');
    }
  };

  const targetReady = Boolean(userId) && (useCustomGame ? Boolean(customGameTitle.trim()) : canUseSavedGame);

  return (
    <div className="page-grid">
      <PageHeader
        title="Playtime management"
        subtitle="Choose who and what to edit once, then apply manual time, adjustments, or absolute totals."
      />

      <Card
        title={
          <InfoTip text="The user and game every form below edits; each entry saves against this pair. Changing it reloads the recent entries table.">
            Target
          </InfoTip>
        }
        description={
          loadingUsers || loadingGames
            ? `Loading: ${loadingUsers ? 'users…' : 'users ready'} / ${loadingGames ? 'games…' : 'games ready'}`
            : `Selected: ${selectedUser?.display_name || '-'} / ${gameLabel || '-'}`
        }
        actions={
          <button type="button" className="btn btn-sm" onClick={() => void refreshOptions()}>
            Refresh users/games
          </button>
        }
      >
        <div className="form-row">
          {canManageAll ? (
            <>
              <label htmlFor="pt-user">User</label>
              <select id="pt-user" value={userId} onChange={(e) => setUserId(Number(e.target.value))}>
                {users.length === 0 && <option value={0}>No users found</option>}
                {users.map((u) => (
                  <option value={u.id} key={u.id}>
                    {u.display_name}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <>
              <label htmlFor="pt-user">User</label>
              <input id="pt-user" value={selectedUser?.display_name || 'Current user'} disabled />
            </>
          )}

          <label htmlFor="pt-game">Game</label>
          {!useCustomGame ? (
            <select id="pt-game" value={gameId} onChange={(e) => setGameId(Number(e.target.value))}>
              {games.length === 0 && <option value={0}>No games found yet</option>}
              {games.map((g) => (
                <option value={g.id} key={g.id}>
                  {g.display_name}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="pt-game"
              value={customGameTitle}
              onChange={(e) => setCustomGameTitle(e.target.value)}
              placeholder="Custom game title"
            />
          )}

          <label className="inline-check">
            <input type="checkbox" checked={useCustomGame} onChange={(e) => setUseCustomGame(e.target.checked)} />
            Override with custom game title
            <InfoTip
              edge
              label="About custom game titles"
              text="Type a title that is not in the game list yet — saving creates the new game record with this entry. Useful for games Discord has never tracked."
            />
          </label>
        </div>

        {!useCustomGame && games.length === 0 && (
          <div className="subtle mt-sm">
            No existing game records found. Enable custom title override to create one with your manual entry.
          </div>
        )}
      </Card>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="success-box" role="status">
          {message}
        </div>
      )}

      <section className="three-col">
        <form className="card" onSubmit={handleManual}>
          <div className="card-head">
            <div className="card-head-main">
              <h2 className="card-title">
                <InfoTip text="Playtime you know about but Discord never recorded. Stored as its own entry alongside sessions - it never edits recorded history.">
                  Add manual time
                </InfoTip>
              </h2>
              <div className="card-desc">Missing past time or imports that never came from live Discord sessions.</div>
            </div>
          </div>
          <div className="form-grid-3">
            <div className="form-field">
              <label htmlFor="manual-hours">
                <InfoTip text={HOURS_TIP}>Hours</InfoTip>
              </label>
              <input
                id="manual-hours"
                type="number"
                min={0}
                value={Number.isNaN(hours) ? '' : hours}
                onChange={(e) => setHours(e.currentTarget.valueAsNumber)}
                placeholder="0"
              />
            </div>
            <div className="form-field">
              <label htmlFor="manual-minutes">
                <InfoTip text={MINUTES_TIP}>Minutes</InfoTip>
              </label>
              <input
                id="manual-minutes"
                type="number"
                min={0}
                max={59}
                value={Number.isNaN(minutes) ? '' : minutes}
                onChange={(e) => setMinutes(e.currentTarget.valueAsNumber)}
                placeholder="0"
              />
            </div>
            <div className="form-field">
              <label htmlFor="manual-source">
                <InfoTip text="How the time was recorded. Historical: known past time Discord never saw. Imported: brought in by CSV or Steam import. Correction: fixes an earlier total.">
                  Source
                </InfoTip>
              </label>
              <select id="manual-source" value={source} onChange={(e) => setSource(e.target.value as any)}>
                <option value="historical">Historical</option>
                <option value="imported">Imported</option>
                <option value="correction">Correction</option>
              </select>
            </div>
          </div>
          <div className="form-field mt-sm">
            <label htmlFor="manual-note">Note</label>
            <input id="manual-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note" />
          </div>
          <button
            type="submit"
            className="btn btn-primary mt-sm"
            disabled={!targetReady}
          >
            Save manual playtime
          </button>
        </form>

        <form className="card" onSubmit={handleAdjustment}>
          <div className="card-head">
            <div className="card-head-main">
              <h2 className="card-title">
                <InfoTip text="A delta on top of the existing total for this user and game. Saved as a correction entry, so the history shows what changed and why.">
                  Add adjustment
                </InfoTip>
              </h2>
              <div className="card-desc">Quick corrections only. Positive adds time, negative subtracts time.</div>
            </div>
          </div>
          <div className="form-grid-4">
            <div className="form-field">
              <label htmlFor="adjust-sign">
                <InfoTip text={SIGN_TIP}>Sign</InfoTip>
              </label>
              <select id="adjust-sign" value={adjSign} onChange={(e) => setAdjSign(Number(e.target.value))}>
                <option value={1}>+</option>
                <option value={-1}>-</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="adjust-hours">
                <InfoTip text={HOURS_TIP}>Hours</InfoTip>
              </label>
              <input
                id="adjust-hours"
                type="number"
                min={0}
                value={Number.isNaN(adjHours) ? '' : adjHours}
                onChange={(e) => setAdjHours(e.currentTarget.valueAsNumber)}
                placeholder="0"
              />
            </div>
            <div className="form-field">
              <label htmlFor="adjust-minutes">
                <InfoTip text={MINUTES_TIP}>Minutes</InfoTip>
              </label>
              <input
                id="adjust-minutes"
                type="number"
                min={0}
                max={59}
                value={Number.isNaN(adjMinutes) ? '' : adjMinutes}
                onChange={(e) => setAdjMinutes(e.currentTarget.valueAsNumber)}
                placeholder="0"
              />
            </div>
            <div className="form-field">
              <label htmlFor="adjust-reason">Reason</label>
              <input id="adjust-reason" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Reason" />
            </div>
          </div>
          <button
            type="submit"
            className="btn btn-primary mt-sm"
            disabled={!targetReady}
          >
            Save adjustment
          </button>
        </form>

        <form className="card" onSubmit={handleSetTotal}>
          <div className="card-head">
            <div className="card-head-main">
              <h2 className="card-title">
                <InfoTip text="State the final total you want. The difference from the current total is saved as an adjustment; a zero total corrects the game back to nothing.">
                  Set absolute total
                </InfoTip>
              </h2>
              <div className="card-desc">
                Calculates a hidden adjustment delta; existing session history is not rewritten.
              </div>
            </div>
          </div>
          <div className="form-grid-3">
            <div className="form-field">
              <label htmlFor="target-hours">
                <InfoTip text="The total playtime you want this user and game to end up at; the difference from their current total is saved as an adjustment.">
                  Target hours
                </InfoTip>
              </label>
              <input
                id="target-hours"
                type="number"
                min={0}
                value={Number.isNaN(targetHours) ? '' : targetHours}
                onChange={(e) => setTargetHours(e.currentTarget.valueAsNumber)}
                placeholder="0"
              />
            </div>
            <div className="form-field">
              <label htmlFor="target-minutes">
                <InfoTip text={MINUTES_TIP}>Target minutes</InfoTip>
              </label>
              <input
                id="target-minutes"
                type="number"
                min={0}
                max={59}
                value={Number.isNaN(targetMinutes) ? '' : targetMinutes}
                onChange={(e) => setTargetMinutes(e.currentTarget.valueAsNumber)}
                placeholder="0"
              />
            </div>
            <div className="form-field">
              <label htmlFor="target-reason">Reason</label>
              <input
                id="target-reason"
                value={targetReason}
                onChange={(e) => setTargetReason(e.target.value)}
                placeholder="Reason"
              />
            </div>
          </div>
          <button
            type="submit"
            className="btn btn-primary mt-sm"
            disabled={!targetReady}
          >
            Apply absolute total
          </button>
        </form>
      </section>

      <Card
        title={
          <InfoTip text="Manual entries and adjustments for the selected user and game; Delete removes a single row.">
            Recent entries
          </InfoTip>
        }
        description={
          hasUnsavedCustomTarget
            ? 'Custom title mode is active. Save one manual entry first, then this table will follow that custom game.'
            : 'Latest manual entries and adjustments for the selected user/game.'
        }
      >
        {hasUnsavedCustomTarget ? null : loadingEntries ? (
          <div className="state-box">
            <div className="state-box-title">Loading entries…</div>
          </div>
        ) : entries.length === 0 ? (
          <div className="state-box">
            <div className="state-box-title">No entries found for this selection.</div>
          </div>
        ) : (
          <DataTable<ManualEntry>
            columns={[
              {
                key: 'created_at',
                header: 'When',
                render: (row) => (row.created_at ? new Date(row.created_at).toLocaleString() : '-'),
              },
              {
                key: 'game',
                header: 'Game',
                render: (row) => row.game_display_name || `#${row.game_id}`,
              },
              {
                key: 'source',
                header: <InfoTip text="How the row's time was recorded: historical, imported, correction or an adjustment.">Source</InfoTip>,
              },
              {
                key: 'duration_seconds',
                header: <InfoTip text="Time the entry adds; adjustment rows are signed, so negative durations subtract.">Duration</InfoTip>,
                align: 'right',
                render: (row) =>
                  row.source === 'adjustment'
                    ? formatSignedDuration(row.duration_seconds)
                    : formatDuration(row.duration_seconds),
              },
              { key: 'note', header: 'Note', render: (row) => row.note || '-' },
              {
                key: 'actions',
                header: 'Action',
                render: (row) =>
                  row.can_delete !== false ? (
                    <button type="button" className="btn btn-sm" onClick={() => void handleDeleteEntry(row.id)}>
                      Delete
                    </button>
                  ) : (
                    <span className="subtle">-</span>
                  ),
              },
            ]}
            rows={entries}
            rowKey={(row) => row.row_key || `${row.entry_kind || 'manual'}-${row.id}`}
            caption="Most recent manual entries first"
          />
        )}
      </Card>
    </div>
  );
}
