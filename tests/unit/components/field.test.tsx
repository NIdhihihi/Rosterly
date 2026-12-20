// @vitest-environment jsdom
import '../../setup/dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ErrorSummary, FormField } from '@/components/ui/field';
import { TextInput, Toggle, WeekdaySelect } from '@/components/ui/inputs';
import { useState } from 'react';

describe('TASK-050 form field', () => {
  it('TASK-050 links the label, hint and error to the control', () => {
    render(
      <FormField
        id="name"
        label="Full name"
        hint="As shown on the team list"
        error="Name is required"
      >
        {(props) => <TextInput {...props} />}
      </FormField>,
    );

    const input = screen.getByLabelText('Full name');
    expect(input).toHaveAttribute('aria-invalid', 'true');

    const describedBy = input.getAttribute('aria-describedby') ?? '';
    expect(describedBy).toContain('name-hint');
    expect(describedBy).toContain('name-error');
    expect(screen.getByText('Name is required')).toHaveAttribute('role', 'alert');
  });

  it('TASK-050 marks a required field for screen readers', () => {
    render(
      <FormField id="code" label="Code" required>
        {(props) => <TextInput {...props} />}
      </FormField>,
    );

    expect(screen.getByText('(required)')).toBeInTheDocument();
  });

  it('TASK-050 error summary lists the fields and takes focus', () => {
    render(
      <ErrorSummary
        items={[
          { id: 'name', message: 'Full name is required' },
          { id: 'code', message: 'Code is too long' },
        ]}
      />,
    );

    const summary = screen.getByRole('alert');
    expect(summary).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Full name is required' })).toHaveAttribute(
      'href',
      '#name',
    );
  });
});

describe('TASK-050 toggle and weekday select', () => {
  it('TASK-050 toggle reports its state to assistive technology', async () => {
    const user = userEvent.setup();
    render(<Toggle id="repair" label="Auto-repair after saved changes" />);

    const toggle = screen.getByRole('switch', { name: 'Auto-repair after saved changes' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(toggle).toBeChecked();
  });

  it('TASK-050 weekday select adds and removes a day', async () => {
    const user = userEvent.setup();

    function Wrapper() {
      const [days, setDays] = useState<number[]>([1]);
      return (
        <WeekdaySelect id="days" value={days} onChange={setDays} labels={{ 1: 'Mon', 2: 'Tue' }} />
      );
    }

    render(<Wrapper />);
    const monday = screen.getByRole('button', { name: 'Mon' });
    const tuesday = screen.getByRole('button', { name: 'Tue' });

    expect(monday).toHaveAttribute('aria-pressed', 'true');
    await user.click(tuesday);
    expect(tuesday).toHaveAttribute('aria-pressed', 'true');

    await user.click(monday);
    expect(monday).toHaveAttribute('aria-pressed', 'false');
  });
});
