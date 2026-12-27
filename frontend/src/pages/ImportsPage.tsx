import { useEffect, useState } from 'react';
import { csvImport, csvPreview, listUsers, steamImport, steamPreview } from '../api/adminApi';
import Card from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import { formatDuration } from '../utils/time';

type OptionRow = {
  id: number;
  display_name: string;
};

type CsvRow = Record<string, unknown> & {
  row_number?: number;
  message?: string;
  discord_user?: string;
  game?: string;
  hours?: number;
  minutes?: number;
};

interface SteamPreviewGame {
  appid: number;
  name: string;
  playtime_minutes: number;
}

interface SteamPreviewResponse {
  steam_id: string;
  profile_label: string;
  total_games: number;
  games: SteamPreviewGame[];
}

export default function ImportsPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [previewRows, setPreviewRows] = useState<CsvRow[]>([]);
  const [invalidRows, setInvalidRows] = useState<CsvRow[]>([]);
  const [csvImportMode, setCsvImportMode] = useState<'add' | 'overwrite'>('add');
  const [users, setUsers] = useState<OptionRow[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<number>(0);
  const [steamProfile, setSteamProfile] = useState('');
  const [steamPreviewData, setSteamPreviewData] = useState<SteamPreviewResponse | null>(null);
  const [replacePreviousSteam, setReplacePreviousSteam] = useState(false);
  const [steamMaxGames, setSteamMaxGames] = useState<number>(200);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<'csv' | 'steam' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    void (async () => {
      try {
        const rows = await listUsers(guildId);
        setUsers((rows as OptionRow[]) || []);
      } catch {
        setUsers([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [guildId]);

  const handlePreview = async (file: File) => {
    setMessage(null);
    setError(null);
    try {
      const data = await csvPreview(file);
      setPreviewRows(data.valid_rows || []);
      setInvalidRows(data.invalid_rows || []);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Preview failed');
    }
  };

  const handleImport = async () => {
    setMessage(null);
    setError(null);
    setBusyAction('csv');
    try {
      const result = await csvImport({
        guild_id: guildId,
        all_or_nothing: true,
        import_mode: csvImportMode,
        rows: previewRows,
      });
      setMessage(`Imported ${result.imported} rows.`);
      setPreviewRows([]);
      setInvalidRows([]);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Import failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSteamPreview = async () => {
    setMessage(null);
    setError(null);
    const profile = steamProfile.trim();
    if (!selectedUserId || !profile) {
      setError('Select a user and enter a Steam profile first');
      return;
    }
    setBusyAction('steam');
    try {
      const data = await steamPreview({
        guild_id: guildId,
        user_id: selectedUserId,
        steam_profile: profile,
      });
      setSteamPreviewData(data);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Steam preview failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSteamImport = async () => {
    setMessage(null);
    setError(null);
    const profile = steamProfile.trim();
    // Re-check at import time: the preview may be stale (profile edited
    // after previewing) and button clicks bypass native min/max input
    // validation.
    if (!selectedUserId || !profile) {
      setError('Select a user and enter a Steam profile first');
      return;
    }
    if (!Number.isInteger(steamMaxGames) || steamMaxGames < 1 || steamMaxGames > 500) {
      setError('Max games must be a whole number between 1 and 500');
      return;
    }
    setBusyAction('steam');
    try {
      const result = await steamImport({
        guild_id: guildId,
        user_id: selectedUserId,
        steam_profile: profile,
        replace_previous: replacePreviousSteam,
        max_games: steamMaxGames,
      });
      setMessage(`Steam import complete: imported ${result.imported}, replaced ${result.replaced}.`);
      setSteamPreviewData(null);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Steam import failed');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="page-grid">
      <PageHeader title="Imports" subtitle="Dry-run CSV previews and Steam profile imports into manual records." />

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

      <Card
        title={
          <InfoTip text="Upload a CSV of playtime rows; picking the file previews it, and Import commits the valid rows as manual entries.">
            CSV import
          </InfoTip>
        }
        description="Dry-run preview first, then commit in all-or-nothing mode."
        actions={
          <label className="inline-check">
            Import mode
            <InfoTip
              label="About CSV import mode"
              text="Add: CSV hours stack on top of each member's existing manual totals. Overwrite: the CSV values replace them, so re-importing a corrected file fixes the totals instead of doubling them."
            />
            <select
              id="csv-import-mode"
              value={csvImportMode}
              onChange={(e) => setCsvImportMode(e.target.value as 'add' | 'overwrite')}
            >
              <option value="add">Add CSV hours to existing totals</option>
              <option value="overwrite">Overwrite total hours with CSV values</option>
            </select>
          </label>
        }
      >
        <div className="form-row">
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label="CSV file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handlePreview(file);
            }}
          />
          {previewRows.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleImport()}
              disabled={busyAction !== null || invalidRows.length > 0}
            >
              {busyAction === 'csv' ? 'Importing…' : `Import ${previewRows.length} valid rows`}
            </button>
          )}
        </div>
      </Card>

      {previewRows.length > 0 || invalidRows.length > 0 ? (
        <Card
          title={
            <InfoTip text="Dry-run of the CSV: valid rows become manual entries when you import; invalid rows are listed with the reason and skipped.">
              Preview
            </InfoTip>
          }
          description={`${previewRows.length} valid · ${invalidRows.length} invalid.`}
        >
          <DataTable<CsvRow>
            columns={[
              { key: 'discord_user', header: 'User', render: (row) => row.discord_user || String(row.discord_user_id ?? '-') },
              { key: 'game', header: 'Game' },
              { key: 'hours', header: 'Hours', align: 'right' },
              { key: 'minutes', header: 'Minutes', align: 'right' },
              { key: 'source', header: 'Source' },
            ]}
            rows={previewRows.slice(0, 25)}
            rowKey={(row) => String(row.row_number ?? `${String(row.discord_user)}|${String(row.game)}`)}
            emptyMessage="No valid rows."
            caption="First preview rows"
          />
          {previewRows.length > 25 && <div className="subtle mt-sm">+ {previewRows.length - 25} more</div>}
          {invalidRows.length > 0 && (
            <ul className="mt-md">
              {invalidRows.map((row, idx) => (
                <li key={idx} className="subtle">
                  Row {row.row_number}: {row.message}
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      <Card
        title={
          <InfoTip text="Pulls a member's public Steam playtime into manual records; the preview lists the games found before you import.">
            Steam profile import
          </InfoTip>
        }
        description="Import historical playtime from a Steam profile into manual imported records."
      >
        <div className="form-grid-3">
          <div className="form-field">
            <label htmlFor="steam-user">Discord user</label>
            <select
              id="steam-user"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(Number(e.target.value))}
              disabled={loading}
            >
              <option value={0}>Select Discord user</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.display_name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="steam-profile">Steam vanity/profile URL or SteamID64</label>
            <input
              id="steam-profile"
              placeholder="Steam vanity/profile URL or SteamID64"
              value={steamProfile}
              onChange={(e) => setSteamProfile(e.target.value)}
            />
          </div>
          <div className="form-field justify-end">
            <button
              type="button"
              className="btn"
              onClick={() => void handleSteamPreview()}
              disabled={!selectedUserId || !steamProfile.trim() || busyAction !== null}
            >
              {busyAction === 'steam' ? 'Working…' : 'Preview Steam games'}
            </button>
          </div>
        </div>

        <div className="form-grid-3 mt-sm">
          <label className="inline-check">
            <input
              type="checkbox"
              checked={replacePreviousSteam}
              onChange={(e) => setReplacePreviousSteam(e.target.checked)}
            />
            Replace previous Steam imports for this Steam profile
            <InfoTip
              edge
              label="About replacing Steam imports"
              text="On: records from an earlier import of the same Steam profile are removed first, so re-importing after the member played more updates history instead of counting it twice. Off: new records are simply added."
            />
          </label>
          <div className="form-field">
            <label htmlFor="steam-max-games">Max games</label>
            <input
              id="steam-max-games"
              type="number"
              min={1}
              max={500}
              value={Number.isNaN(steamMaxGames) ? '' : steamMaxGames}
              onChange={(e) => setSteamMaxGames(e.target.valueAsNumber)}
              placeholder="Max games"
            />
          </div>
          <div className="form-field justify-end">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleSteamImport()}
              disabled={!steamPreviewData || busyAction !== null}
            >
              {busyAction === 'steam' ? 'Working…' : 'Import from Steam'}
            </button>
          </div>
        </div>

        {steamPreviewData && (
          <div className="mt-md">
            <div className="subtle">
              Steam ID: {steamPreviewData.steam_id} • Games with playtime: {steamPreviewData.total_games}
            </div>
            <DataTable<SteamPreviewGame>
              columns={[
                { key: 'name', header: 'Game' },
                { key: 'appid', header: 'App ID', align: 'right' },
                {
                  key: 'playtime',
                  header: 'Playtime',
                  align: 'right',
                  render: (row) => (
                    <span title={`${row.playtime_minutes} minutes`}>{formatDuration(row.playtime_minutes * 60)}</span>
                  ),
                },
              ]}
              rows={steamPreviewData.games.slice(0, 25)}
              rowKey={(row) => String(row.appid)}
              emptyMessage="No Steam games found."
              caption="First preview rows"
            />
            {steamPreviewData.games.length > 25 && (
              <div className="subtle mt-sm">
                + {steamPreviewData.games.length - 25} more
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
