import tempfile
import unittest
from pathlib import Path

from workflow import NeedsReview, connect, push_reviewed, receive, sample_invoice


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "example.db"
        self.db = connect(self.path)
        self.addCleanup(lambda: self.db.close())
        self.pdf = sample_invoice()
        self.row = receive(self.db, "mail-1", "part-1", self.pdf)
        self.fields = ("Example Property Co", "Example Workshop", "SAMPLE-042", 11500)

    def test_forward_preserves_both_receipts_and_one_row(self):
        self.assertEqual(receive(self.db, "mail-2", "part-2", self.pdf), self.row)
        self.assertEqual(receive(self.db, "mail-2", "part-2", self.pdf), self.row)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM receipts").fetchone(), (2,))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM board").fetchone(), (1,))

    def test_changed_source_requires_review(self):
        with self.assertRaises(NeedsReview):
            receive(self.db, "mail-1", "part-1", b"changed source bytes")

    def test_lost_reply_then_restart_verifies_existing_draft(self):
        with self.assertRaises(TimeoutError):
            push_reviewed(self.db, self.row, *self.fields, lose_reply=True)
        self.db.close()
        self.db = connect(self.path)
        self.assertEqual(self.db.execute("SELECT stage FROM board").fetchone(), ("Verifying",))
        original_id, = self.db.execute("SELECT id FROM bills").fetchone()
        self.assertEqual(push_reviewed(self.db, self.row, *self.fields), original_id)
        self.assertEqual(self.db.execute("SELECT attachment, status FROM bills").fetchall(), [(self.pdf, "DRAFT")])
        self.assertEqual(self.db.execute("SELECT stage FROM board").fetchone(), ("Done",))

    def test_revised_pdf_with_existing_invoice_number_requires_review(self):
        push_reviewed(self.db, self.row, *self.fields)
        other = receive(self.db, "mail-2", "part-1", self.pdf + b"\n% revision\n")
        with self.assertRaises(NeedsReview):
            push_reviewed(self.db, other, *self.fields[:3], 12700)
        self.assertEqual(self.db.execute("SELECT cents FROM bills").fetchall(), [(11500,)])

    def test_mismatched_attachment_is_preserved_for_review(self):
        bill_id = push_reviewed(self.db, self.row, *self.fields)
        with self.db:
            self.db.execute("UPDATE bills SET attachment = ? WHERE id = ?", (b"unexpected", bill_id))
        with self.assertRaises(NeedsReview):
            push_reviewed(self.db, self.row, *self.fields)
        self.assertEqual(self.db.execute("SELECT stage FROM board").fetchone(), ("Verifying",))
        self.assertEqual(self.db.execute("SELECT attachment FROM bills").fetchone(), (b"unexpected",))

    def test_review_change_cannot_overwrite_draft(self):
        push_reviewed(self.db, self.row, *self.fields)
        with self.assertRaises(NeedsReview):
            push_reviewed(self.db, self.row, *self.fields[:3], 1)
        self.assertEqual(self.db.execute("SELECT cents FROM bills").fetchone(), (11500,))


if __name__ == "__main__":
    unittest.main()
