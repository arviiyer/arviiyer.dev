---
description: "How Alertmanager is used in the lab: alerts from metrics, logs and runtime detection become notifications in one place, and a dead-man switch watches the alerting path itself."
inputs:
  - tool: prometheus
    what: Alerts from rules on metrics
  - tool: loki
    what: Alerts from rules on logs
  - tool: falco
    what: Runtime security events, forwarded by Falcosidekick
outputs:
  - name: Discord
    what: Notifications, in a channel chosen by source and severity
  - name: Outside check service
    what: A regular ping, as proof that alerting still works
  - tool: prometheus
    what: Alertmanager's own health metrics
---

## What it does here

Alertmanager turns alerts into notifications. It detects nothing itself. Three tools in
the lab do the detecting, and each hands its alerts to Alertmanager:

- Prometheus, from rules on metrics, such as a disk that is nearly full or a backup that
  is overdue;
- Loki, from rules on logs;
- Falco, through Falcosidekick, a small program that passes Falco's runtime security
  events on to other systems.

An alert is a set of labels: pairs of a name and a value, such as
`alertname="HostDiskLow"` and `severity="warning"`. It also carries annotations, which
are free text such as a description for the person who reads it. From the labels,
Alertmanager decides three things:

- **Which alerts belong together.** Alerts that share the values of chosen labels form a
  group, and a group becomes one notification, not one for each alert.
- **Where the notification goes.** A list of routes compares the labels with conditions
  and picks a receiver, which is a named destination.
- **How often it is sent.** A notification goes out when a group is new, when the group
  changes, as a reminder while the problem lasts, and once more when the problem is
  over.

In the lab, every notification goes to Discord, to one of two channels: one for
infrastructure and one for security. Each channel has an ordinary receiver and one for
critical alerts, whose message also @-mentions a user.

The routes mostly look at two labels: `severity`, and `source`, which says which part of
the lab an alert comes from. Alert rules set these labels, and Falcosidekick adds them
to Falco's events.

```yaml
# alertmanager.yml, shortened
route:
  # The top route takes every alert that no route below matches.
  receiver: infra
  # Alerts with the same name from the same machine form one group.
  group_by: [alertname, instance]
  # Wait before the first notification of a new group, so that alerts
  # which start together arrive in one message.
  group_wait: 30s
  # Wait before a notification about a change to a group.
  group_interval: 5m
  # Remind while the problem lasts.
  repeat_interval: 2h

  routes:
    # A route has matchers: conditions on labels, which all have to be
    # met. Runtime security events come first, the critical ones on top.
    - matchers: ['source="falco"', 'severity="critical"']
      receiver: security-critical
    - matchers: ['source="falco"']
      receiver: security

    # Any other critical alert.
    - matchers: ['severity="critical"']
      receiver: infra-critical

receivers:
  - name: security
    discord_configs:
      # Discord gives each channel a webhook address to post to. It is
      # read from a file, so that this file holds no secret.
      - webhook_url_file: /etc/alertmanager/secrets/discord_webhook_security
        # Text in {{ }} is filled in from the alerts of the group.
        title: '{{ .CommonLabels.alertname }}: {{ .Status | toUpper }}'
        message: |
          {{ range .Alerts -}}
          • {{ .Annotations.description }}
          {{ end }}

  # The receivers security-critical, infra and infra-critical follow the
  # same pattern, each with the address of its channel.
```

For planned work there are silences. A silence mutes the alerts that match a set of
labels for a limited time. Alertmanager's web interface shows the alerts that are
active at the moment and the silences in place.

## Why Alertmanager

Prometheus evaluates alert rules but sends no notifications. It hands its alerts to
Alertmanager, which is part of the same project. The `alerting` section of the
Prometheus configuration names the Alertmanager to use.

Alertmanager suits the lab for more than that reason:

- **One path for every alert.** Loki sends the alerts of its log rules to the same
  Alertmanager, and Falcosidekick has an output for it. Grouping, routing and silences
  are set up once and apply to metrics, logs and runtime events alike.
- **The routing is one text file.** It is kept in a repository. A command-line tool,
  `amtool`, comes in the same container image. It checks the file and shows which
  receiver an alert would reach, before the file is in use.
- **Little to run.** Alertmanager is a single program. The only data it keeps is the
  silences and a record of the notifications it has sent.

The cost is that Alertmanager only delivers. Nobody confirms a notification, and an
alert that nobody reacts to is not passed on to someone else. For a lab run by one
person, that is acceptable.

The larger weakness is that Alertmanager cannot report its own failure. The next section
deals with that.

## When alerting itself fails

If the server that runs Prometheus and Alertmanager stops, or loses power or its
internet connection, no notification can be sent. From outside, that looks the same as
a day on which nothing went wrong.

The answer is a dead-man switch: a signal that is sent all the time, and a service
outside the lab that reacts when the signal stops.

### An alert that always fires

One rule in Prometheus fires all the time. By convention it is named `Watchdog`:

```yaml
# A Prometheus rule file
- alert: Watchdog
  # vector(1) always returns a result, so this alert never ends.
  expr: vector(1)
  labels:
    # Labels like any others. The route below matches on source.
    severity: none
    source: deadman
```

In Alertmanager, the first route sends this alert to a receiver of its own. The receiver
is a webhook: Alertmanager makes an HTTP request to an address. The address belongs to a
hosted check service (the lab uses healthchecks.io). Such a service expects a request at
regular intervals, called a ping, and sends a notification of its own when the pings
stop.

```yaml
# alertmanager.yml: one more route and one more receiver
route:
  routes:
    # First in the list, so that no other route takes this alert.
    - matchers: ['alertname="Watchdog"', 'source="deadman"']
      receiver: deadman
      group_by: [alertname]
      # Send the first ping at once.
      group_wait: 0s
      # Look at the group again every minute, so that the pings resume
      # quickly after an interruption.
      group_interval: 1m
      # The reminder is the ping: one request about every 5 minutes.
      repeat_interval: 5m

receivers:
  - name: deadman
    webhook_configs:
      # The file holds the ping address of the check.
      - url_file: /etc/alertmanager/secrets/ping_url
        # No request when the alert ends. A Watchdog that stops firing
        # has to stop the pings, not send one more.
        send_resolved: false
        # The service needs the request, not the list of alerts.
        max_alerts: 1
```

The check expects a ping every 5 minutes and allows 15 minutes of delay. After 20
minutes without one it reports the lab as down, by email and by a push notification to a
phone. Neither depends on Discord.

A ping arrives only when the whole chain works: the server has power, Prometheus
evaluates its rules, Alertmanager routes the alert, and the request reaches the
internet. A break anywhere stops the pings.

Add the route before the rule. A `Watchdog` that fires while Alertmanager has no route
for it falls to the top route and is posted like any other alert.

### A channel that fails without a sign

One gap remains. Discord is the only place the notifications go. If its webhook were
deleted, or Discord could not be reached, Alertmanager would still send its pings. The
check would report that all is well while no notification arrived.

Alertmanager counts the notifications it could not deliver, for each kind of receiver,
in the metric `alertmanager_notifications_failed_total`. Prometheus collects
Alertmanager's metrics like those of any other service. This version of the rule
replaces the one above and uses that number to stop the `Watchdog` on purpose:

```yaml
# A Prometheus rule file
- alert: Watchdog
  # Fires all the time, except when a Discord notification has failed
  # in the last 15 minutes. "X unless on() Y" returns X only while Y
  # returns nothing.
  expr: >
    vector(1) unless on()
    (sum(increase(
      alertmanager_notifications_failed_total{integration="discord"}[15m]
    )) > 0)
  labels:
    severity: none
    source: deadman
```

The number rises only when Alertmanager tries to send something, so a broken webhook
shows with the first alert that cannot be delivered. Alertmanager keeps trying for as
long as that alert lasts, and each failure keeps the `Watchdog` off for another 15
minutes. The pings stay away, and the check service reports the problem over its own
channels.

Without Alertmanager's metrics in Prometheus, the second half of the rule never returns
anything, and the `Watchdog` behaves like the simple version.

### Test it with a silence

A dead-man switch has to be tested, because its failure would also be silent. The test
needs no outage. A silence on the `Watchdog` stops the pings in the same way a broken
server would.

```bash
# Silence the Watchdog for 25 minutes. "alertmanager" is the name of
# the container, and 9093 is Alertmanager's port.
docker exec alertmanager amtool silence add alertname=Watchdog \
  --duration=25m --comment="Dead-man switch test" \
  --alertmanager.url=http://localhost:9093
```

The check reports "down" 20 minutes after the last ping. When the silence ends, the next
ping goes out within a minute and the check reports "up" again.

The second condition of the rule, the failed Discord notifications, is covered by unit
tests of the rule, which run with Prometheus's `promtool test rules`. It has not been
tested by breaking the webhook.

Outside of a test, the `Watchdog` is never silenced. The last ping can be a few minutes
old, so even a silence shorter than 20 minutes can report the lab as down.

## Notes from running it

### The first matching route wins

An alert takes the first route whose matchers all match. The routes below it are not
looked at, unless the route sets `continue: true`. The order therefore runs from narrow
to broad. In the lab it is: the dead-man switch, the vulnerability scanner, runtime
security events, and last every other critical alert.

The scanner is [Trivy](/lab/trivy/). Its findings become alerts through rules in
Prometheus, and its three routes show why the order matters:

```yaml
# alertmanager.yml, inside "route:"
routes:
  # 1. A secret found in a repository: critical, with a daily reminder.
  - matchers: ['alertname="TrivySecretFound"']
    receiver: security-critical
    repeat_interval: 24h

  # 2. A problem with the scan itself. =~ compares with a regular
  #    expression: every alert whose name starts with "TrivyScan".
  - matchers: ['alertname=~"TrivyScan.*"']
    receiver: security
    repeat_interval: 4h

  # 3. Everything else from the scanner: new findings, as one digest.
  #    This pattern also matches the alerts above, so it comes last.
  - matchers: ['alertname=~"Trivy.*"']
    receiver: security-digest
    group_by: [alertname, severity]
    group_wait: 2m
    group_interval: 10m
    repeat_interval: 168h
```

`amtool` shows where an alert would end up, without sending anything:

```bash
# Which receiver gets an alert with these labels?
docker exec alertmanager amtool config routes test \
  --config.file=/etc/alertmanager/alertmanager.yml \
  alertname=TrivySecretFound severity=critical
```

```text title="Expected output"
security-critical
```

### One message for many alerts

A weekly scan can raise an alert for each image at once. The third route above collects
them: it groups by alert name and severity, and it waits two minutes before the first
notification so that the alerts of one scan arrive together.

The receiver's message lists at most eight of them and points to a Grafana dashboard for
the rest. Discord limits the text of such a message to 4,096 characters, and
Alertmanager cuts off whatever is longer.

```yaml
# alertmanager.yml, inside "receivers:"
- name: security-digest
  discord_configs:
    - webhook_url_file: /etc/alertmanager/secrets/discord_webhook_security
      title: '{{ .CommonLabels.alertname }}: {{ .Status | toUpper }}'
      message: |
        {{ len .Alerts.Firing }} firing, {{ len .Alerts.Resolved }} resolved.
        {{ range $i, $alert := .Alerts }}{{ if lt $i 8 }}
        • **{{ $alert.Labels.repo }}**: {{ printf "%.220s" $alert.Annotations.description }}
        {{ end }}{{ end }}
        {{ if gt (len .Alerts) 8 }}Showing the first 8. The dashboard has the full list.{{ end }}
```

The message is a Go template, the text format Alertmanager uses for notifications.
`.Alerts` is the list of alerts in the group. `lt $i 8` keeps the first eight, and
`printf "%.220s"` shortens each description to 220 characters. `repo` is a label that
the lab's scan rules put on their alerts.

### A reminder only when something can have changed

`repeat_interval` sets how long Alertmanager waits before it sends the same
notification again. Its default is 4 hours, and the lab's top route uses 2 hours.

For some alerts, even that only repeats what is already known. Those routes set a
longer interval:

| Alert | Reminder | Reason |
|---|---|---|
| Most alerts | 2 hours | The value of the top route |
| Low memory on a server, as a warning | 12 hours | It changes slowly, and the critical level has an alert of its own |
| A daily job that failed | 24 hours | It cannot recover before its next run |
| New findings of the weekly scan | 168 hours | Nothing changes before the next scan |

### Keep the notification record longer than the longest reminder

Alertmanager knows what it has already sent from its record of notifications. It keeps
that record for 120 hours (five days) by default. With a reminder interval longer than
that, the record is gone before the reminder is due, and the reminder goes out early:
after five days, not seven.

Alertmanager says so when it starts:

```text
repeat_interval is greater than the data retention period. It can lead to
notifications being repeated more often than expected.
```

With a weekly reminder of 168 hours, the lab keeps the record for 336 hours, twice as
long:

```yaml
# docker-compose.yml
services:
  alertmanager:
    # 0.28 or later, for the address files in the next note.
    image: prom/alertmanager:<version>
    ports:
      # Web interface and API. By default it asks for no login, so limit
      # who can reach this port.
      - "9093:9093"
    volumes:
      - ./alertmanager.yml:/etc/alertmanager/alertmanager.yml:ro
      # One file per webhook address. See the next note.
      - ./secrets:/etc/alertmanager/secrets:ro
      # Silences and the notification record. A named volume keeps them
      # when the container is replaced.
      - alertmanager-data:/alertmanager
    command:
      # "command" replaces the image's own arguments, so the first two
      # have to be repeated here.
      - '--config.file=/etc/alertmanager/alertmanager.yml'
      - '--storage.path=/alertmanager'
      # Default: 120h.
      - '--data.retention=336h'

volumes:
  alertmanager-data:
```

### Webhook addresses are secrets

Whoever has a Discord webhook address can post to that channel, and whoever has the ping
address of the check can keep it reporting "up". Neither belongs in the configuration
file.

Both kinds of receiver can read their address from a file: `webhook_url_file` for
Discord and `url_file` for a webhook. Each file holds only the address. The
configuration file then holds no secret and can be kept in a repository, and the
`secrets` folder stays out of it.

The Compose file above mounts that folder read-only. The official image runs
Alertmanager as the user `nobody`, so the files have to be readable by that user. Both
options need Alertmanager 0.28 or later.

### Check the file before a reload

Alertmanager reads its configuration again on `POST /-/reload`, without a restart. A
file with a mistake is not applied. The request answers with status 500 and the reason,
and Alertmanager keeps running with the previous configuration.

The order is: put the new content in place, check it, then load it.

```bash
# 1. Copy the new content into the existing file.
cp alertmanager.new.yml alertmanager.yml

# 2. Check the file inside the running container.
docker exec alertmanager amtool check-config /etc/alertmanager/alertmanager.yml

# 3. Load it. Success prints nothing. A rejected file prints the reason.
curl -X POST http://localhost:9093/-/reload
```

Afterwards, the metric `alertmanager_config_last_reload_successful` is 1 when the last
reload worked and 0 when it did not.

Step 1 is a copy for a reason. Docker mounts a single file by its identity on disk (its
inode), not by its name. Most editors, `sed -i` and `git pull` save by writing a new
file under the old name. The container then still holds the old file, and both the check
and the reload read the old content without any error.

`cp` writes into the existing file, so the container sees the change.
