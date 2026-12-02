# Engineering an invoice handoff across three systems

## Where the handoff breaks

A supplier sends an invoice to someone on the project team. Two colleagues might forward it independently. Finance needs the original, the correct paying entity and enough context to decide when to release it. Once Finance releases the row, the integration must explain which accounting record it produced, including when an upstream API returns success and the next call fails.

I separated intake from posting. Intake records what arrived and makes missing or unusable documents visible. Project staff check the commercial details. Finance releases a reviewed row, and the accounting integration creates a draft, attaches the source PDF, checks the result and writes the link back. Approval and actual payment remain with Finance and the accountant.

## A failure worth designing for

During operation, a draft and its PDF could both be present in the accounting system while the board still showed a sync error. The failure occurred during the subsequent verification read. Asking someone to submit the invoice again would repeat the highest-impact step while answering none of the outstanding questions.

The recovery begins with the saved bill identity. Check the entity, supplier, invoice number and amount. Open the existing attachment and verify the original before correcting the board outcome. When creation itself has an unknown outcome and the system cannot establish a unique match, leave the item in review. The demo models a related failure by dropping the response immediately after draft creation and reopening the database before retrying.

## An attachment has more than one success condition

An uploaded PDF could be stored successfully while a colleague with ordinary board permissions still could not open it. An administrator's preview missed that failure. I included native attachment registration, file read-back and a contributor access check in the operational acceptance criteria. File integrity and a staff member's ability to retrieve the document answer different questions.

## What I would change in a second deployment

The scheduled intake depends on a logged-in workstation and its authenticated connectors. The cloud posting scenario can still process existing board rows while new email accumulates. That makes posting activity a poor health signal for intake.

For a future migration I would run intake under a company-managed identity, retain the last scanned mail position and existing file-to-row bindings, and alert externally if a scheduled run fails to report. During cutover only one intake worker should publish. A mailbox-to-board reconciliation across the cutover window would verify continuity before retiring the workstation.

## How I describe the work on a résumé

- Led a multi-department accounts payable integration across Outlook, monday.com, Make and Xero, from invoice intake through verified draft creation and operational handover.
- Designed attachment-level deduplication, recovery from uncertain writes and source-file verification so staff could investigate exceptions without blindly retrying financial transactions.
