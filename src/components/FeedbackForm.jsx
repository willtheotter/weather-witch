import { useId, useState } from 'react';
import { hasBackend, sendFeedback } from '../api/backend.js';

const TOPICS = [
  ['problem', 'Something’s wrong'],
  ['idea', 'An idea'],
  ['data', 'Data or accuracy'],
  ['other', 'Something else'],
];
const MAX = 2000;

/** The About page's feedback form. Posts to the Worker's /feedback route. */
export default function FeedbackForm() {
  const id = useId();
  const [form, setForm] = useState({ topic: 'problem', message: '', contact: '', website: '' });
  const [state, setState] = useState({ status: 'idle', error: null });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (!hasBackend) return <p className="aside">Feedback isn’t available in this build.</p>;

  if (state.status === 'sent') {
    return (
      <div className="feedback-sent" role="status">
        <p>Thank you. Your message is in.</p>
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setForm({ topic: 'problem', message: '', contact: '', website: '' });
            setState({ status: 'idle', error: null });
          }}
        >
          Send another
        </button>
      </div>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    setState({ status: 'sending', error: null });
    try {
      await sendFeedback(form);
      setState({ status: 'sent', error: null });
    } catch (err) {
      setState({ status: 'idle', error: err.message });
    }
  };

  return (
    <form className="feedback-form" onSubmit={submit} aria-describedby={`${id}-note`}>
      <label htmlFor={`${id}-topic`}>What’s it about?</label>
      <select id={`${id}-topic`} value={form.topic} onChange={set('topic')}>
        {TOPICS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>

      <label htmlFor={`${id}-message`}>Your message</label>
      <textarea
        id={`${id}-message`}
        value={form.message}
        onChange={set('message')}
        rows={5}
        maxLength={MAX}
        required
        aria-describedby={`${id}-count`}
      />
      <span id={`${id}-count`} className="aside feedback-count">
        {form.message.length} of {MAX} characters
      </span>

      <label htmlFor={`${id}-contact`}>
        Email for a reply <span className="aside">(optional)</span>
      </label>
      <input id={`${id}-contact`} type="email" value={form.contact} onChange={set('contact')} autoComplete="email" maxLength={200} />

      {/* Left empty by people; bots fill it in. Hidden from view and from screen readers. */}
      <div className="feedback-trap" aria-hidden="true">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} />
      </div>

      <p id={`${id}-note`} className="aside">
        We keep your message, its topic and the email if you give one. Nothing else about you.
      </p>
      {state.error && (
        <p className="feedback-error" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="play" disabled={state.status === 'sending'}>
        {state.status === 'sending' ? 'Sending…' : 'Send feedback'}
      </button>
    </form>
  );
}
