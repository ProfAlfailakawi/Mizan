#!/usr/bin/env bash
# One-time setup of the Live Activity's wake-ups: `bash scripts/setup-live-activity-events.sh`, after the merged server is
# deployed. Safe to run again: it creates only what is missing. Cost: Cloud Tasks' first million operations a month are
# free, Eventarc charges nothing for Firestore events and their Pub/Sub transport stays far inside its 10 GiB free tier.
# No Scheduler job, no always-on CPU, no minimum instance.
#   - Eventarc: every write to a participant or committee document posts to /api/live-activity/events, so a change
#     reaches the Lock Screen within seconds, outside the judging and queue code.
#   - Cloud Tasks: while a card is up, the server books one wake-up 5-10 minutes ahead to keep it from going stale.
set -euo pipefail
ACCOUNT=volcanokw@gmail.com
PROJECT=mizan-f2ce3
REGION=me-central1
SERVICE=mizan
CONTAINER=mizan-1
DATABASE='(default)'
TRIGGER_LOCATION=eur3        # the Firestore database's location
QUEUE_LOCATION=europe-west1
QUEUE=mizan-live-heartbeat
SA_NAME=mizan-live-trigger
SA="$SA_NAME@$PROJECT.iam.gserviceaccount.com"
g() { gcloud --account="$ACCOUNT" --project="$PROJECT" "$@"; }

RUNTIME_SA="$(g run services describe "$SERVICE" --region="$REGION" --format='value(spec.template.spec.serviceAccountName)')"
[ -n "$RUNTIME_SA" ] || { echo "No runtime service account found for $SERVICE" >&2; exit 1; }

g services enable eventarc.googleapis.com cloudtasks.googleapis.com pubsub.googleapis.com

# Its own identity for both wake-up sources; the server accepts no other. It may receive events and call this service.
g iam service-accounts describe "$SA" >/dev/null 2>&1 || {
  g iam service-accounts create "$SA_NAME" --display-name="Mizan Live Activity wake-ups"
  sleep 20 # a new account takes a moment to be known to IAM
}
g projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role=roles/eventarc.eventReceiver --condition=None >/dev/null
g run services add-iam-policy-binding "$SERVICE" --region="$REGION" --member="serviceAccount:$SA" --role=roles/run.invoker >/dev/null

g tasks queues describe "$QUEUE" --location="$QUEUE_LOCATION" >/dev/null 2>&1 ||
  g tasks queues create "$QUEUE" --location="$QUEUE_LOCATION" --max-attempts=3 --max-concurrent-dispatches=1 --max-dispatches-per-second=1

# The server books the heartbeat task: it may add to this queue only, and sign the task as the trigger account.
g tasks queues add-iam-policy-binding "$QUEUE" --location="$QUEUE_LOCATION" --member="serviceAccount:$RUNTIME_SA" --role=roles/cloudtasks.enqueuer >/dev/null
g iam service-accounts add-iam-policy-binding "$SA" --member="serviceAccount:$RUNTIME_SA" --role=roles/iam.serviceAccountUser >/dev/null

CURRENT="$(g run services describe "$SERVICE" --region="$REGION" --format=json)"
# Every host the service answers on: the token's audience must be on one of them.
HOSTS="$(python3 -c '
import json, sys
from urllib.parse import urlparse
d = json.load(sys.stdin)
urls = [d["status"]["url"]] + json.loads(d["metadata"].get("annotations", {}).get("run.googleapis.com/urls", "[]"))
print("|".join(sorted({urlparse(u).netloc for u in urls})))
' <<<"$CURRENT")"
RUN_URL="$(python3 -c 'import json,sys; print(json.load(sys.stdin)["status"]["url"])' <<<"$CURRENT")"
WANTED=("LIVE_HEARTBEAT_QUEUE=projects/$PROJECT/locations/$QUEUE_LOCATION/queues/$QUEUE" "LIVE_HEARTBEAT_URL=$RUN_URL/api/live-activity/heartbeat" "LIVE_TRIGGER_SA=$SA" "LIVE_EVENTS_HOSTS=$HOSTS")
# An update makes a new revision, so it is skipped when the values are all there. The env vars survive later deploys
# (cloudbuild.yaml uses --update-env-vars).
if ! python3 -c '
import json, sys
env = {e["name"]: e.get("value") for c in json.load(sys.stdin)["spec"]["template"]["spec"]["containers"] for e in c.get("env", [])}
sys.exit(0 if all(env.get(k) == v for k, v in (a.split("=", 1) for a in sys.argv[1:])) else 1)
' "${WANTED[@]}" <<<"$CURRENT"; then
  g run services update "$SERVICE" --region="$REGION" --container="$CONTAINER" --update-env-vars="^;^$(IFS=';'; echo "${WANTED[*]}")"
fi

# Last, so the first events find a server that can verify them.
for KEY in participants committees; do
  TRIGGER="mizan-live-$KEY"
  g eventarc triggers describe "$TRIGGER" --location="$TRIGGER_LOCATION" >/dev/null 2>&1 ||
    g eventarc triggers create "$TRIGGER" --location="$TRIGGER_LOCATION" \
      --destination-run-service="$SERVICE" --destination-run-region="$REGION" --destination-run-path=/api/live-activity/events \
      --event-filters="type=google.cloud.firestore.document.v1.written" --event-filters="database=$DATABASE" \
      --event-filters-path-pattern="document=organizations/*/competitions/*/$KEY/*" \
      --event-data-content-type="application/protobuf" --service-account="$SA"
done

echo "Done. Check the service's traffic is on the new revision: gcloud --account=$ACCOUNT --project=$PROJECT run services describe $SERVICE --region=$REGION"
echo "Undo: eventarc triggers delete mizan-live-participants / mizan-live-committees --location=$TRIGGER_LOCATION; tasks queues delete $QUEUE --location=$QUEUE_LOCATION; iam service-accounts delete $SA"
