"""Offline invoice workflow. SQLite tables stand in for the three systems."""

import hashlib
import sqlite3
from decimal import Decimal


def connect(path=":memory:"):
    db = sqlite3.connect(path)
    db.execute("PRAGMA foreign_keys = ON")
    db.executescript("""
        CREATE TABLE IF NOT EXISTS board (
            id INTEGER PRIMARY KEY, fingerprint TEXT UNIQUE NOT NULL,
            original BLOB NOT NULL, stage TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS receipts (
            message TEXT NOT NULL, part TEXT NOT NULL,
            row_id INTEGER NOT NULL REFERENCES board,
            PRIMARY KEY (message, part)
        );
        CREATE TABLE IF NOT EXISTS bills (
            id INTEGER PRIMARY KEY, row_id INTEGER UNIQUE NOT NULL REFERENCES board,
            entity TEXT NOT NULL, supplier TEXT NOT NULL, number TEXT NOT NULL,
            cents INTEGER NOT NULL CHECK (cents > 0), attachment BLOB,
            status TEXT NOT NULL DEFAULT 'DRAFT',
            UNIQUE (entity, supplier, number)
        );
    """)
    return db


class NeedsReview(Exception):
    """A human needs to resolve conflicting source or destination records."""


def fingerprint(content):
    return hashlib.sha256(content).hexdigest()


def receive(db, message, part, original):
    digest = fingerprint(original)
    with db:
        previous = db.execute(
            "SELECT b.id, b.fingerprint FROM receipts r JOIN board b ON b.id = r.row_id "
            "WHERE r.message = ? AND r.part = ?", (message, part)
        ).fetchone()
        if previous:
            if previous[1] != digest:
                raise NeedsReview("Attachment bytes changed for a known receipt")
            return previous[0]
        db.execute(
            "INSERT INTO board(fingerprint, original, stage) VALUES (?, ?, 'Received') "
            "ON CONFLICT(fingerprint) DO NOTHING", (digest, original)
        )
        row_id, = db.execute("SELECT id FROM board WHERE fingerprint = ?", (digest,)).fetchone()
        db.execute("INSERT INTO receipts VALUES (?, ?, ?)", (message, part, row_id))
        return row_id


def push_reviewed(db, row_id, entity, supplier, number, cents, *, lose_reply=False):
    """Simulate Finance releasing one checked row, then reconcile the draft."""
    if not all(s.strip() for s in (entity, supplier, number)) or type(cents) is not int or cents <= 0:
        raise ValueError("Review requires an entity, supplier, number and positive integer cents")
    key = (entity, supplier, number, cents)
    with db:
        # Reserve the write transaction before checking either business identity.
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT original, fingerprint FROM board WHERE id = ?", (row_id,)).fetchone()
        if row is None:
            raise ValueError("Unknown row")
        existing = db.execute(
            "SELECT id, entity, supplier, number, cents FROM bills WHERE row_id = ?", (row_id,)
        ).fetchone()
        if existing:
            if existing[1:] != key:
                raise NeedsReview("The saved draft differs from the reviewed row")
            bill_id = existing[0]
        else:
            duplicate = db.execute(
                "SELECT id FROM bills WHERE entity = ? AND supplier = ? AND number = ?", key[:3]
            ).fetchone()
            if duplicate:
                raise NeedsReview("Another row already has a bill for this supplier invoice")
            bill_id = db.execute(
                "INSERT INTO bills(row_id, entity, supplier, number, cents) VALUES (?, ?, ?, ?, ?)",
                (row_id, *key)
            ).lastrowid
        db.execute("UPDATE board SET stage = 'Verifying' WHERE id = ?", (row_id,))
    if lose_reply:
        raise TimeoutError("The ledger committed the draft before the reply was lost")
    with db:
        db.execute("UPDATE bills SET attachment = ? WHERE id = ? AND attachment IS NULL", (row[0], bill_id))
        saved, = db.execute("SELECT attachment FROM bills WHERE id = ?", (bill_id,)).fetchone()
        if fingerprint(saved) != row[1]:
            raise NeedsReview("Attached bytes differ from the received original")
        db.execute("UPDATE board SET stage = 'Done' WHERE id = ?", (row_id,))
    return bill_id


def sample_invoice():
    """Generate a minimal one-page PDF from entirely fictional details."""
    stream = b"BT /F1 16 Tf 48 730 Td (Example Workshop - SAMPLE-042 - NZD 115.00) Tj ET"
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
    ]
    pdf = bytearray(b"%PDF-1.4\n")
    offsets = []
    for index, obj in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf.extend(b"%d 0 obj\n" % index + obj + b"\nendobj\n")
    start = len(pdf)
    pdf.extend(b"xref\n0 6\n0000000000 65535 f \n")
    for offset in offsets:
        pdf.extend(b"%010d 00000 n \n" % offset)
    pdf.extend(b"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % start)
    return bytes(pdf)


def main():
    db = connect()
    pdf = sample_invoice()
    row = receive(db, "original-message", "attachment-1", pdf)
    forwarded = receive(db, "forwarded-message", "renamed-attachment", pdf)
    print(f"Original and forward mapped to board rows {row} and {forwarded}.")
    reviewed = (row, "Example Property Co", "Example Workshop", "SAMPLE-042", 11500)
    try:
        push_reviewed(db, *reviewed, lose_reply=True)
    except TimeoutError as error:
        print(error)
    bill_id = push_reviewed(db, *reviewed)
    cents, status, stage = db.execute(
        "SELECT cents, status, stage FROM bills JOIN board ON board.id = bills.row_id WHERE bills.id = ?",
        (bill_id,)
    ).fetchone()
    print(f"Recovered bill {bill_id}: NZD {Decimal(cents)/100:.2f}, {status}. Attachment verified. Board: {stage}.")
    db.close()


if __name__ == "__main__":
    main()
