---
description: "How Prometheus is used in the lab: metrics from every machine and service, alert rules with unit tests, and scheduled jobs that cannot fail without an alert."
inputs:
  - name: Servers
    what: System metrics of every machine, from the node exporter
  - tool: loki
    what: Loki's own health metrics
  - tool: falco
    what: Falco's own health metrics
  - tool: alertmanager
    what: Alertmanager's own health metrics
  - tool: trivy
    what: Findings and scan health, through a Pushgateway
  - name: Scheduled jobs
    what: Results of patch runs and backup checks, through a Pushgateway
outputs:
  - tool: alertmanager
    what: Every alert that fires, for as long as it fires
  - tool: grafana
    what: Metrics for dashboards
---

## What it does here

Prometheus collects metrics and evaluates alert rules on them. A metric is a number
measured over time, such as the free memory of a server or the count of notifications
that could not be delivered.

Prometheus fetches the metrics itself, which is called scraping. Every 15 seconds it
requests a page of current values over HTTP from each target. A target is anything that
serves such a page:

- every machine, through the node exporter, a small program that publishes the
  operating system's numbers for memory, disks and network;
- services that publish their own metrics, among them Loki, Falco, Alertmanager and the
  Git server;
- a Pushgateway, which holds the results of scheduled jobs that run and exit. A later
  section covers it.

Each value is stored with labels: pairs of a name and a value that say where it comes
from. Two are always there: `job`, the name of a group of targets, and `instance`, the
single target.

```yaml
# prometheus.yml, shortened. The addresses are examples.
global:
  # Fetch from every target and evaluate every rule each 15 seconds.
  # The default for both is 1 minute.
  scrape_interval: 15s
  evaluation_interval: 15s

rule_files:
  - /etc/prometheus/rules/*.yml

# Where alerts are sent.
alerting:
  alertmanagers:
    - static_configs:
        - targets: ['192.0.2.10:9093']

scrape_configs:
  # One job for all machines, so that one rule or one dashboard covers
  # every machine.
  - job_name: node
    # static_configs is a fixed list of targets.
    static_configs:
      # 9100 is the node exporter's default port.
      - targets: ['192.0.2.11:9100']
        labels:
          # A readable name. Without it, the instance label is the
          # address and port.
          instance: server-1
      - targets: ['192.0.2.12:9100']
        labels:
          instance: server-2

  - job_name: loki
    static_configs:
      - targets: ['192.0.2.10:3100']
        labels:
          instance: log-server
```

An alert rule is a query with a condition, written in PromQL, the query language of
Prometheus. The query returns one result for each machine that meets the condition, and
each result is an alert of its own. An alert first waits for the time set in `for`,
then it fires, and Prometheus hands every firing alert to
[Alertmanager](/lab/alertmanager/), which sends the notification.

```yaml
# rules/hosts.yml
# Rules are kept in named groups.
groups:
  - name: host-capacity
    rules:
      - alert: HostMemoryAvailableLow
        # Available memory as a percentage of the total, for each machine.
        expr: >
          100 * node_memory_MemAvailable_bytes
          / node_memory_MemTotal_bytes < 15
        # The condition has to hold for 15 minutes before the alert fires.
        for: 15m
        # Then the alert stays on until the condition has been gone for
        # 30 minutes. A value that moves around the limit would otherwise
        # alert again and again. Needs Prometheus 2.42 or later.
        keep_firing_for: 30m
        # Alertmanager chooses the destination by these labels.
        labels:
          severity: warning
        # Annotations hold the text for the notification.
        # {{ $labels.instance }} becomes the name of the machine.
        annotations:
          summary: "Available memory is low on {{ $labels.instance }}"
```

The rules in use cover four areas:

- **Machines.** Low memory, heavy use of swap, and a root file system that is nearly
  full or has become read-only.
- **Scheduled jobs.** Backups, the weekly patch run and the vulnerability scan: a run
  that failed, is overdue, or has stopped reporting.
- **The detection pipeline.** Whether [Falco](/lab/falco/), the log agents that send
  each machine's logs to [Loki](/lab/loki/), and Loki itself still run, and whether the
  test events that prove the path still arrive.
- **Alerting itself.** The rule behind the dead-man switch: an alert that always fires,
  so that its absence shows that alerting has stopped. The
  [Alertmanager page](/lab/alertmanager/#when-alerting-itself-fails) has the rule.

Prometheus has a web interface on port 9090, with a query box for PromQL and pages that
list the targets and the alerts with their current state. Metrics are kept for 15 days,
which is the default, and Grafana reads them for its dashboards.

## Why Prometheus

Prometheus suits a lab for four reasons:

- **Most tools already publish metrics for it.** Loki, Falco, Alertmanager and the Git
  server serve a metrics page in the Prometheus format without any extra software, and
  the node exporter covers the operating system.
- **Fetching doubles as a health check.** Prometheus records for every scrape whether
  the target answered, in a metric named `up`: 1 when it did, 0 when it did not. A
  service that has stopped is noticed without its cooperation.
- **Rules are text and can be tested.** The rule files are kept in a repository. A
  command-line tool, `promtool`, checks them and runs unit tests against invented data.
- **Little to run.** Prometheus is a single program with its data on local disk.

The costs come from the same design:

- **A short memory.** The data is on one local disk and, in the lab, 15 days deep.
  Prometheus shows how things are now and recently, not how they were last year.
- **One copy.** While Prometheus is down, no rule is evaluated. The dead-man switch
  reports that case.
- **It sees only what it can fetch.** A scheduled job that runs and exits leaves
  nothing to fetch: its result is gone with the process. The next section deals with
  that.

## Jobs that run and exit

A backup, a weekly patch run and a vulnerability scan have no page to scrape. They also
fail quietly. A timer that no longer starts, or a script that stops halfway, produces
no error that anyone sees. Nothing happens, and that looks the same as a quiet week.

### Results go to a Pushgateway

The Pushgateway is a small service from the Prometheus project. A job sends its metrics
to it over HTTP when it ends, and the Pushgateway serves them to Prometheus like any
other target.

The weekly patch run reports this way. A script publishes whether the run succeeded,
when it last succeeded and when it last ran. Each line it sends is the name of a metric,
a space and the value:

```bash
#!/usr/bin/env bash
# report-patch-run.sh
# Publish the result of a patch run. systemd sets SERVICE_RESULT to
# "success" only when the run ended without an error.
set -euo pipefail

now="$(date +%s)"
{
  if [[ "${SERVICE_RESULT:-}" == success ]]; then
    echo "patch_run_success 1"
    echo "patch_run_last_success_timestamp_seconds $now"
  else
    echo "patch_run_success 0"
  fi
  echo "patch_run_last_attempt_timestamp_seconds $now"
} | curl --fail --silent --show-error --max-time 15 \
    -X POST --data-binary @- \
    http://192.0.2.10:9091/metrics/job/patch_run/instance/ansible-host
```

The path of the address has the form `/metrics/job/<job>/<label>/<value>` and sets the
labels of these metrics. Here the label `job` becomes `patch_run` and the label
`instance` becomes `ansible-host`, both names chosen for this example. The label `job`
is how Prometheus names a group of targets. That it shares a word with a scheduled job
is a coincidence.

`POST` replaces only the metrics that are sent, where `PUT` would replace everything
stored under those labels. A failed run sends no success time, so the time of the last
good run stays in place.

A systemd timer starts the patch run once a week. The service calls the script when the
run ends, in whichever way it ends:

```ini
# patch-run.service, shortened
[Service]
Type=oneshot
WorkingDirectory=/opt/ansible
ExecStart=/usr/bin/ansible-playbook playbooks/upgrade.yml
# ExecStopPost also runs after a failed or killed run. The "-" makes
# systemd ignore an error from the script, so that a Pushgateway that
# cannot be reached does not mark a good run as failed.
ExecStopPost=-/usr/local/bin/report-patch-run.sh
```

Prometheus scrapes the Pushgateway with one extra setting:

```yaml
# prometheus.yml, inside "scrape_configs:"
- job_name: pushgateway
  # Keep the job and instance labels that the script chose. Without
  # this they are renamed to exported_job and exported_instance.
  honor_labels: true
  static_configs:
    - targets: ['192.0.2.10:9091']
```

The Prometheus project recommends the Pushgateway only for jobs whose result does not
belong to one machine. The patch run fits: it updates every machine from one place. For
a job that belongs to a machine, such as a nightly copy of that machine's data, the
project recommends the node exporter's textfile collector. The job writes its metrics
to a file ending in `.prom`, in a directory that the node exporter reads
(`--collector.textfile.directory`), and they are published with the rest of that
machine's metrics. The lab uses both.

### Three rules for every job

One rule on the result is not enough. Each scheduled job gets three rules, and each
catches a failure that the other two miss:

```yaml
# rules/patching.yml
groups:
  - name: patching
    rules:
      # 1. The last run failed. The part in braces selects the values
      #    with that label.
      - alert: PatchRunFailed
        expr: patch_run_success{job="patch_run"} == 0
        for: 5m
        labels:
          severity: warning

      # 2. No successful run for 8 days: the weekly interval and a day
      #    to spare. time() is the current time in seconds, and
      #    86400 * 8 is eight days in seconds.
      - alert: PatchRunStale
        expr: >
          time() - patch_run_last_success_timestamp_seconds{job="patch_run"}
          > 86400 * 8
        for: 1h
        labels:
          severity: warning

      # 3. There are no results at all. absent() returns a result only
      #    when the metric does not exist.
      - alert: PatchRunMetricsMissing
        expr: absent(patch_run_last_attempt_timestamp_seconds{job="patch_run"})
        for: 8d
        labels:
          severity: warning
```

The first rule catches a run that started and failed. It says nothing when the patch
run never starts, because the last result, a success, stays in the Pushgateway until
something replaces it.

The second rule catches that case: a timer that no longer starts, a machine that was
off at the time, or failures week after week.

The third rule catches missing data. A comparison on a metric that does not exist
returns no result, and no result means no alert, so the first two rules stay silent
when the metrics are gone. The long `for` leaves time for the first run of a new setup.

## Notes from running it

### Rules are tested before they are used

`promtool` comes in the same container image as Prometheus. It checks the syntax of the
rule files, and it runs unit tests: a test file describes invented metric values over
time and names the alerts that must fire.

```yaml
# tests/patching.yml
rule_files:
  - ../rules/patching.yml
evaluation_interval: 1m
tests:
  - name: A failed run alerts after five minutes
    interval: 1m
    input_series:
      # One value a minute. '0x10' is a 0 followed by ten more.
      - series: 'patch_run_success{job="patch_run", instance="ansible-host"}'
        values: '0x10'
    alert_rule_test:
      # After 4 minutes the "for: 5m" has not passed: no alert.
      - eval_time: 4m
        alertname: PatchRunFailed
        exp_alerts: []
      # After 6 minutes the alert fires, with these labels. For a rule
      # with annotations, list them under exp_annotations as well, or
      # the test fails.
      - eval_time: 6m
        alertname: PatchRunFailed
        exp_alerts:
          - exp_labels:
              severity: warning
              job: patch_run
              instance: ansible-host
```

The commands run `promtool` from the image, in the folder that holds `rules/` and
`tests/`:

```bash
# promtool from the Prometheus image, with the current folder mounted.
# Replace "latest" with the tag of the running Prometheus.
pt() {
  docker run --rm -v "$PWD":/work:ro -w /work \
    --entrypoint /bin/promtool prom/prometheus:latest "$@"
}

# Check the syntax of the rule files.
pt check rules rules/*.yml

# Run the unit tests.
pt test rules tests/*.yml
```

In the lab, every rule file has a test file, and these commands run as an automatic
check on each change to the repository.

### A target that is missing has no `up` at all

A rule on `up == 0` catches a target that stops answering. It cannot catch a target
that was removed from the configuration, or never added: that target has no `up` value
to compare.

For the parts of the detection pipeline, the lab therefore also counts the targets.
This rule belongs to a job named `falco`, which lists the machines that run Falco:

```yaml
# One more rule in a group, like those above.
- alert: DetectionCoverageMissing
  # The 5 is an example: the number of machines that should run Falco.
  # "or vector(0)" turns no result into 0, so that no targets at all
  # also counts as wrong.
  expr: (count(up{job="falco"}) or vector(0)) != 5
  for: 5m
  labels:
    severity: warning
```

Adding a machine means changing the number, which is intended: coverage changes only on
purpose.

### A file system that has turned read-only

Linux can remount a file system read-only when it meets disk or file system errors. For
ext4 that is the mount option `errors=remount-ro`, which many installations set. On an
SD card or an ageing disk, it is often the first visible sign of failure.

The node exporter reports the state of every mounted file system:

```yaml
- alert: HostFilesystemReadOnly
  # =~ compares with a regular expression, which has to match the whole
  # value. The first line takes only file system types that live on a
  # local disk and leaves out temporary and network file systems.
  # "unless on (instance, mountpoint)" then removes every result that
  # has a match, by those two labels, in the last line.
  expr: |
    node_filesystem_readonly{fstype=~"ext4|xfs|btrfs|zfs|vfat"} == 1
      unless on (instance, mountpoint)
    node_filesystem_readonly{instance="storage-server", mountpoint=~"/|/usr"}
  for: 2m
  labels:
    severity: critical
```

The last line is an exception. The storage server in this example mounts `/` and `/usr`
read-only by design, so those two are left out. Its data directories still alert.

### A restart can send a false "resolved"

Prometheus sends each firing alert to Alertmanager again and again, each time with an
end time a few minutes ahead (four minutes by default). An alert that is not renewed in
time counts as over.

A rule with `for: 5m` fires only after its condition has held for five minutes.
Versions of Prometheus before 3.16 start that wait again after a restart, for every
rule that waits less than ten minutes (the value of the start option
`--rules.alert.for-grace-period`). Rules that wait longer keep their progress.

With a wait of five minutes, the end time passes before the alert fires again.
Alertmanager sends "resolved", and a moment later a new notification follows.

Prometheus 3.16 keeps such alerts firing across a restart. On an older version, a
silence in Alertmanager prevents both messages. A silence mutes matching alerts for a
limited time, and `amtool` is Alertmanager's command-line tool:

```bash
# Before a planned restart: mute the alert that is firing for 15
# minutes. "alertmanager" is the name of Alertmanager's container.
docker exec alertmanager amtool silence add alertname=PatchRunFailed \
  --duration=15m --comment="Prometheus restart" \
  --alertmanager.url=http://localhost:9093
```

When the silence ends, the alert is firing as before, and Alertmanager sends nothing
because nothing has changed.

### Check before a reload

Prometheus reads its configuration and rules again on `POST /-/reload`, without a
restart. The endpoint exists only when Prometheus was started with
`--web.enable-lifecycle`:

```yaml
# docker-compose.yml, shortened
services:
  prometheus:
    image: prom/prometheus:<version>
    container_name: prometheus
    ports:
      - "9090:9090"
    volumes:
      # The configuration as a single file, the rules as a directory.
      - ./prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - ./rules:/etc/prometheus/rules:ro
      - prometheus-data:/prometheus
    command:
      # "command" replaces the image's own arguments, so the first two
      # have to be repeated here.
      - '--config.file=/etc/prometheus/prometheus.yml'
      - '--storage.tsdb.path=/prometheus'
      - '--web.enable-lifecycle'

volumes:
  prometheus-data:
```

Without that option, the request answers "Lifecycle API is not enabled."

A file with a mistake is not applied. The request answers with status 500 and the
reason, and Prometheus keeps running with the previous configuration. The faulty file
is still in place, though, and Prometheus does not start with it after its next
restart. Checking first avoids that:

```bash
# 1. Check inside the running container. "check config" also checks
#    the rule files that the configuration names.
docker exec prometheus promtool check config /etc/prometheus/prometheus.yml

# 2. Load them. Success prints nothing. A rejected file prints the reason.
curl -X POST http://localhost:9090/-/reload
```

Afterwards, the metric `prometheus_config_last_reload_successful` is 1 when the last
reload worked and 0 when it did not.

A file that is mounted on its own, like `prometheus.yml` here, has to be overwritten in
place, because the container holds on to the original file and not to its name. The
[Alertmanager page](/lab/alertmanager/#check-the-file-before-a-reload) explains this. A
mounted directory, like the one with the rule files, does not have that problem.

### The Pushgateway forgets on a restart unless it writes to a file

By default the Pushgateway keeps the pushed metrics in memory only. After a restart
they are gone: the time of the last good run is lost, and each "missing" rule starts
its wait.

With `--persistence.file` it writes them to a file:

```yaml
# docker-compose.yml, shortened
services:
  pushgateway:
    image: prom/pushgateway:<version>
    command:
      - '--persistence.file=/data/pushgateway.db'
      # Write the file at most every 5 minutes. This is the default.
      - '--persistence.interval=5m'
    volumes:
      - pushgateway-data:/data
    # A new volume belongs to root, and the Pushgateway runs as the
    # user nobody (ID 65534), so it could not write its file.
    post_start:
      - command: chown -R 65534:65534 /data
        user: root

volumes:
  pushgateway-data:
```

`post_start` is a service hook, which Docker Compose has had since version 2.30. It runs
when the container starts. The Pushgateway writes its file only later, after metrics
have arrived.
