# Cloud Run Job Monitor

A React dashboard backed by FastAPI that reads the latest Cloud Run job execution status across configured GCP projects. A multi-stage Docker build bundles the frontend and backend into one image.

## Dashboard

- Separate prod and dev tabs, grouped by project.
- Collapsible sections with green success, blue running, and red failure counts. Counts include all jobs in the project, even when filtering.
- **Show Failed Only** includes failed executions and API errors, and keeps matching sections expanded. Turning it off restores the previous collapse state.
- Manual refresh and optional auto-refresh every five minutes.
- **Authenticated as** shows the backend's GCP identity when its email can be resolved, not the identity of the person viewing the dashboard. An unavailable email does not necessarily mean job queries cannot authenticate.

The dashboard shows the latest execution, not execution history. Jobs without executions and unknown statuses are not included in the three colored counts. Wildcard discovery failures appear as project-level error entries, not a complete inventory of that project's jobs.

## Local Setup

Requirements: Docker Desktop, Docker Compose, and the Google Cloud CLI. From the directory containing this README:

```bash
gcloud auth application-default login
docker compose up --build -d
```

Open <http://localhost:8080>. Compose maps host port `8080` to container port `8000`. All subsequent commands below run from this directory.

### Credentials

The backend selects credentials in this order:

1. `GCP_SERVICE_ACCOUNT_KEY`, if nonempty: the complete service-account key JSON, not a file path.
2. Google Application Default Credentials (ADC).

Local Compose mounts `${CLOUDSDK_CONFIG:-${HOME}/.config/gcloud}/application_default_credentials.json` read-only at `/app/gcp-adc.json` and sets `GOOGLE_APPLICATION_CREDENTIALS` to that container path. The host file must exist before starting Compose, even when using the key environment variable. A `gcloud auth login` alone does not configure ADC.

User ADC normally authenticates as your Google account. To use your team's monitor service account locally without a key, configure impersonated ADC instead (replace the placeholder with the email of the service account the deployed app uses):

```bash
gcloud auth application-default login \
  --impersonate-service-account=your-sa-name@your-gcp-project-id.iam.gserviceaccount.com
```

Your account needs permission to impersonate that service account, typically `roles/iam.serviceAccountTokenCreator` on it. The effective identity also needs permission to list Cloud Run jobs and executions in every monitored project. `roles/run.viewer` is sufficient for these read operations.

Never commit credential files or key JSON. Changing host ADC does not configure credentials for the deployed app.

### Container Commands

```bash
docker compose logs -f monitor
docker compose down
```

After frontend, backend, or Dockerfile changes, rebuild and recreate:

```bash
docker compose up --build -d
```

After changing Compose environment variables or credentials, recreate without rebuilding:

```bash
docker compose up -d --force-recreate
```

## Project Configuration

Edit [config.yaml](config.yaml). Project sections determine which dashboard tab receives the jobs; they do not change GCP environments or IAM.

```yaml
prod_projects:
  - id: my-gcp-project
    region: europe-west1
    jobs:
      - "*"

dev_projects:
  - id: my-gcp-dev-project
    region: europe-west4
    jobs:
      - specific-job
```

`"*"` discovers all jobs in the configured region. Explicit names query only those jobs. An omitted region defaults to `us-central1`; set it explicitly to match your deployment. With prod/dev sections, omitted `jobs` defaults to `["*"]`.

The legacy format remains supported and places jobs in prod by default:

```yaml
projects:
  - id: my-gcp-project
    region: europe-west1
    jobs:
      - "*"
```

Legacy entries can also use `jobs: {prod: [...], dev: [...]}`. If either `prod_projects` or `dev_projects` is present, the legacy `projects` section is ignored.

Locally, Compose bind-mounts the configuration at `/app/config.yaml`. The backend reads it when fetching fresh job statuses, so changes become visible after cache expiry or invalidation. For deployment, the Dockerfile copies the configuration into the image: rebuild and redeploy to change it. `CONFIG_PATH` can override the backend's default `/app/config.yaml` path if that file is supplied separately.

## Deploying as an Internal App

Halfpipe is the recommended deployment path to SNPaaS and supports zero-downtime deployments. This repository defines a Docker build followed by a Cloud Foundry deployment. It is separate from local Compose: deployed credentials come from the pipeline secret, not your device's ADC mount.

### Deployment Settings

The checked-in deployment files contain `your-*` placeholders. Replace them with your team's values before deploying. Each file's header comment lists the placeholders it uses.

| Setting | Placeholder | Where |
| --- | --- | --- |
| Halfpipe team | `your-team` | [.halfpipe.io.yml](.halfpipe.io.yml), [manifest.yml](manifest.yml), [opslevel.yml](opslevel.yml) |
| Pipeline name | `your-pipeline-name` | [.halfpipe.io.yml](.halfpipe.io.yml) |
| App path in the Git repo (watched path) | `your-app-dir` | [.halfpipe.io.yml](.halfpipe.io.yml) |
| Build image | `eu.gcr.io/halfpipe-io/your-team/your-image-name` | [.halfpipe.io.yml](.halfpipe.io.yml), [manifest.yml](manifest.yml) |
| CF app name / route | `your-app-name` / `your-app-name.springernature.app` | [manifest.yml](manifest.yml) |
| Ardoq EAID | `APPL-000` | [manifest.yml](manifest.yml), [opslevel.yml](opslevel.yml) |
| GCP secret (service-account key JSON, injected as `GCP_SERVICE_ACCOUNT_KEY`) | `((your-secret-map.your-gcp-sa-key))` | [.halfpipe.io.yml](.halfpipe.io.yml) |
| OpsLevel component name | `your-component-name` | [opslevel.yml](opslevel.yml) |
| Monitored GCP projects and jobs | `your-*-gcp-project-id`, `your-job-name-*` | [config.yaml](config.yaml), [opslevel.yml](opslevel.yml) |

Other settings: deployment to the Cloud Foundry API from `((cloudfoundry.api-snpaas))` in space `dev`, image tagged with the Git ref, `1` instance with `256M` memory.

The pipeline is defined in [.halfpipe.io.yml](.halfpipe.io.yml); Halfpipe generates the Concourse pipeline from it. Application settings live in [manifest.yml](manifest.yml).

## API and Refresh Behavior

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/jobs/status` | GET | Latest status for configured jobs, with a 60-second in-memory cache |
| `/api/cache/invalidate` | POST | Clears the cache; the next status request fetches fresh data |
| `/api/auth/identity` | GET | Backend account email and availability status; no tokens or keys |

Manual refresh sends another status request; it does **not** bypass the backend cache. The displayed last-refreshed time records the browser fetch time, not necessarily a fresh GCP query. To force a new fetch locally:

```bash
curl -X POST http://localhost:8080/api/cache/invalidate
curl http://localhost:8080/api/jobs/status
```


## Architecture

```text
Browser -> FastAPI on container port 8000
           |-- serves the built React frontend
           |-- resolves backend GCP credentials
           |-- reads config.yaml
           `-- queries Cloud Run jobs and executions
```

## Troubleshooting

| Problem | Check |
| --- | --- |
| ADC not found / bind mount fails | Create the ADC file with `gcloud auth application-default login`, check `CLOUDSDK_CONFIG`, and recreate the container |
| `GCP_SERVICE_ACCOUNT_KEY` unset warning | Expected for local ADC; deployed key-based authentication requires the pipeline secret |
| `403 Permission Denied` | Check the effective backend identity and its IAM permissions in the affected project; a local login does not fix deployed account permissions |
| Identity unavailable but jobs load | Email discovery may fail independently of Cloud Run access, particularly with user ADC scopes |
| No jobs for a project | Check project ID, region, job names, configuration section, and project-level API errors |
| Port `8080` already in use | Change the host side of the Compose port mapping |
| Data unchanged after refresh | Wait for the 60-second cache TTL or invalidate it before fetching again |
| UI changes not visible | Rebuild the Docker image and recreate the container; deployed changes require a new image deployment |
| CF image pull fails | Resolve the build/manifest image mismatch and check the Git-ref tag and registry pull credentials |
