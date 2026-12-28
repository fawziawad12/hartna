// The short guide on somebody's first visit to their account: three cards, each with the camera on what it is about.
// It shows once per account in a browser; leaving Instagram for the phone's browser carries that along (GUIDED in the address).
import { CLOTHES, COMMENT_REWARD, CURRENCY, OVERTIME_HOURS, SHIFT_HOURS, SHOP, fmt } from './economy.js';

export const GUIDED = 'guided';

const price = (n) => `${fmt(n)} ${CURRENCY.emoji}`;
const item = (key) => SHOP.find((i) => i.key === key);
const line = (emoji, name, note) => `<li><i>${emoji}</i><span><b>${name}</b>${note}</span></li>`;

const CARDS = {
  house: { title: '🏠 هاد بيتك', body: () => '<p>البيت اللي عليه السهم إلك، واسمك مكتوب فوقه.</p>' },
  apartment: { title: '🔑 هاي شقتك', body: (n) => `<p>الشباك المضوّي إلك. رقم شقتك ${n}، واسمك مكتوب تحته.</p>` },
  money: {
    title: '🪙 كيف تجمع فلوس',
    body: () => `<p>هاي شخصيتك، وبتشتغل لحالها ${SHIFT_HOURS} ساعات كل يوم.</p>
      <p>كل ما تفوت عالموقع بتشتغل <b>${OVERTIME_HOURS} ساعات زيادة</b>. وكل تعليق عنا بيعطيك ${price(COMMENT_REWARD)}.</p>`,
  },
  shop: {
    title: '🛍️ شو تشتري',
    body: () => `<ol>
      ${line('👕', 'أواعي', `من ${price(Math.min(...CLOTHES.filter((c) => c.price).map((c) => c.price)))}`)}
      ${['stall', 'shop'].map((k) => line(item(k).emoji, item(k).ar, `${price(item(k).price)}، وبعدها +${price(item(k).incomePerHour)} بكل ساعة شغل`)).join('')}
    </ol><p>كلهم بزر «المتجر» تحت.</p>`,
  },
};

export class Guide {
  // show(card): puts the camera on what the card is about; done(): the way back to the city
  constructor(el, { show, done }) {
    Object.assign(this, { el, show, done, cards: null });
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-next]')) this.next();
      else if (e.target.closest('[data-skip]')) this.close();
    });
  }

  get isOpen() {
    return !!this.cards;
  }

  // home: { type: 'house' } or { type: 'apartment', ref }; somebody without one starts at the second card
  open(home) {
    this.home = home;
    this.cards = [...(home ? [home.type] : []), 'money', 'shop'];
    this.at = -1;
    document.body.classList.add('guiding');
    this.el.hidden = false;
    this.el.classList.add('show');
    this.next();
  }

  next() {
    const key = this.cards[++this.at];
    if (!key) return this.close();
    const last = this.at === this.cards.length - 1;
    const { title, body } = CARDS[key];
    this.show(key);
    this.el.innerHTML = `<h2 id="guide-title" tabindex="-1">${title}</h2>
      ${body(this.home?.ref)}
      <div class="g-foot">
        <button class="gold" data-next>${last ? 'يلا نبلّش' : 'التالي'}</button>
        ${last ? '' : '<button class="ghost" data-skip>تخطّي</button>'}
        <span aria-label="بطاقة ${this.at + 1} من ${this.cards.length}">${this.at + 1} / ${this.cards.length}</span>
      </div>`;
    this.el.querySelector('h2').focus({ preventScroll: true });
  }

  close() {
    this.cards = null;
    document.body.classList.remove('guiding');
    this.el.classList.remove('show');
    this.el.hidden = true;
    this.done();
  }
}
