import json
import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from google.cloud.run_v2 import JobsClient, ExecutionsClient
from google.cloud.run_v2.types import Execution
from google.oauth2 import service_account
import google.auth
from google.auth.transport.requests import AuthorizedSession, Request

from config import load_config

# In-memory cache
_cache: dict = {"data": None, "timestamp": 0}
CACHE_TTL = 60  # seconds


def _get_credentials():
    key_json = os.environ.get("GCP_SERVICE_ACCOUNT_KEY")
    if key_json:
        credentials = service_account.Credentials.from_service_account_info(json.loads(key_json))
    else:
        credentials, _ = google.auth.default()
    return credentials


def get_auth_identity() -> dict:
    try:
        credentials = _get_credentials()
        email = getattr(credentials, "service_account_email", None)
        if email == "default":
            credentials.refresh(Request())
            email = getattr(credentials, "service_account_email", None)
        if not email or email == "default":
            email = getattr(credentials, "account", None)
        if not email:
            with AuthorizedSession(credentials) as session:
                response = session.get(
                    "https://www.googleapis.com/oauth2/v2/userinfo", timeout=5
                )
                response.raise_for_status()
                email = response.json().get("email")
        if not isinstance(email, str) or "@" not in email:
            return {"email": None, "status": "unknown"}
        return {"email": email, "status": "available"}
    except Exception:
        return {"email": None, "status": "unavailable"}


def _get_clients():
    credentials = _get_credentials()
    jobs_client = JobsClient(credentials=credentials)
    executions_client = ExecutionsClient(credentials=credentials)
    return jobs_client, executions_client


def _parse_execution(execution: Execution, project_id: str, region: str, environment: str = "prod") -> dict:
    """Extract relevant fields from an Execution resource."""
    # Determine status from conditions
    status = "Unknown"
    if execution.conditions:
        for condition in execution.conditions:
            if condition.type_ == "Completed":
                if condition.state.name == "CONDITION_SUCCEEDED":
                    status = "Succeeded"
                elif condition.state.name == "CONDITION_FAILED":
                    status = "Failed"
                elif condition.state.name == "CONDITION_PENDING":
                    status = "Running"
                break
        # If no Completed condition found, check if it's still running
        if status == "Unknown" and execution.running_count > 0:
            status = "Running"

    # Calculate duration
    duration = None
    if execution.start_time and execution.completion_time:
        delta = execution.completion_time - execution.start_time
        duration = str(delta)
    elif execution.start_time:
        delta = None
        duration = "In progress"

    # Extract short execution ID from the full resource name
    # Format: projects/{project}/locations/{location}/jobs/{job}/executions/{execution_id}
    execution_id = execution.name.split("/")[-1] if execution.name else None
    job_name_full = "/".join(execution.name.split("/")[:-2]) if execution.name else ""
    job_short_name = job_name_full.split("/")[-1] if job_name_full else "unknown"

    start_time_iso = execution.start_time.isoformat() if execution.start_time else None

    return {
        "job_name": job_short_name,
        "project_id": project_id,
        "region": region,
        "environment": environment,
        "status": status,
        "start_time": start_time_iso,
        "duration": duration,
        "execution_id": execution_id,
    }


def _fetch_latest_execution(executions_client, job_full_name, project_id, region, environment="prod"):
    """Fetch the latest execution for a single job (runs in thread pool)."""
    try:
        executions = executions_client.list_executions(
            parent=job_full_name,
        )
        latest = next(iter(executions), None)
        if latest:
            return _parse_execution(latest, project_id, region, environment)
        else:
            short_name = job_full_name.split("/")[-1]
            return {
                "job_name": short_name,
                "project_id": project_id,
                "region": region,
                "environment": environment,
                "status": "No Executions",
                "start_time": None,
                "duration": None,
                "execution_id": None,
            }
    except Exception as e:
        short_name = job_full_name.split("/")[-1]
        return {
            "job_name": short_name,
            "project_id": project_id,
            "region": region,
            "environment": environment,
            "status": f"Error: {str(e)[:100]}",
            "start_time": None,
            "duration": None,
            "execution_id": None,
        }


def _fetch_job_statuses() -> list[dict]:
    """Fetch latest execution status for all configured jobs in parallel."""
    config = load_config()
    jobs_client, executions_client = _get_clients()

    def iter_project_targets(cfg: dict):
        """Yield (project_id, region, jobs, environment) from all supported config formats."""
        has_env_sections = "prod_projects" in cfg or "dev_projects" in cfg

        # Preferred format:
        # prod_projects/dev_projects: [{id, region, jobs: [...]}, ...]
        if has_env_sections:
            for environment in ("prod", "dev"):
                section = cfg.get(f"{environment}_projects", [])
                if not isinstance(section, list):
                    continue

                for project in section:
                    # Allow simple project-id strings as a convenience.
                    if isinstance(project, str):
                        yield project, "us-central1", ["*"], environment
                        continue

                    if not isinstance(project, dict) or "id" not in project:
                        continue

                    project_id = project["id"]
                    region = project.get("region", "us-central1")
                    jobs = project.get("jobs", ["*"])
                    if not isinstance(jobs, list):
                        jobs = ["*"]

                    yield project_id, region, jobs, environment
            return

        # Legacy format:
        # projects: [{id, region, jobs: [...]}, ...]
        # projects: [{id, region, jobs: {prod: [...], dev: [...]}}]
        for project in cfg.get("projects", []):
            project_id = project["id"]
            region = project.get("region", "us-central1")
            jobs_cfg = project.get("jobs", [])

            if isinstance(jobs_cfg, dict):
                for environment, env_jobs in jobs_cfg.items():
                    if isinstance(env_jobs, list):
                        yield project_id, region, env_jobs, str(environment).lower()
            else:
                yield project_id, region, jobs_cfg, "prod"

    # Collect all job full names with their project metadata
    job_tasks = []
    failed_projects = []
    for project_id, region, env_jobs, environment in iter_project_targets(config):
        parent = f"projects/{project_id}/locations/{region}"

        try:
            if "*" in env_jobs:
                jobs_list = jobs_client.list_jobs(parent=parent)
                job_full_names = [job.name for job in jobs_list]
            else:
                job_full_names = [f"{parent}/jobs/{name}" for name in env_jobs]
        except Exception as e:
            failed_projects.append({
                "job_name": None,
                "project_id": project_id,
                "region": region,
                "environment": environment,
                "status": f"Error: {str(e)[:100]}",
                "start_time": None,
                "duration": None,
                "execution_id": None,
            })
            continue

        for job_full_name in job_full_names:
            job_tasks.append((job_full_name, project_id, region, environment))

    # Fetch all executions in parallel
    results = list(failed_projects)
    with ThreadPoolExecutor(max_workers=10) as executor:
        futures = {
            executor.submit(
                _fetch_latest_execution, executions_client, jfn, pid, reg, env
            ): jfn
            for jfn, pid, reg, env in job_tasks
        }
        for future in as_completed(futures):
            results.append(future.result())

    return results


def get_job_statuses() -> list[dict]:
    """Return cached job statuses, refreshing if cache has expired."""
    now = time.time()
    if _cache["data"] is None or (now - _cache["timestamp"]) > CACHE_TTL:
        _cache["data"] = _fetch_job_statuses()
        _cache["timestamp"] = now
    return _cache["data"]


def invalidate_cache():
    """Force cache invalidation on next request."""
    _cache["data"] = None
    _cache["timestamp"] = 0
