'use client';

import { useActionState } from 'react';

export type ActionState = { error?: string; ok?: string } | undefined;
export type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** Form bound to a server action that shows the returned error or confirmation message. */
export function ActionForm({
  action, children, className, confirm,
}: { action: FormAction; children: React.ReactNode; className?: string; confirm?: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {state?.error ? <p role="alert" className="mb-3 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">{state.error}</p> : null}
      {state?.ok ? <p role="status" className="mb-3 rounded-lg border border-good/40 bg-good/10 px-3 py-2 text-sm text-good">{state.ok}</p> : null}
      <fieldset disabled={pending} className="contents">{children}</fieldset>
    </form>
  );
}
