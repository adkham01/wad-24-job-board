# Running Job Board on Kubernetes

The manifests in [`k8s/`](../k8s/) run one replica of the production image with
its SQLite database on a persistent volume.

| File | Defines |
| --- | --- |
| `kustomization.yaml` | Namespace, shared label, and the image to run |
| `pvc.yaml` | 128 MiB volume claim mounted at `/data` |
| `deployment.yaml` | One replica with health probes, resources, and security settings |
| `service.yaml` | `NodePort` service on node port 30080 |
| `restore-pod.yaml` | Temporary pod used only to restore a backup |

Run the commands below from the repository root.

## Before you start

- `kubectl config current-context` names the cluster you mean to use.
- `kubectl get storageclass` shows a default class backed by local or block
  storage. SQLite's WAL mode does not work on network file systems such as NFS.
- The nodes can get the image. See the next section.

## Make the image available

Build it with a version tag, for the CPU architecture of the nodes:

```sh
docker build -t job-board:1.0.0 .
```

Then use one of these:

- **A registry.** Tag and push the image, then set `newName` in
  `k8s/kustomization.yaml` to the registry path, for example
  `ghcr.io/OWNER/job-board`. A private registry also needs an image pull secret.
  Use the same path for `image` in `k8s/restore-pod.yaml`.
- **No registry.** Copy the image into containerd on every worker node (the
  deployment does not run on the control plane):

  ```sh
  docker save job-board:1.0.0 -o /tmp/job-board.tar
  scp /tmp/job-board.tar USER@NODE:/tmp/
  ssh -t USER@NODE sudo ctr -n k8s.io images import /tmp/job-board.tar
  ```

## Deploy

```sh
kubectl create namespace job-board          # first time only
kubectl apply -k k8s
kubectl -n job-board rollout status deployment/job-board
```

Open `http://NODE_IP:30080`, using the address of any node from
`kubectl get nodes -o wide`. Anyone who can reach a node can use the app and
register an account. Alternatively, forward a local port and visit
[http://localhost:8081](http://localhost:8081):

```sh
kubectl -n job-board port-forward service/job-board 8081:80
```

## Add demo data

On an empty database, this creates demo accounts, jobs, and applications, and
prints the sign-in details:

```sh
kubectl -n job-board exec deployment/job-board -- node dist/cli/init-db.js
```

A database that already has accounts is left unchanged. To add an administrator
to it:

```sh
kubectl -n job-board exec deployment/job-board -- env ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='choose-one' node dist/cli/create-admin.js
```

The demo accounts share one password. Do not load them into an installation that
other people can reach.

## Verify

| Check | Command | Expected |
| --- | --- | --- |
| Pod is healthy | `kubectl -n job-board get pods` | One pod, `1/1 Running`, no repeated restarts |
| Volume is attached | `kubectl -n job-board get pvc` | `Bound` |
| API answers | `curl http://NODE_IP:30080/api/health` | `{"status":"ok"}` |
| Data persists | Register an account, run `kubectl -n job-board rollout restart deployment/job-board`, then sign in again | The account still exists |

If the pod does not start:

| You see | Check |
| --- | --- |
| `ErrImagePull` or `ImagePullBackOff` | The image is on that node, or the registry path and pull secret are right |
| `Pending` | `kubectl -n job-board describe pod` and `describe pvc`, usually for a missing storage class |
| `CrashLoopBackOff` | `kubectl -n job-board logs deployment/job-board --previous` |

## Back up

Back up before every update. This writes a consistent copy while the app runs
and downloads it:

```sh
kubectl -n job-board exec deployment/job-board -- node -e "const fs=require('node:fs'),{DatabaseSync}=require('node:sqlite');fs.rmSync('/data/backup.sqlite',{force:true});new DatabaseSync('/data/job-board.sqlite').exec(\"VACUUM INTO '/data/backup.sqlite'\")"
kubectl -n job-board exec deployment/job-board -- cat /data/backup.sqlite > backup.sqlite
```

The file holds account data, so keep it private. Git ignores `*.sqlite`.

## Update

1. Back up the database.
2. Build the new version with a new tag and make it available to the nodes.
3. Set `newTag` in `k8s/kustomization.yaml` to that tag.
4. Apply it and watch the rollout:

```sh
kubectl apply -k k8s
kubectl -n job-board rollout status deployment/job-board
```

The deployment stops the old pod before starting the new one, so the app is
unavailable for a short time. This keeps two versions from using the database
at once.

## Roll back

If the new version did not change the database schema:

```sh
kubectl -n job-board rollout undo deployment/job-board
kubectl -n job-board rollout status deployment/job-board
```

Then set `newTag` back, or the next `apply` deploys the bad version again.

Migrations only move forward. An older version refuses to start against a newer
schema and logs `Database schema version N is newer than this application
supports`. In that case set `newTag` back and restore the backup taken before
the update.

## Restore a backup

This replaces the current database. Set `image` in `k8s/restore-pod.yaml` to an
image the nodes have, then:

```sh
kubectl -n job-board scale deployment/job-board --replicas=0
kubectl -n job-board wait --for=delete pod -l app.kubernetes.io/name=job-board --timeout=60s
kubectl -n job-board apply -f k8s/restore-pod.yaml
kubectl -n job-board wait --for=condition=Ready pod/job-board-restore --timeout=60s
kubectl -n job-board exec job-board-restore -- rm -f /data/job-board.sqlite /data/job-board.sqlite-wal /data/job-board.sqlite-shm
kubectl -n job-board cp backup.sqlite job-board-restore:/data/job-board.sqlite
kubectl -n job-board delete pod job-board-restore
kubectl apply -k k8s
kubectl -n job-board rollout status deployment/job-board
```

## Remove

```sh
kubectl -n job-board delete deployment,service job-board   # keeps the data
```

> **Warning:** `kubectl delete -k k8s` and deleting the namespace also delete
> the volume claim. With a storage class whose reclaim policy is `Delete`, that
> permanently removes the database.

## Limits of this setup

- **One replica only.** Scaling out needs a server database.
- **Data may be tied to one node.** With node-local storage such as
  `local-path`, the pod can only run on the node that holds the volume, and
  losing that node loses the data. Keep backups outside the cluster.
- **No HTTPS or Ingress.** Before exposing the app, put it behind an Ingress or
  gateway with TLS and set `COOKIE_SECURE` to `"true"` in
  `k8s/deployment.yaml`. Sign-in attempts are not rate limited.
