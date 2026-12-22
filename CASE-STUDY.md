# Design notes: moving an invoice from email to the accounts

These notes explain the design choices behind the demonstration in this repository.

## Separate intake from posting

Intake records what arrived and makes missing or unusable documents visible. A reviewer checks the details and finance approves the invoice. Only then does the integration create a draft, attach the original PDF, check the result and write the outcome back. Payment stays with finance.

## Make every retry safe

Each invoice has a stable identity before anything is written to the accounting software. If a response is lost, the workflow looks for the existing draft and continues from it instead of creating a second bill. If there is no clear match, the item goes to a person for review. The Python example reproduces this case and tests it.

## Verify what was saved

The workflow reads the draft and its attachment back, then compares them with the original invoice before marking the item complete.
