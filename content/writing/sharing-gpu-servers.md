---
title: "Sharing two 8-GPU servers with Slurm"
description: "How one research group splits 16 RTX PRO 6000 cards between a queue and fixed projects, and the four configuration details that mattered most."
date: 2026-12-18
type: "Build Note"
topics:
  - HPC
  - Systems
status: published
---

I administer two GPU servers for a research group at XJTLU. Each has eight NVIDIA RTX PRO 6000 Blackwell cards with 96 GB of memory, two 32-core AMD EPYC 9335 CPUs and about 755 GB of RAM. Some projects need the same cards for months. Other people need one or two cards for a few days.

We serve both needs by splitting the cards: **five go through a Slurm queue and eleven are fixed to projects**. The queue opened to users on 23 November 2026. This note covers the layout, the limits and the details that took the most work to get right.

## Five cards queue, eleven stay fixed

<div class="table-scroll"><img src="/assets/writing/sharing-gpu-servers/overview.svg" width="760" height="478" style="min-width:640px" alt="Node 1 holds a five-card Slurm pool and three fixed cards. Node 2 holds eight fixed cards. Pool users log in to node 1 and submit jobs; monitoring reads both nodes."></div>

Node 1 is where pool users log in and run jobs. GPUs 3–7 form the pool. GPUs 0–2 belong to one project, whose members use them directly. Node 2 is reserved for dedicated projects.

Every fixed card makes the pool smaller. With five cards left, one four-card job leaves a single card for everyone else, so a project needs a real case for its own cards.

A pool user's login session cannot open a GPU. It is for editing code, submitting jobs and reading logs. A training run has to ask Slurm for a card, so the queue always reflects what is running.

## Limits follow the person

Slurm attaches a quality-of-service level to each account, and that level sets the limits:

| Level | Cards at once | Longest job | Queue priority |
| --- | ---: | ---: | --- |
| Faculty | 2 | 7 days | higher |
| Industry partner | 1 | 3 days | lower |
| Interactive session, any level | 1 | 4 hours | scheduled first |

Each card brings a share of 16 CPU threads and about 90 GB of RAM. Without that cap, a job could take every CPU core and leave idle GPUs that nobody can use.

Within a level, people who have used fewer GPU-hours recently go first, and past usage loses half its weight every seven days. Running jobs are never interrupted. Backfill lets a short job use a gap ahead of a large one, which rewards realistic time limits. Anyone who needs four or five cards, or 14 days, asks for an exception with an end date.

## Four details that mattered

### Hidden cards have to be declared

I first listed only the five pool cards in Slurm's configuration. In testing, a job that asked for one card could see four: its own and the three fixed ones. Slurm blocks access only to devices it knows about.

The fix was to declare the fixed cards as a separate resource type that nobody may request:

```ini
# gres.conf (device numbers are examples)
Name=gpu      Type=rtxpro6000 File=/dev/nvidia7
Name=fixedgpu File=/dev/nvidia4
```

Every level then sets `gres/fixedgpu=0`. Slurm now knows the fixed cards exist, and its cgroup device filter hides them from every job.

### Device numbers differ from `nvidia-smi`

The card that `nvidia-smi` calls GPU 3 is `/dev/nvidia7` on this machine. The tool orders cards one way and the driver numbers device files another. Writing the obvious number into the configuration would have handed a project's card to the queue.

I map each card through its PCI address and turn off automatic detection, which would add all eight cards to the pool. The mapping is checked again after a reboot.

### Pairs of cards are not equal

<div class="table-scroll"><img src="/assets/writing/sharing-gpu-servers/topology.svg" width="760" height="402" style="min-width:640px" alt="GPUs 0, 1 and 2 share a PCIe switch on CPU socket 0, with GPU 3 alone. On socket 1, GPUs 4 and 5 share one switch and GPUs 6 and 7 share another."></div>

These servers have no NVLink, so cards talk over PCIe. GPUs 4 and 5 share a switch, and so do 6 and 7. GPU 3 sits on the other CPU socket, and traffic to it crosses the link between sockets.

Slurm's `Links` field normally counts NVLink connections. I use it to describe PCIe distance instead: 2 for the same switch, 1 for the same socket, 0 across sockets. The scheduler can then prefer 4–5 or 6–7 for a two-card job. A five-card job always crosses sockets, so each card may run a little slower than in a four-card job.

### Default memory must match the limits

People often leave out `--mem`. I first set a default per GPU, but Slurm did not apply it when checking the submission. It assumed the whole node's memory, and a one-card interactive job was rejected for exceeding its 90 GB cap.

Setting the default per CPU thread fixed it: 16 threads at 5,625 MB each gives 90,000 MB per card.

## Memory can take down a whole server

Fixed cards need limits too. In October, before node 2 had its memory upgrade, a model server there started six workers that together filled about 208 GB of shared memory. The machine had 251 GB. It stopped responding twice that day, once for about an hour and a half, without ever rebooting.

GPU isolation could not help, because the GPUs were fine. Node 2 now has a cap on the memory all user sessions can take together, reserved memory for each project and protection for system services such as SSH. Pool jobs have a stricter rule: one that exceeds its memory request is stopped without affecting its neighbours.

## Every change has a check and a way back

Other people's work is running on these machines, so a change follows the same steps each time: check the current state, apply the change by script, verify the result and keep a way back.

A temporary reservation shows why. This month one pool card was set aside for a short project:

1. Stop the node from accepting new jobs and let the running ones finish.
2. Move the card from the `gpu` type to `fixedgpu`, so the pool drops from five cards to four.
3. Create a time-limited account that can use only that card.
4. Verify both sides, then let the queue resume.

The account closes itself when the reservation ends. The card does not return by itself: an administrator still runs the restore step once the node is idle.

## What comes next

- **Containers in jobs.** The plan uses Pyxis and Enroot, so people can bring a Docker image without access to the Docker service. The design and scripts are ready, and deployment is next.
- **Automatic return of reserved cards.** The restore step should run at the first idle moment after a reservation expires.
- **Adjusting the split.** Five and eleven was a decision made before anyone had used the queue. A few months of waiting times will show whether it is right.
