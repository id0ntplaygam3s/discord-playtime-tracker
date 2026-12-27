import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  deleteGame,
  getGamesAdminCatalog,
  getMergeSuggestions,
  ignoreMergeSuggestion,
  mergeGames,
  renameGame,
  setGameVisibility,
  unmergeGame,
} from '../api/adminApi';
import { AdminGameCatalogRow, MergeSuggestionRow } from '../types';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import DataTable from '../components/ui/DataTable';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import { SearchInput } from '../components/SearchInput';
import { ErrorState } from '../components/ui/StateViews';

export default function GamesAdminPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [games, setGames] = useState<AdminGameCatalogRow[]>([]);
  const [suggestions, setSuggestions] = useState<MergeSuggestionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [showHidden, setShowHidden] = useState(true);

  const [renameGameId, setRenameGameId] = useState<number>(0);
  const [renameTitle, setRenameTitle] = useState('');

  const [mergeSourceId, setMergeSourceId] = useState<number>(0);
  const [mergeTargetId, setMergeTargetId] = useState<number>(0);
  const [mergeReason, setMergeReason] = useState('Merged duplicate game identity');

  const [unmergeGameId, setUnmergeGameId] = useState<number>(0);
  const [unmergeReason, setUnmergeReason] = useState('Restore game identity');

  const [pendingDeleteGame, setPendingDeleteGame] = useState<AdminGameCatalogRow | null>(null);
  const [deletingGame, setDeletingGame] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalog, mergeSuggestions] = await Promise.all([
        getGamesAdminCatalog(guildId, showHidden),
        getMergeSuggestions(200),
      ]);
      const nextGames = Array.isArray(catalog) ? catalog : [];
      const nextSuggestions = Array.isArray(mergeSuggestions) ? mergeSuggestions : [];
      setGames(nextGames);
      setSuggestions(nextSuggestions);

      if (!renameGameId && nextGames.length > 0) {
        setRenameGameId(nextGames[0].id);
        setRenameTitle(nextGames[0].display_name);
      }

      const mergeCandidates = nextGames.filter((g) => !g.is_hidden);
      if (!mergeSourceId && mergeCandidates.length > 0) {
        setMergeSourceId(mergeCandidates[0].id);
      }
      if (!mergeTargetId && mergeCandidates.length > 1) {
        setMergeTargetId(mergeCandidates[1].id);
      }

      const mergedCandidates = nextGames.filter((g) => Boolean(g.canonical_game_id));
      if (!unmergeGameId && mergedCandidates.length > 0) {
        setUnmergeGameId(mergedCandidates[0].id);
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load games admin data');
      setGames([]);
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [guildId, showHidden]);

  const filteredGames = useMemo(() => {
    const token = search.trim().toLowerCase();
    if (!token) return games;
    return games.filter((g) => {
      const canonical = (g.canonical_game_name || '').toLowerCase();
      return (
        g.display_name.toLowerCase().includes(token) ||
        g.normalized_name.toLowerCase().includes(token) ||
        canonical.includes(token)
      );
    });
  }, [games, search]);

  const visibleGames = useMemo(() => games.filter((g) => !g.is_hidden), [games]);
  const mergedGames = useMemo(() => games.filter((g) => Boolean(g.canonical_game_id)), [games]);

  const handleRename = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    if (!renameGameId || !renameTitle.trim()) {
      setError('Choose a game and provide a new title');
      return;
    }
    // Mirrors the String(255) display_name column; the backend rejects
    // oversized titles too, but fail locally first.
    if (renameTitle.trim().length > 255) {
      setError('New title must be 255 characters or fewer');
      return;
    }
    try {
      await renameGame(guildId, renameGameId, renameTitle.trim());
      setMessage('Game renamed');
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to rename game');
    }
  };

  const handleMerge = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    if (!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId) {
      setError('Select different source and target games');
      return;
    }
    try {
      await mergeGames(guildId, mergeSourceId, mergeTargetId, mergeReason.trim() || 'Merged duplicate game identity');
      setMessage('Games merged');
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to merge games');
    }
  };

  const handleUnmerge = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    if (!unmergeGameId) {
      setError('Select a merged game to unmerge');
      return;
    }
    try {
      await unmergeGame(guildId, unmergeGameId, unmergeReason.trim() || 'Restore game identity');
      setMessage('Game unmerged');
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to unmerge game');
    }
  };

  const acceptSuggestion = async (row: MergeSuggestionRow) => {
    setMessage(null);
    setError(null);
    try {
      await mergeGames(guildId, row.source_game_id, row.target_game_id, `Suggestion accepted (${row.confidence})`);
      setMessage(`Suggestion merged: ${row.source_name} -> ${row.target_name}`);
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to accept suggestion');
    }
  };

  const dismissSuggestion = async (row: MergeSuggestionRow) => {
    setMessage(null);
    setError(null);
    try {
      await ignoreMergeSuggestion(guildId, row.source_game_id, row.target_game_id);
      setMessage(`Suggestion ignored: ${row.source_name} -> ${row.target_name}`);
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to ignore suggestion');
    }
  };

  const toggleVisibility = async (row: AdminGameCatalogRow) => {
    setMessage(null);
    setError(null);
    try {
      await setGameVisibility(
        guildId,
        row.id,
        !row.is_hidden,
        row.is_hidden ? 'Unhidden from Games Admin catalog' : 'Hidden from Games Admin catalog'
      );
      setMessage(row.is_hidden ? `Game unhidden: ${row.display_name}` : `Game hidden: ${row.display_name}`);
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to update game visibility');
    }
  };

  const confirmDeleteGame = async () => {
    if (!pendingDeleteGame) return;
    setDeletingGame(true);
    try {
      await deleteGame(guildId, pendingDeleteGame.id);
      setMessage(`Game deleted: ${pendingDeleteGame.display_name}`);
      setPendingDeleteGame(null);
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to delete game');
      setPendingDeleteGame(null);
    } finally {
      setDeletingGame(false);
    }
  };

  if (loading && games.length === 0 && !error) {
    return (
      <div className="page-grid">
        <PageHeader title="Games Admin" subtitle="Loading…" />
        <div className="skeleton-card" />
      </div>
    );
  }

  if (error && games.length === 0) {
    return (
      <div className="page-grid">
        <PageHeader title="Games Admin" />
        <ErrorState message={error} onRetry={() => void loadAll()} />
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader
        title="Games Admin"
        subtitle="Rename games, merge duplicate identities, unmerge when needed, delete untracked titles, and review merge suggestions."
        actions={
          <div className="dashboard-toolbar">
            <label className="inline-check">
              <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
              Show merged/hidden records
              <InfoTip
                label="About hidden and merged records"
                text="Merged games and hidden records drop out of normal lists but keep their playtime, pointing at the canonical game. Turn this on to review or restore them."
              />
            </label>
            <SearchInput value={search} onChange={setSearch} placeholder="Search games" ariaLabel="Search games" />
            <button type="button" className="btn" onClick={() => void loadAll()}>
              Refresh
            </button>
          </div>
        }
      />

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
        <form className="card" onSubmit={handleRename}>
          <div className="card-head">
            <div className="card-head-main">
              <h2 className="card-title">
                <InfoTip text="Changes a game record's display name; its history keeps counting under the new name.">
                  Rename game
                </InfoTip>
              </h2>
              <div className="card-desc">Changes the display name shown everywhere.</div>
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="rename-game">Game</label>
            <select
              id="rename-game"
              value={renameGameId}
              onChange={(e) => {
                const id = Number(e.target.value);
                setRenameGameId(id);
                const found = games.find((g) => g.id === id);
                if (found) setRenameTitle(found.display_name);
              }}
            >
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  #{g.id} {g.display_name}
                  {g.is_hidden ? ' (hidden)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field mt-sm">
            <label htmlFor="rename-title">New game title</label>
            <input id="rename-title" value={renameTitle} onChange={(e) => setRenameTitle(e.target.value)} placeholder="New game title" />
          </div>
          <button type="submit" className="btn btn-primary mt-sm">
            Apply rename
          </button>
        </form>

        <form className="card" onSubmit={handleMerge}>
          <div className="card-head">
            <div className="card-head-main">
              <h2 className="card-title">
                <InfoTip text="Folds one game record into another; both histories show under the target's name. Unmerge splits them back out.">
                  Merge games
                </InfoTip>
              </h2>
              <div className="card-desc">
                Source becomes hidden and points to target as canonical. Historical records are not rewritten.
              </div>
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="merge-source">Source</label>
            <select id="merge-source" value={mergeSourceId} onChange={(e) => setMergeSourceId(Number(e.target.value))}>
              {visibleGames.map((g) => (
                <option key={g.id} value={g.id}>
                  #{g.id} {g.display_name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field mt-sm">
            <label htmlFor="merge-target">Target</label>
            <select id="merge-target" value={mergeTargetId} onChange={(e) => setMergeTargetId(Number(e.target.value))}>
              {visibleGames.map((g) => (
                <option key={g.id} value={g.id}>
                  #{g.id} {g.display_name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field mt-sm">
            <label htmlFor="merge-reason">Reason</label>
            <input id="merge-reason" value={mergeReason} onChange={(e) => setMergeReason(e.target.value)} placeholder="Reason" />
          </div>
          <button type="submit" className="btn btn-primary mt-sm">
            Merge
          </button>
        </form>

        <form className="card" onSubmit={handleUnmerge}>
          <div className="card-head">
            <div className="card-head-main">
              <h2 className="card-title">
                <InfoTip text="Splits a merged game back out; its playtime returns to its own record under its own name.">
                  Unmerge game
                </InfoTip>
              </h2>
              <div className="card-desc">Restores a merged game as its own identity.</div>
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="unmerge-game">Merged game</label>
            <select id="unmerge-game" value={unmergeGameId} onChange={(e) => setUnmergeGameId(Number(e.target.value))}>
              {mergedGames.length === 0 && <option value={0}>No merged games found</option>}
              {mergedGames.map((g) => (
                <option key={g.id} value={g.id}>
                  #{g.id} {g.display_name} -&gt; #{g.canonical_game_id} {g.canonical_game_name || 'Unknown'}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field mt-sm">
            <label htmlFor="unmerge-reason">Reason</label>
            <input id="unmerge-reason" value={unmergeReason} onChange={(e) => setUnmergeReason(e.target.value)} placeholder="Reason" />
          </div>
          <button type="submit" className="btn btn-primary mt-sm" disabled={!unmergeGameId}>
            Unmerge
          </button>
        </form>
      </section>

      <Card
        title={
          <InfoTip text="Name-matching pairs that look like duplicates; the confidence column is a hint, not a verdict.">
            Merge suggestions
          </InfoTip>
        }
        description={`${suggestions.length} suggestions.`}
      >
        <DataTable<MergeSuggestionRow>
          columns={[
            {
              key: 'source',
              header: 'Source',
              render: (row) => `#${row.source_game_id} ${row.source_name}`,
            },
            {
              key: 'target',
              header: 'Target',
              render: (row) => `#${row.target_game_id} ${row.target_name}`,
            },
            { key: 'confidence', header: <InfoTip edge text="How strongly the two names look like duplicates (high/medium/low), from name matching. It is a suggestion, not a verdict — check before merging.">Confidence</InfoTip> },
            { key: 'reason', header: 'Reason' },
            {
              key: 'actions',
              header: 'Action',
              render: (row) => (
                <span className="row-actions">
                  <button type="button" className="btn btn-sm" onClick={() => void acceptSuggestion(row)}>
                    Merge
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => void dismissSuggestion(row)}>
                    Ignore
                  </button>
                </span>
              ),
            },
          ]}
          rows={suggestions}
          rowKey={(row) => `${row.source_game_id}-${row.target_game_id}`}
          emptyMessage="No suggestions at the moment."
          caption="Suggested game merges"
        />
      </Card>

      <Card
        title={<InfoTip text="Every game record in the guild, including hidden and merged ones.">Game catalog</InfoTip>}
        description={`Showing ${filteredGames.length} game records (${showHidden ? 'including hidden/merged' : 'visible only'}).`}
      >
        <DataTable<AdminGameCatalogRow>
          columns={[
            { key: 'id', header: 'ID', render: (row) => `#${row.id}` },
            { key: 'display_name', header: 'Display Name' },
            { key: 'status', header: 'Status', render: (row) => (row.is_hidden ? 'hidden/merged' : 'visible') },
            {
              key: 'canonical',
              header: <InfoTip edge text="The game this record was merged into. Its history keeps counting, but it shows up under the canonical game's name.">Canonical Target</InfoTip>,
              render: (row) => (row.canonical_game_id ? `#${row.canonical_game_id} ${row.canonical_game_name || ''}` : '-'),
            },
            {
              key: 'has_data',
              header: <InfoTip edge text="Whether this game has playtime records in the guild. A 'no' means hiding or merging it loses nothing visible.">Has Data</InfoTip>,
              render: (row) => (row.has_guild_data ? 'yes' : 'no'),
            },
            {
              key: 'actions',
              header: 'Action',
              render: (row) => (
                <span className="row-actions">
                  {row.canonical_game_id ? (
                    <span className="subtle">Use unmerge</span>
                  ) : (
                    <button type="button" className="btn btn-sm" onClick={() => void toggleVisibility(row)}>
                      {row.is_hidden ? 'Unhide' : 'Hide'}
                    </button>
                  )}
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => setPendingDeleteGame(row)}>
                    Delete
                  </button>
                </span>
              ),
            },
          ]}
          rows={filteredGames}
          rowKey={(row) => row.id}
          emptyMessage="No game records match your search."
          caption="All game records"
        />
      </Card>

      <ConfirmDialog
        open={pendingDeleteGame !== null}
        title={pendingDeleteGame ? `Delete ${pendingDeleteGame.display_name}?` : 'Delete game'}
        body="All tracked sessions, manual entries, adjustments and aliases for this game are removed. This cannot be undone."
        confirmLabel="Delete"
        danger
        busy={deletingGame}
        onConfirm={() => void confirmDeleteGame()}
        onCancel={() => setPendingDeleteGame(null)}
      />
    </div>
  );
}
