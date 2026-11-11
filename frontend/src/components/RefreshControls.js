import React from "react";

function RefreshControls({ onRefresh, loading, autoRefresh, setAutoRefresh, lastRefreshed }) {
  const secondsAgo = lastRefreshed
    ? Math.floor((Date.now() - lastRefreshed) / 1000)
    : null;

  return (
    <div className="flex flex-wrap items-center gap-4 mb-6">
      <button
        onClick={onRefresh}
        disabled={loading}
        className="inline-flex items-center rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
      >
        {loading ? (
          <>
            <svg
              className="animate-spin -ml-0.5 mr-2 h-4 w-4 text-white"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            Refreshing...
          </>
        ) : (
          "Refresh"
        )}
      </button>

      <label className="inline-flex items-center cursor-pointer">
        <input
          type="checkbox"
          checked={autoRefresh}
          onChange={(e) => setAutoRefresh(e.target.checked)}
          className="sr-only peer"
        />
        <div className="relative w-9 h-5 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
        <span className="ml-2 text-sm text-gray-700">
          Auto-refresh (5m)
        </span>
      </label>

      {secondsAgo !== null && (
        <span className="text-xs text-gray-500">
          Last refreshed: {secondsAgo}s ago
        </span>
      )}
    </div>
  );
}

export default RefreshControls;
