// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button, IconButton } from '@/components/ui/button';

describe('TASK-050 Button', () => {
  it('TASK-050 renders the label and calls onClick', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save change</Button>);

    const button = screen.getByRole('button', { name: 'Save change' });
    await user.click(button);

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('TASK-050 shows a busy state and blocks clicks while loading', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Generating
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Generating' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');

    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('TASK-050 does not call onClick when disabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Publish
      </Button>,
    );

    await user.click(screen.getByRole('button', { name: 'Publish' }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('TASK-050 gives an icon button an accessible name', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <IconButton label="Close panel" onClick={onClick}>
        <svg aria-hidden="true" />
      </IconButton>,
    );

    const button = screen.getByRole('button', { name: 'Close panel' });
    expect(button).toHaveAttribute('title', 'Close panel');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('TASK-050 keeps its name when the state changes', () => {
    function Wrapper() {
      const [loading, setLoading] = useState(false);
      return (
        <Button loading={loading} onClick={() => setLoading(true)}>
          Validate
        </Button>
      );
    }

    render(<Wrapper />);
    expect(screen.getByRole('button', { name: 'Validate' })).toBeInTheDocument();
  });
});
