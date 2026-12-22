# From supplier email to a verified draft bill

A demonstration project by **[Yi Xia (Sean)](https://shawn7702.github.io/)**. It shows how I design invoice automation: an email arrives, an LLM reads the invoice, people review it, and only then does a draft bill reach the accounting software. A file delivered twice, a revised invoice and a lost API response each need a different decision.

**[Try the interactive demo](https://shawn7702.github.io/invoice-workflow-case-study/)**

[![Animated preview: supplier email, field extraction, review item, human approval and a verified draft bill](invoice-workflow.gif)](https://shawn7702.github.io/invoice-workflow-case-study/)

Follow a sample invoice from email intake to a verified draft. Switch between the standard path, a duplicate PDF, a revised invoice and a lost reply from the accounting software.

I have built a workflow like this for live business use. That system is confidential, so this repository is a separate demonstration. Every name, amount and file is made up, and nothing connects to a live system.

## Run the Python example

The [offline example](workflow.py) generates an invoice PDF, receives it twice, and loses the reply after creating a draft. Run it to see whether a retry creates a second bill. Python 3.9+ with SQLite is sufficient.

```sh
python3 workflow.py
python3 -m unittest -v
```

Expected final line:

```text
Recovered bill 1: NZD 115.00, DRAFT. Attachment verified. Board: Done.
```

## How it works

```mermaid
flowchart LR
    A[Inbox] --> B[Python intake]
    B <--> S[(Receipt history and file fingerprints)]
    B --> C[Review item with the original PDF]
    B --> E[Exceptions for a person]
    C --> F[Finance approves]
    F --> M[Look for an existing bill]
    M --> X[Draft bill with the PDF attached]
    X --> V[Read back the bill and compare the PDF]
    V --> W[Mark the review item done]
```

People stay in charge of approval and payment throughout.

## Three design decisions

| Situation | Decision | Why it matters |
| --- | --- | --- |
| Two people forward the same PDF under different filenames | Keep the receipt trail and identify the original by its SHA-256 digest. | Both emails can be accounted for while staff work from one item. |
| The supplier sends different bytes with the same invoice number | Check the invoice identity again before writing to the accounts, and hold conflicting records for review. | File hashes alone cannot detect a revised invoice. |
| A bill exists but its attachment or confirmation is missing | Keep the bill identity, read back what was actually saved and reconcile the existing record. | A retry at the wrong step can duplicate a bill, or mark an item complete before the document is usable. |

## What the tests verify

The [six tests](test_workflow.py) cover repeated delivery, changed receipt contents, recovery after a restart, a revised PDF, an attachment mismatch and attempted changes to an existing draft. The Python example uses local SQLite tables as stand-ins for the receipt log, the review list and the ledger. Its unique row reference makes the lost-reply case repeatable.

The [design notes](CASE-STUDY.md) explain the main decisions.
