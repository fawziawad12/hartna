import { GIFTS } from './economy.js';

// The wheel that shows which gift somebody got out of the box in the square. The server has already decided when it starts to
// turn: take() asks for the gift and resolves with the new profile, whose `gift` is a key of GIFTS.
// won(profile): the wheel has stopped. go(): they want to choose their clothes now.
const SPIN = 4200; // ms
const TURNS = 5;
const SLICE = 360 / GIFTS.length;

export class GiftWheel {
  constructor(el, { take, won, go }) {
    Object.assign(this, { el, take, won, go });
    this.isOpen = false;
  }

  open() {
    this.isOpen = true;
    this.busy = false;
    this.el.hidden = false;
    this.el.innerHTML = `<button class="w-close" aria-label="سكّر">✕</button>
      <h2 id="gift-title" tabindex="-1">🎁 لف العجلة وخذ هديتك</h2>
      <div class="wheel" aria-hidden="true"><div class="disc">${GIFTS.map((g, k) => `<span style="transform:rotate(${k * SLICE}deg)"><i>${g.emoji}</i>${g.ar}</span>`).join('')}</div></div>
      <p aria-live="polite">لفّة وحدة بس لكل ساكن.</p>
      <button class="gold">لف العجلة</button>`;
    this.el.querySelector('.w-close').onclick = () => this.close();
    this.el.querySelector('.gold').onclick = () => this.spin();
    this.el.querySelector('h2').focus();
  }

  close() {
    if (this.busy) return; // the gift is theirs already: let them see it
    this.isOpen = false;
    this.el.hidden = true;
  }

  async spin() {
    if (this.busy) return;
    this.busy = true;
    const [close, title, disc, text, button] = ['.w-close', 'h2', '.disc', 'p', '.gold'].map((s) => this.el.querySelector(s));
    close.hidden = button.disabled = true;
    let profile;
    try {
      profile = await this.take();
    } catch (e) {
      this.busy = close.hidden = button.disabled = false;
      text.textContent = e.message;
      return;
    }
    const k = GIFTS.findIndex((g) => g.key === profile.gift);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // stops somewhere inside the gift's slice, not always in its middle
    const angle = TURNS * 360 - k * SLICE + (Math.random() - 0.5) * SLICE * 0.6;
    await disc.animate([{ transform: 'rotate(0)' }, { transform: `rotate(${angle}deg)` }], { duration: calm ? 1 : SPIN, easing: 'cubic-bezier(.12,.7,.12,1)', fill: 'forwards' }).finished;
    const g = GIFTS[k];
    title.textContent = `🎉 ${g.won}`;
    text.textContent = g.note;
    this.busy = close.hidden = button.disabled = false;
    button.textContent = g.go || 'تمام';
    button.onclick = () => {
      this.close();
      if (g.go) this.go();
    };
    this.won(profile);
  }
}
