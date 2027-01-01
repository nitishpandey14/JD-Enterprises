'use client';

import { useState } from 'react';
import { Rocket } from 'lucide-react';
import { Button, FormField, Input, Modal } from '@jd/ui';

interface PublishConfirmModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  defaultSummary?: string;
  submitting?: boolean;
  onConfirm: (changeSummary: string) => Promise<void>;
}

export function PublishConfirmModal({
  open,
  onClose,
  title = 'Publish Changes to Live Website',
  description = 'Publishing updates the live public JD Enterprises website, creates an immutable version snapshot for rollback, and invalidates cached pages.',
  defaultSummary = 'Updated website content from Admin Panel',
  submitting = false,
  onConfirm,
}: PublishConfirmModalProps) {
  const [summary, setSummary] = useState(defaultSummary);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={() => void onConfirm(summary.trim() || defaultSummary)}
            disabled={submitting}
          >
            <Rocket className="h-4 w-4" />
            <span>{submitting ? 'Publishing...' : 'Confirm & Publish Live'}</span>
          </Button>
        </>
      }
    >
      <FormField
        id="publish-change-summary"
        label="Version History Note"
        required
        hint="Recorded alongside your name and timestamp in CMS Version History."
      >
        <Input
          id="publish-change-summary"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Describe what changed in this publish..."
        />
      </FormField>
    </Modal>
  );
}
