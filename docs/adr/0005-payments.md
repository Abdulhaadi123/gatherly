# ADR 0005: Payments: how ticket money moves (OPEN)

Status: **open, needs a business decision before Phase 3**

## Context

Paid events need a way to collect money from attendees and pay hosts (85% share). The reference app uses
"Request a ticket, pay once approved", so a person approves before money moves. The data model supports every option below.

## Options

| Option                    | How                                                                    | Pros                                 | Cons                                        |
| ------------------------- | ---------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------- |
| A. Manual verification    | User transfers to a platform account and uploads proof; admin verifies | No gateway needed, fastest to launch | Admin workload grows with volume, slower UX |
| B. Local wallet / gateway | A Pakistan-capable provider handles payment and sends webhooks         | Automatic, scalable                  | Onboarding, fees, merchant approval         |
| C. Hybrid                 | A at launch, B once volume justifies it                                | Low risk start                       | Two flows to maintain for a while           |

## Recommendation

Option C. Start with manual verification for the soft launch (Phase 3-4, few events), build the gateway
integration behind the same `Payment` interface for the public launch. Provider availability must be
confirmed for the launch country before choosing B.

## What does not depend on the decision

Registration flow, ledger, 85/15 split (setting `platform_fee_bps`), host payout accounts, refunds, admin queues.

## Built (2026-12-22)

The first half of option C is built: manual bank or wallet transfer with a receipt, checked by finance. **The
business still has to confirm this choice**, and which gateway (if any) comes later.
