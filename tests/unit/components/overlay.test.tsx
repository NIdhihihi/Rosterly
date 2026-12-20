// @vitest-environment jsdom
import '../../setup/dom';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog, Drawer, Modal } from '@/components/ui/overlay';

function ModalHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Reload the roster"
        description="This roster changed in another request."
      >
        <button type="button">Reload</button>
      </Modal>
    </div>
  );
}

describe('TASK-050 modal', () => {
  it('TASK-050 opens as a dialog with its title and closes on Escape', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);

    await user.click(screen.getByRole('button', { name: 'Open dialog' }));
    const dialog = screen.getByRole('dialog', { name: 'Reload the roster' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('This roster changed in another request.')).toBeVisible();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('TASK-050 returns focus to the trigger after closing', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);

    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    await user.click(trigger);
    await user.keyboard('{Escape}');

    expect(trigger).toHaveFocus();
  });

  it('TASK-050 moves focus into the dialog when it opens', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);

    await user.click(screen.getByRole('button', { name: 'Open dialog' }));
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  });
});

describe('TASK-050 confirm dialog', () => {
  it('TASK-050 calls onConfirm and onClose from its buttons', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <ConfirmDialog
        open
        onClose={onClose}
        onConfirm={onConfirm}
        title="Unpublish December 2026?"
        description="The roster returns to DRAFT."
        confirmLabel="Unpublish"
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Unpublish' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('TASK-050 drawer', () => {
  it('TASK-050 renders its title and content as a dialog', () => {
    render(
      <Drawer open onClose={() => {}} title="History">
        <p>No history yet.</p>
      </Drawer>,
    );

    expect(screen.getByRole('dialog', { name: 'History' })).toBeInTheDocument();
    expect(screen.getByText('No history yet.')).toBeVisible();
  });
});
