---
title: Kubernetes for developers
article: You describe what should run, and it keeps it running
description: Pods, deployments, services, config, probes, limits, autoscaling, Helm and debugging, practised on a free cluster on your own machine.
phase: 6
level: advanced
minutes: 900
requires: [docker-in-depth, servers-networking, observability]
why: Larger companies run their containers on Kubernetes, and many job ads for Python backend work mention it. You don't have to run a cluster yourself. You do need to bring your app onto one and find out why it won't start.
objectives:
  - "Explain how Kubernetes keeps the wanted state"
  - "Write manifests for an app with configuration, probes and limits"
  - "Release a new version without an outage, and go back"
  - "Debug the five most common problems"
outcome: You can put your API on any cluster, update it under load, and find out from its events what's wrong.
topics: [Clusters, Pods, Deployments, Services, Gateway API, ConfigMaps, Secrets, Probes, Requests and limits, Rolling updates, Autoscaling, Jobs, Volumes, Namespaces, RBAC, Helm, kubectl]
related:
  - { to: "chapter:docker-in-depth", why: "Learn this properly first. Kubernetes only runs images." }
  - { to: "chapter:system-design", why: "When copies and scaling help, and when they don't." }
versions: Kubernetes 1.37
checked: 2026-12-20
exercise:
  title: Your API on a cluster, under fire
  goal: "Run the task API with three copies on a local cluster, update it under load, and then repair five faults."
  steps:
    - "Start a cluster with `kind create cluster` or Minikube. Load your image into it."
    - "Write a Deployment, a Service, a ConfigMap and a Secret. Run migrations as a Job."
    - "Add readiness and liveness probes, and requests and limits."
    - "Send steady traffic with Locust, and release a new version. Count the failed requests."
    - "Release a broken version. Watch what Kubernetes does, then go back."
    - "Cause these faults one by one, and solve each using only `kubectl`: wrong image name, crash at the start, not enough memory, a Service with the wrong label, a failing readiness probe."
  expected: "The normal update loses no requests. The broken version never receives traffic. For each fault you can name the command that showed you the cause."
  hints:
    - "With kind, use `kind load docker-image tasks:1.0`, and don't use the tag `latest`."
    - "If requests fail during the update, let the container wait a few seconds before it stops, with a `preStop` sleep."
  checklist:
    - "The container runs as a normal user with a read-only file system"
    - "`kubectl get pods` shows no restarts after an hour"
    - "The difference between readiness and liveness is clear to you"
    - "The manifests are in Git"
  challenge: "Pack it as a Helm chart with values for test and production, and let Argo CD install it from Git."
---

## What it's for

Docker Compose runs containers on **one** machine. Kubernetes does it on many. You say: "I want three copies of this image". It looks for space, starts them, replaces any that die, and moves them when a machine fails.

The central idea is a loop that never stops:

```flow LR "Kubernetes compares and corrects, all the time"
you[You|kubectl apply] -> api*[API server|stores the wish]
api -> c[Controllers|wish = reality?]
c -> s[Scheduler|which machine?]
s -> k[Kubelet|starts the container]
k -> r+[Running pods]
r --> c: report
```

So you never say "start a container". You change the description, and the cluster follows. If you delete a pod by hand, a new one appears a second later.

## Do you need it?

For one app with a database: no. ECS, Cloud Run or a platform is cheaper and simpler. Kubernetes pays off with many services, several teams, or when you have to run the same thing in different clouds and in your own data centre. **It costs attention**, and that's the rarest thing a small team has. Learn it because you'll meet it, not because every project needs it.

## The building blocks

| Object | What it does |
|---|---|
| **Pod** | One or more containers that belong together. The smallest unit, and disposable |
| **Deployment** | Keeps a number of equal pods running, and replaces them with new versions |
| **Service** | A fixed name and address in front of changing pods |
| **Gateway / HTTPRoute** | Brings HTTP from outside to a Service. The successor of **Ingress**, which you'll still see often |
| **ConfigMap**, **Secret** | Settings and secrets |
| **Job**, **CronJob** | Something that runs once, or on a schedule |
| **StatefulSet** | Like a Deployment, for things with a fixed identity and storage |
| **Namespace** | A folder for objects, with its own rights and limits |

They find each other through **labels**. A Service doesn't know its pods by name. It sends requests to all those with `app: tasks` that are ready.

```yaml title="k8s/tasks.yaml"
apiVersion: v1
kind: ConfigMap
metadata: { name: tasks-config }
data:
  LOG_LEVEL: info
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: tasks }
spec:
  replicas: 3
  selector:
    matchLabels: { app: tasks }
  strategy:
    rollingUpdate: { maxUnavailable: 0, maxSurge: 1 }
  template:
    metadata:
      labels: { app: tasks }
    spec:
      securityContext: { runAsNonRoot: true, runAsUser: 10001 }
      containers:
        - name: api
          image: ghcr.io/asha/tasks:1.4.2
          ports: [{ containerPort: 8000 }]
          envFrom:
            - configMapRef: { name: tasks-config }
            - secretRef: { name: tasks-secrets }
          startupProbe:
            httpGet: { path: /health, port: 8000 }
            periodSeconds: 2
            failureThreshold: 30
          readinessProbe:
            httpGet: { path: /ready, port: 8000 }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /health, port: 8000 }
            periodSeconds: 10
            failureThreshold: 3
          resources:
            requests: { cpu: 100m, memory: 192Mi }
            limits: { memory: 384Mi }
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: [ALL] }
          lifecycle:
            preStop: { sleep: { seconds: 5 } }
---
apiVersion: v1
kind: Service
metadata: { name: tasks }
spec:
  selector: { app: tasks }
  ports: [{ port: 80, targetPort: 8000 }]
```

```bash
kubectl apply -f k8s/
kubectl get pods -w
kubectl port-forward svc/tasks 8080:80      # then open http://localhost:8080
```

Inside the cluster, any other pod reaches it at `http://tasks`.

## Probes: the most important detail

- **Readiness**: may this pod receive requests **now**? If not, it's taken out of the Service and is left running.
- **Liveness**: is it stuck for good? If so, it's restarted.
- **Startup**: gives a slow app time before the other two begin.

The classic mistake is to check the database in the **liveness** probe. The database is slow for a minute, all the pods are declared dead and restart at the same time, and their new connections finish the database off. So `/health` answers without checking anything else, and `/ready` may check what the app can't do without.

```python title="health.py" run
from fastapi import FastAPI, Response
from fastapi.testclient import TestClient

app = FastAPI()
state = {"database": True}


@app.get("/health")
def health() -> dict:
    return {"status": "alive"}                     # no database here, on purpose


@app.get("/ready")
def ready(response: Response) -> dict:
    if not state["database"]:
        response.status_code = 503
    return {"database": state["database"]}


client = TestClient(app)
state["database"] = False
print("health", client.get("/health").status_code, "| ready", client.get("/ready").status_code)
```
```text
health 200 | ready 503
```

## Requests and limits

**Requests** are what the scheduler reserves. **Limits** are what's allowed at most. `100m` is a tenth of a processor core.

- Over the **memory** limit, the container is killed: `OOMKilled`.
- Over the **processor** limit, it's only slowed down, and that shows up as mysteriously slow responses. Many teams set no processor limit for web apps, and a good request instead.
- Without requests, the scheduler puts too much on one machine.

Measure first with `kubectl top pods`, then set the memory request to normal use and the limit to a comfortable amount above it.

## New versions

Change the image in the file, `kubectl apply`, and a **rolling update** starts. A new pod starts, and once it's **ready**, an old one is stopped. If the new one never becomes ready, the update stops there, and the old pods keep working. This only works with an honest readiness probe.

```bash
kubectl rollout status deployment/tasks --timeout=120s
kubectl rollout undo deployment/tasks
```

When it's stopped, a pod gets `SIGTERM` and has 30 seconds to finish. Uvicorn completes its open requests if the signal reaches it. The `preStop` sleep gives the network time to send no more requests there.

## Scaling

A **HorizontalPodAutoscaler** changes the number of pods, for example to keep the processor at 70%. **KEDA** does it by the length of a queue, which suits workers better. More pods don't help when the database is the bottleneck. They make it worse, since each brings its own connections.

## Configuration and secrets

A Secret in Kubernetes is only encoded with base64, **not encrypted**. Anyone who can read it has your password. So don't put it into Git. Use the **External Secrets Operator** to fetch it from AWS Secrets Manager, or Sealed Secrets. Limit who can read Secrets with **RBAC**.

On AWS, pods get their permissions through a role for their service account, not through keys.

## And the database?

You can run PostgreSQL in a cluster, with a good operator such as CloudNativePG. But backups, updates and failure are then your job. For most teams, a managed database outside the cluster is the right answer.

## When it doesn't work

Always in this order: `get`, `describe`, `logs`.

```bash
kubectl get pods
kubectl describe pod tasks-7d9f…            # read the events at the bottom
kubectl logs tasks-7d9f… --previous         # the output of the container that crashed
kubectl get events --sort-by=.lastTimestamp
kubectl debug -it tasks-7d9f… --image=busybox --target=api
```

| Status | Usual cause |
|---|---|
| `ImagePullBackOff` | A typo in the name, a missing tag, or no access to the registry |
| `CrashLoopBackOff` | The app stops by itself. Look at `logs --previous` |
| `Pending` | No machine has enough room, or a volume is missing |
| `OOMKilled` | Memory limit too low, or a leak |
| Running, but no answer | Not ready, or the Service's labels don't match. Check `kubectl get endpointslices` |

## Helm, Kustomize and GitOps

**Helm** packs manifests as a template with values, and it's how you install other people's software. **Kustomize** is built into `kubectl`, and puts small changes for each environment on top of a common base. Begin with Kustomize for your own app.

With **GitOps**, a program in the cluster such as **Argo CD** or Flux watches a Git repository and makes the cluster match. Then Git is the truth, a deployment is a merged pull request, and nobody needs access to production from their laptop.

## Common mistakes

- **The tag `latest`.** Nobody knows what's running, and `undo` has no effect.
- **Migrations when the app starts.** Three pods, three migrations at once. Use a Job.
- **Files inside the container.** They're gone with the next pod. Use S3.
- **`kubectl edit` in production.** The next `apply` overwrites it. Change the file.

## Summary

- You describe the goal, and controllers keep reality close to it.
- Readiness decides about traffic, liveness about restarts. Keep the database out of liveness.
- Set memory requests and limits, use fixed image tags, keep the manifests in Git.
- `get`, `describe`, `logs --previous` solve most problems.

## References

- [Kubernetes concepts](https://kubernetes.io/docs/concepts/) and [the basics tutorial](https://kubernetes.io/docs/tutorials/kubernetes-basics/)
- [Configure probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [Debug pods](https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/)
- [kind](https://kind.sigs.k8s.io/), a free local cluster, and [Helm](https://helm.sh/docs/)
