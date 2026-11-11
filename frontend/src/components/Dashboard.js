import React, { useState, useEffect, useCallback, useRef } from "react";
import JobCard from "./JobCard";
import RefreshControls from "./RefreshControls";

function Dashboard() {
  const [jobs, setJobs] = useState([]);
  const [activeTab, setActiveTab] = useState("prod");
  const [showFailedOnly, setShowFailedOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [collapsedProjects, setCollapsedProjects] = useState({});
  const intervalRef = useRef(null);

  const groupedJobs = useCallback((jobList) => {
    return Object.entries(
      jobList.reduce((groups, job) => {
        const key = job.project_id;
        if (!groups[key]) groups[key] = [];
        groups[key].push(job);
        return groups;
      }, {})
    );
  }, []);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/jobs/status");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setJobs(data);
      setLastRefreshed(Date.now());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  // Auto-refresh interval
  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(fetchJobs, 300000);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [autoRefresh, fetchJobs]);

  // Force re-render every 10s to update "time ago" labels
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 10000);
    return () => clearInterval(timer);
  }, []);

  const prodJobs = jobs.filter(
    (job) => String(job.environment || "prod").toLowerCase() === "prod"
  );
  const devJobs = jobs.filter(
    (job) => String(job.environment || "prod").toLowerCase() === "dev"
  );
  const isFailingJob = (job) =>
    job.status === "Failed" || String(job.status || "").startsWith("Error:");
  const isPassingJob = (job) => job.status === "Succeeded";
  const prodFailCount = prodJobs.filter(isFailingJob).length;

  useEffect(() => {
    document.title = prodFailCount > 0
      ? `(${prodFailCount}) Cloud Run Job Monitor`
      : "Cloud Run Job Monitor";
  }, [prodFailCount]);

  const devFailCount = devJobs.filter(isFailingJob).length;
  const prodPassCount = prodJobs.filter(isPassingJob).length;
  const devPassCount = devJobs.filter(isPassingJob).length;
  const tabJobs = activeTab === "prod" ? prodJobs : devJobs;
  const filteredTabJobs = showFailedOnly ? tabJobs.filter(isFailingJob) : tabJobs;
  const projectCounts = Object.fromEntries(
    groupedJobs(tabJobs).map(([projectId, projectJobs]) => [
      projectId,
      {
        succeeded: projectJobs.filter(isPassingJob).length,
        running: projectJobs.filter((job) => job.status === "Running").length,
        failed: projectJobs.filter(isFailingJob).length,
      },
    ])
  );

  return (
    <div>
      <RefreshControls
        onRefresh={fetchJobs}
        loading={loading}
        autoRefresh={autoRefresh}
        setAutoRefresh={setAutoRefresh}
        lastRefreshed={lastRefreshed}
      />

      {error && (
        <div className="mb-4 rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          Error fetching jobs: {error}
        </div>
      )}

      <div className="mb-4 border-b border-gray-200">
        <nav className="-mb-px flex gap-6" aria-label="Environment tabs">
          <button
            type="button"
            onClick={() => setActiveTab("prod")}
            className={`border-b-2 px-1 py-2 text-sm font-medium transition-colors ${
              activeTab === "prod"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            prod
            <span className="ml-2 inline-flex items-center gap-1">
              <span
                className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800"
                title={`${prodPassCount} passing job${prodPassCount !== 1 ? "s" : ""}`}
                aria-label={`${prodPassCount} passing job${prodPassCount !== 1 ? "s" : ""} in prod`}
              >
                {prodPassCount}
              </span>
              <span
                className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800"
                title={`${prodFailCount} failing job${prodFailCount !== 1 ? "s" : ""}`}
                aria-label={`${prodFailCount} failing job${prodFailCount !== 1 ? "s" : ""} in prod`}
              >
                {prodFailCount}
              </span>
            </span>
            <span className="ml-2 text-xs text-gray-500">({prodJobs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("dev")}
            className={`border-b-2 px-1 py-2 text-sm font-medium transition-colors ${
              activeTab === "dev"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            dev
            <span className="ml-2 inline-flex items-center gap-1">
              <span
                className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800"
                title={`${devPassCount} passing job${devPassCount !== 1 ? "s" : ""}`}
                aria-label={`${devPassCount} passing job${devPassCount !== 1 ? "s" : ""} in dev`}
              >
                {devPassCount}
              </span>
              <span
                className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800"
                title={`${devFailCount} failing job${devFailCount !== 1 ? "s" : ""}`}
                aria-label={`${devFailCount} failing job${devFailCount !== 1 ? "s" : ""} in dev`}
              >
                {devFailCount}
              </span>
            </span>
            <span className="ml-2 text-xs text-gray-500">({devJobs.length})</span>
          </button>
        </nav>
      </div>

      <div className="mb-4">
        <button
          type="button"
          onClick={() => setShowFailedOnly((prev) => !prev)}
          className={`inline-flex items-center rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
            showFailedOnly
              ? "border-red-300 bg-red-50 text-red-700 hover:bg-red-100"
              : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
          }`}
          aria-pressed={showFailedOnly}
        >
          {showFailedOnly ? "Showing Failed Only" : "Show Failed Only"}
        </button>
      </div>

      {!loading && filteredTabJobs.length === 0 && !error && (
        <div className="text-center py-12 text-gray-500">
          <p className="text-lg">
            {showFailedOnly
              ? `No failed jobs found for ${activeTab}`
              : `No jobs found for ${activeTab}`}
          </p>
          <p className="text-sm mt-1">
            Check your config.yaml and ensure your GCP credentials are valid.
          </p>
        </div>
      )}

      {groupedJobs(filteredTabJobs).map(([projectId, projectJobs]) => (
        <details
          key={projectId}
          className="mb-8"
          open={showFailedOnly || !collapsedProjects[projectId]}
          onToggle={(event) => {
            if (showFailedOnly) {
              event.currentTarget.open = true;
              return;
            }
            const collapsed = !event.currentTarget.open;
            setCollapsedProjects((previous) =>
              Boolean(previous[projectId]) === collapsed
                ? previous
                : { ...previous, [projectId]: collapsed }
            );
          }}
        >
          <summary className="cursor-pointer break-words text-lg font-semibold text-gray-800 mb-3 border-b border-gray-200 pb-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
            <h2 className="inline">
              {projectId}
              <span className="ml-2 inline-flex items-center gap-1 align-middle text-sm font-normal">
                <span
                  className="inline-flex min-w-6 justify-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800"
                  title={`${projectCounts[projectId].succeeded} successful jobs`}
                  aria-label={`${projectCounts[projectId].succeeded} successful jobs`}
                >
                  {projectCounts[projectId].succeeded}
                </span>
                <span className="text-gray-400" aria-hidden="true">/</span>
                <span
                  className="inline-flex min-w-6 justify-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800"
                  title={`${projectCounts[projectId].running} running jobs`}
                  aria-label={`${projectCounts[projectId].running} running jobs`}
                >
                  {projectCounts[projectId].running}
                </span>
                <span className="text-gray-400" aria-hidden="true">/</span>
                <span
                  className="inline-flex min-w-6 justify-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800"
                  title={`${projectCounts[projectId].failed} failing jobs`}
                  aria-label={`${projectCounts[projectId].failed} failing jobs`}
                >
                  {projectCounts[projectId].failed}
                </span>
              </span>
            </h2>
          </summary>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
            {projectJobs.map((job, idx) => (
              <JobCard key={`${job.project_id}-${job.job_name}-${idx}`} job={job} />
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

export default Dashboard;
