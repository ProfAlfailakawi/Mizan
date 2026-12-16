#!/usr/bin/env bash
set -euo pipefail

expected_sha="${1:?Expected commit SHA required}"
requested_revision="${2:-}"
project="${GCP_PROJECT_ID:?}"
region="${GCP_REGION:?}"
service="${CLOUD_RUN_SERVICE:?}"
[[ "$expected_sha" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid commit SHA" >&2; exit 1; }

service_json="$(gcloud run services describe "$service" --project "$project" --region "$region" --format=json)"
candidate="$(jq -r '.status.latestCreatedRevisionName // empty' <<<"$service_json")"
[[ "$candidate" =~ ^mizan-[0-9]+-[a-z0-9]+$ ]] || { echo "Invalid candidate revision" >&2; exit 1; }
[[ -z "$requested_revision" || "$requested_revision" == "$candidate" ]] || { echo "Candidate is no longer the latest created revision" >&2; exit 1; }
previous="$(jq -r '[.status.traffic[]? | select(.percent == 100) | .revisionName][0] // empty' <<<"$service_json")"
[[ "$previous" =~ ^mizan-[0-9]+-[a-z0-9]+$ ]] || { echo "Expected one revision serving 100% of traffic" >&2; exit 1; }

revision_json="$(gcloud run revisions describe "$candidate" --project "$project" --region "$region" --format=json)"
revision_sha="$(jq -r '.metadata.labels["mizan-git-sha"] // empty' <<<"$revision_json")"
ready="$(jq -r 'any(.status.conditions[]?; .type == "Ready" and .status == "True")' <<<"$revision_json")"
revision_digest="$(jq -r '.status.imageDigest // empty | split("@") | last' <<<"$revision_json")"
[[ "$revision_sha" == "$expected_sha" && "$ready" == true && "$revision_digest" == sha256:* ]] || {
  echo "Candidate is not ready or does not match $expected_sha" >&2; exit 1;
}

build_id="$(gcloud builds list --project "$project" --filter="substitutions.COMMIT_SHA=$expected_sha AND status=SUCCESS" --limit 1 --format='value(id)')"
[[ -n "$build_id" ]] || { echo "Successful Cloud Build not found" >&2; exit 1; }
build_json="$(gcloud builds describe "$build_id" --project "$project" --format=json)"
image="me-central1-docker.pkg.dev/$project/cloud-run-source-deploy/$service:$expected_sha"
build_digest="$(jq -r --arg image "$image" '[.results.images[]? | select(.name == $image) | .digest][0] // empty' <<<"$build_json")"
[[ -n "$build_digest" && "$revision_digest" == "$build_digest" ]] || {
  echo "Candidate image does not match Cloud Build" >&2; exit 1;
}

if [[ "$previous" != "$candidate" ]]; then
  previous_number="${previous#mizan-}"; previous_number="${previous_number%%-*}"
  candidate_number="${candidate#mizan-}"; candidate_number="${candidate_number%%-*}"
  (( 10#$candidate_number > 10#$previous_number )) || { echo "A newer revision already serves traffic" >&2; exit 1; }
  echo "Promoting $candidate ($expected_sha, $revision_digest) from $previous"
  build_account="${GCP_BUILD_SERVICE_ACCOUNT:?}"
  gcloud builds submit --no-source --config=cloudbuild-promote.yaml --project="$project" \
    --service-account="projects/$project/serviceAccounts/$build_account" \
    --substitutions="_REVISION=$candidate,_SHA=$expected_sha,_DIGEST=$revision_digest,_PREVIOUS=$previous" \
    --suppress-logs --quiet
fi

verified=false
for attempt in $(seq 1 18); do
  observed="$(curl -fsS --max-time 20 "https://mizan-quran.web.app/api/version?verify=$expected_sha" | jq -r '.build // empty' || true)"
  if [[ "$observed" == *"-${expected_sha:0:8}" ]]; then verified=true; break; fi
  sleep 10
done
if [[ "$verified" != true ]]; then
  echo "Public build did not match $expected_sha" >&2
  exit 1
fi
traffic="$(gcloud run services describe "$service" --project "$project" --region "$region" --format=json | jq -r --arg revision "$candidate" '[.status.traffic[]? | select(.revisionName == $revision) | (.percent // 0)] | add // 0')"
[[ "$traffic" == 100 ]] || { echo "Candidate does not serve 100% traffic" >&2; exit 1; }
echo "Verified public build $observed on $candidate at $revision_digest"
