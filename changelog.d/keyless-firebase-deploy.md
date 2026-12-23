- Deploying from GitHub Actions: Firebase can be published without a stored
  key, through Google's Workload Identity Federation (variables
  `GCP_WORKLOAD_IDENTITY_PROVIDER` and `GCP_SERVICE_ACCOUNT`). A site
  published by the workflow names its commit at `/version.txt`.
