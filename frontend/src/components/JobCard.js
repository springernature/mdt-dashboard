import React from "react";
import { timeAgo } from "../utils/timeAgo";

const STATUS_STYLES = {
  Succeeded: "border-green-500 bg-green-500",
  Failed: "border-red-500 bg-red-500",
  Running: "border-blue-500 bg-blue-500",
};

const STATUS_BADGE = {
  Succeeded: "bg-green-100 text-green-800",
  Failed: "bg-red-100 text-red-800",
  Running: "bg-blue-100 text-blue-800",
};

function getLogsUrl(job) {
  if (!job.execution_id || !job.region) return null;
  return `https://console.cloud.google.com/run/jobs/details/${job.region}/${job.job_name}/executions?project=${job.project_id}`;
}

function JobCard({ job }) {
  const borderStyle =
    STATUS_STYLES[job.status] || "border-gray-300 bg-white";
  const badgeStyle =
    STATUS_BADGE[job.status] || "bg-gray-100 text-gray-800";
  const logsUrl = getLogsUrl(job);

  return (
    <div
      className={`rounded-lg border-l-4 p-4 shadow-sm ${borderStyle}`}
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-gray-900 break-words">
            {job.job_name}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">{job.project_id}</p>
        </div>
        <span
          className={`ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${badgeStyle}`}
        >
          {job.status}
        </span>
      </div>

      <div className="mt-3 space-y-1 text-xs text-gray-600">
        <div className="flex justify-between">
          <span>Started</span>
          <span className="font-medium">{timeAgo(job.start_time)}</span>
        </div>
        {job.duration && (
          <div className="flex justify-between">
            <span>Duration</span>
            <span className="font-medium">{job.duration}</span>
          </div>
        )}
      </div>

      {logsUrl && (
        <a
          href={logsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center rounded bg-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-300 transition-colors"
        >
          View Logs &rarr;
        </a>
      )}
    </div>
  );
}

export default JobCard;
