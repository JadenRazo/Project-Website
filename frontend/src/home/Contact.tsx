import { memo, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import SiteText from '../components/website/SiteText';
import { useSiteContent } from '../lib/site-content';
import { Slope, useToy } from './parts';
import { JUMP, startPit } from './toys';

const EMPTY = { name: '', email: '', message: '', website: '' };

/** Lies still until the toy fills it. Without JavaScript, and with reduced motion, it stays like this. */
const Pit = memo(function Pit() {
  const html = ['blue', 'red', 'yellow', 'green', 'pink', 'violet', 'white', 'sky', 'blue', 'red', 'yellow']
    .map(
      (kind, i) =>
        `<i class="m ${kind}" style="left:${+(3 + i * 8.8).toFixed(1)}%;bottom:0;width:${[40, 54, 46, 60][i % 4]}px"></i>`,
    )
    .join('');
  return (
    <div className="pit" data-toy="pit">
      <i className="pipe" />
      <div className="balls" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
});

export default function Contact() {
  const ref = useToy<HTMLElement>(startPit);
  const copy = useSiteContent()['contact-home'];
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState<'open' | 'sending' | 'sent' | 'failed'>('open');
  const [ready, setReady] = useState(false);
  const fields = useRef<HTMLFormElement>(null);
  const sending = state === 'sending';

  /* The page can be read before this code runs. Until then the button is off, because the browser would put the message into
     the address of the page. What someone has typed by then is taken over. */
  useEffect(() => {
    const typed = new FormData(fields.current!);
    setForm((now) => ({ ...now, ...(Object.fromEntries(typed) as Partial<typeof EMPTY>) }));
    setReady(true);
  }, []);

  const change = ({ target }: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((now) => ({ ...now, [target.name]: target.value }));
    setState((now) => (now === 'sending' ? now : 'open'));
  };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setState('sending');
    try {
      const { api } = await import('../utils/apiConfig');
      const answer = await api.post<{ success?: boolean }>(
        '/api/v1/contact',
        { ...form, subject: '' },
        { skipAuth: true },
      );
      if (answer?.success === false) throw new Error('The message was refused');
      setForm(EMPTY);
      setState('sent');
      ref.current?.dispatchEvent(new Event(JUMP));
    } catch {
      setState('failed');
    }
  };

  return (
    <section ref={ref} className="field contact up" id="contact" aria-labelledby="co-title">
      <Slope kinds={['pink', 'yellow', 'sky']} />
      <div className="wrap two">
        <div>
          <h2 id="co-title">
            <SiteText entry="contact-home" name="title" />
          </h2>
          <p>
            <SiteText entry="contact-home" name="intro" />
          </p>
          <a className="mail" href="mailto:contact@jadenrazo.dev">
            <SiteText entry="copy-home-contact-1" name="text516138999d68589f" />
          </a>
          <p className="links">
            <a className="go" href="https://www.linkedin.com/in/JadenRazo">
              <SiteText entry="copy-footer-1" name="textdd84425b72da12c6" />
            </a>
            <a className="go" href="https://github.com/JadenRazo">
              <SiteText entry="copy-footer-1" name="textf911e414cf6bdfc5" />
            </a>
          </p>
        </div>
        <form ref={fields} onSubmit={send}>
          <label>
            <SiteText entry="contact-home" name="nameLabel" />
            <input name="name" autoComplete="name" required readOnly={sending} value={form.name} onChange={change} />
          </label>
          <label>
            <SiteText entry="contact-home" name="emailLabel" />
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              readOnly={sending}
              value={form.email}
              onChange={change}
            />
          </label>
          <label className="full">
            <SiteText entry="contact-home" name="messageLabel" />
            <textarea
              name="message"
              rows={4}
              required
              readOnly={sending}
              value={form.message}
              onChange={change}
              data-rh-control="contact-home.messageHint"
              placeholder={copy.messageHint}
            />
          </label>
          {/* People never see this field. Programs that fill in everything give themselves away with it. */}
          <div className="sr" aria-hidden="true">
            <input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={change} />
          </div>
          <button className="btn sunny" type="submit" disabled={!ready} aria-disabled={sending}>
            <SiteText entry="contact-home" name="submitCta" />
          </button>
          <noscript>
            <p className="sent">This form needs JavaScript. Please write to the email address on this page.</p>
          </noscript>
          <p className="sent" role="status">
            {sending && <SiteText entry="copy-home-contact-1" name="text286a3af7348e8312" />}
            {state === 'sent' && (
              <>
                <b>
                  <SiteText entry="copy-home-contact-1" name="text0a1f2fbcba7a4924" />.
                </b>{' '}
                <SiteText entry="copy-home-contact-1" name="text1c76b3385ed3ab1d" />
              </>
            )}
            {state === 'failed' && <SiteText entry="copy-home-contact-1" name="failed" />}
          </p>
        </form>
      </div>
      <Pit />
    </section>
  );
}
