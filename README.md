# From supplier email to a verified Xero draft

An accounts payable integration case study by **Shawn7702**. I led the delivery of a workflow that project and finance teams use to move supplier invoices from Outlook into monday.com and then into Xero. Finance retains control of when a bill enters the ledger. A file delivered twice, a revised invoice, and a lost API response each require a different decision.

**[Try the interactive workflow](https://shawn7702.github.io/invoice-workflow-case-study/)**

[![Animated preview: supplier email, attachment extraction, monday.com review, Finance release, and verified Xero draft](invoice-workflow.gif)](https://shawn7702.github.io/invoice-workflow-case-study/)

Follow a fictional invoice through email intake, attachment and field extraction, board upload, project and finance review, then Make validation, Xero draft verification and board write-back. Switch between the normal handoff, duplicate attachment, revised invoice and lost Xero response. The browser runs a local simulation: extraction values are preset, nothing is uploaded, and no external systems are called.

## Run the Python demo

The [offline demonstration](workflow.py) generates a fictional invoice PDF, receives it twice, and loses the reply after creating a draft. Run it to see whether a retry creates a second bill. Python 3.9+ with SQLite is sufficient.

```sh
python3 workflow.py
python3 -m unittest -v
```

Expected final line:

```text
Recovered bill 1: NZD 115.00, DRAFT. Attachment verified. Board: Done.
```

## Production workflow

```mermaid
flowchart LR
    A[Outlook mailbox] --> B[Scheduled Python intake on macOS]
    B <--> S[(SQLite receipt history and file bindings)]
    B --> C[Invoice and original PDF on monday.com]
    B --> E[Intake exceptions for review]
    C --> F[Finance releases a reviewed row]
    F --> M[Make validates the row and target company]
    M --> X[Xero draft bill and PDF]
    X --> V[Read back bill and compare attachment bytes]
    V --> W[Write Xero link and sync outcome to monday.com]
```

I worked with project staff on intake and invoice review, and with Finance on the release step, supporting documents and recovery instructions. I also investigated live discrepancies and prepared the operational handover. A useful distinction in those discussions was what the word *paid* means: a board row can describe an actual bank payment while its Xero draft is still awaiting review. Sync completion, approval and bank reconciliation are separate events.

## Three design decisions

| Situation | Decision | Why it matters |
| --- | --- | --- |
| Two people forward the same PDF under different filenames | Keep the receipt trail and identify the original by its SHA-256 digest. | Both emails can be accounted for while staff work from one invoice row. |
| The supplier sends different bytes with the same invoice number | Check invoice identity again at the accounting boundary and surface conflicting records for review. | File hashes alone cannot detect a revised commercial claim. |
| A bill exists but its attachment or confirmation is missing | Preserve the bill identity, read back what the destination actually saved and reconcile the existing record. | A retry at the wrong step can duplicate a liability or mark a row complete before the document is usable. |

## What the demo proves

The [six tests](test_workflow.py) exercise repeated delivery, changed receipt contents, recovery after a process restart, a revised PDF, an attachment mismatch and attempted changes to an existing draft. The demo uses local SQLite tables as stand-ins for the mailbox receipt log, board and ledger. Its unique row reference makes it possible to reproduce the lost-reply case deterministically. The deployed integration uses separate systems with independent failure modes and sometimes needs human reconciliation.

The public code and fixtures were written for this case study. All names, documents and transactions in the demo are fictional. The [engineering case study](CASE-STUDY.md) covers the operational decisions and limits of the deployed workflow.
