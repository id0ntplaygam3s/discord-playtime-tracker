import { useLocation, useNavigate } from 'react-router-dom';

interface ViewToggleProps {
  listPath: string;
  chartPath: string;
}

/**
 * List / Chart segmented switch. Both views keep their own route so deep
 * links and the top bar keep working; this is just a shortcut between them.
 */
export default function ViewToggle({ listPath, chartPath }: ViewToggleProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const onChart = pathname === chartPath;

  return (
    <div className="seg-toggle" role="group" aria-label="View mode">
      <button
        type="button"
        className={onChart ? '' : 'is-active'}
        aria-pressed={!onChart}
        onClick={() => navigate(listPath)}
      >
        List
      </button>
      <button
        type="button"
        className={onChart ? 'is-active' : ''}
        aria-pressed={onChart}
        onClick={() => navigate(chartPath)}
      >
        Chart
      </button>
    </div>
  );
}