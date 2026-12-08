(function (global) {
  'use strict';

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const pad = n => String(n).padStart(2, '0');

  const ICON = {
    lock:  '<svg class="i-lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9.5" rx="2.6"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.7" r=".9" fill="currentColor"/></svg>',
    check: '<svg class="i-check" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5.5 12.8l4.2 4.2 8.8-9.6"/></svg>',
    alert: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 5.2a1.1 1.1 0 011.1 1.1v5a1.1 1.1 0 01-2.2 0v-5A1.1 1.1 0 0112 7.2zm0 9.6a1.3 1.3 0 110 2.6 1.3 1.3 0 010-2.6z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  };

  class OtpVerification {
    /**
     * @param {HTMLElement} root
     * @param {object} opts
     *  length        jumlah digit (default 4)
     *  email         teks tujuan yang ditampilkan, mis. "s•••••@gmail.com"
     *  autoSubmit    kirim otomatis saat digit terakhir terisi (default true)
     *  resendSeconds hitung mundur kirim ulang (default 30)
     *  onVerify(code) => Promise<boolean>   WAJIB: panggil API kamu di sini
     *  onResend()     => Promise            panggil API kirim ulang
     *  onContinue()                         dipanggil saat tombol "Continue" ditekan
     */
    constructor(root, opts = {}) {
      this.root = root;
      this.o = Object.assign({
        length: 4,
        email: 's•••••@gmail.com',
        autoSubmit: true,
        resendSeconds: 30,
        title: 'Verify it’s you',
        successTitle: 'You’re verified',
        subtitle: 'Enter the 4-digit code we just sent to',
        successSubtitle: 'Your account has been verified.',
        errorText: 'That code didn’t match. Try again.',
        verifyLabel: 'Verify code',
        verifyingLabel: 'Verifying',
        continueLabel: 'Continue',
        onVerify: async () => false,
        onResend: async () => {},
        onContinue: () => {}
      }, opts);

      this.state = 'idle';
      this.timer = null;
      this.build();
      this.bind();
      this.enter();
      this.startTimer();
    }

    /* ---------- DOM ---------- */
    build() {
      const n = this.o.length;
      let boxes = '';
      for (let i = 0; i < n; i++) {
        boxes += `<div class="otp-box" style="--k:${i}"><span class="dot"></span><span class="caret"></span><span class="bar"></span>
          <input inputmode="numeric" pattern="[0-9]*" maxlength="${n}" autocomplete="${i === 0 ? 'one-time-code' : 'off'}"
                 aria-label="Digit ${i + 1} dari ${n}" data-i="${i}"></div>`;
      }
      this.root.innerHTML = `
      <section class="otp-card" data-state="idle" aria-live="polite">
        <div class="otp-icon" data-anim style="--i:0">
          <svg class="otp-ring" viewBox="0 0 76 76" aria-hidden="true">
            <defs><linearGradient id="otpGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--otp-a1)"/><stop offset="1" stop-color="var(--otp-a2)"/></linearGradient></defs>
            <circle class="track" cx="38" cy="38" r="34"/><circle class="arc" cx="38" cy="38" r="34"/>
          </svg>
          <div class="otp-core">${ICON.lock}${ICON.check}</div>
        </div>
        <h2 class="otp-title" data-anim style="--i:1"></h2>
        <p class="otp-sub" data-anim style="--i:2"></p>
        <div class="otp-boxes" data-anim style="--i:3" role="group" aria-label="Kode verifikasi">${boxes}</div>
        <div class="otp-error"><div><p role="alert">${ICON.alert}<span></span></p></div></div>
        <button class="otp-btn" type="button" data-anim style="--i:4" disabled>
          <span class="fill"></span><span class="label"></span>
        </button>
        <div class="otp-foot" data-anim style="--i:5"></div>
      </section>`;

      const q = s => this.root.querySelector(s);
      this.card = q('.otp-card');
      this.title = q('.otp-title');
      this.sub = q('.otp-sub');
      this.boxWrap = q('.otp-boxes');
      this.boxes = [...this.root.querySelectorAll('.otp-box')];
      this.inputs = this.boxes.map(b => b.querySelector('input'));
      this.errText = q('.otp-error span');
      this.btn = q('.otp-btn');
      this.fill = q('.otp-btn .fill');
      this.label = q('.otp-btn .label');
      this.foot = q('.otp-foot');
      this.setIdleTexts();
    }

    setIdleTexts() {
      this.typeTitle(this.o.title);
      this.sub.innerHTML = `${this.o.subtitle}<strong></strong>`;
      this.sub.querySelector('strong').textContent = this.o.email;
      this.errText.textContent = this.o.errorText;
      this.setLabel(this.o.verifyLabel, false);
    }

    /* huruf muncul satu-satu */
    typeTitle(text) {
      this.title.setAttribute('aria-label', text);
      this.title.innerHTML = '';
      [...text].forEach((ch, i) => {
        const s = document.createElement('span');
        s.className = 'l'; s.textContent = ch; s.style.animationDelay = (i * 28) + 'ms';
        s.setAttribute('aria-hidden', 'true');
        this.title.appendChild(s);
      });
    }

    setLabel(html, animate = true) {
      this.label.innerHTML = html;
      if (!animate) return;
      this.label.classList.remove('swap'); void this.label.offsetWidth; this.label.classList.add('swap');
    }

    /* ---------- event ---------- */
    bind() {
      this.inputs.forEach((inp, i) => {
        inp.addEventListener('focus', () => inp.select());
        inp.addEventListener('keydown', e => this.onKey(e, i));
        inp.addEventListener('input', e => this.onInput(e, i));
        inp.addEventListener('paste', e => {
          e.preventDefault();
          const d = (e.clipboardData.getData('text') || '').replace(/\D/g, '');
          if (d) this.fillFrom(0 + (this.inputs[i].value ? i : i), d);
        });
      });
      this.btn.addEventListener('click', () => {
        if (this.state === 'success') this.o.onContinue(this);
        else if (this.state === 'idle') this.submit();
      });
      this.foot.addEventListener('click', e => { if (e.target.closest('.otp-link')) this.resend(); });
    }

    onKey(e, i) {
      if (this.state !== 'idle') return;
      const k = e.key;
      if (k === 'Backspace') {
        e.preventDefault();
        if (this.inputs[i].value) this.setDigit(i, '');
        else if (i > 0) { this.setDigit(i - 1, ''); this.inputs[i - 1].focus(); }
      } else if (k === 'Delete') { e.preventDefault(); this.setDigit(i, ''); }
      else if (k === 'ArrowLeft' && i > 0) { e.preventDefault(); this.inputs[i - 1].focus(); }
      else if (k === 'ArrowRight' && i < this.inputs.length - 1) { e.preventDefault(); this.inputs[i + 1].focus(); }
      else if (k === 'Enter' && this.value().length === this.o.length) this.submit();
    }

    onInput(e, i) {
      const d = e.target.value.replace(/\D/g, '');
      if (!d) { this.setDigit(i, ''); return; }
      this.fillFrom(i, d);          // juga menangani autofill SMS / multi-karakter
    }

    fillFrom(start, digits) {
      let i = start;
      for (const ch of digits) {
        if (i >= this.inputs.length) break;
        this.setDigit(i, ch); i++;
      }
      const next = Math.min(i, this.inputs.length - 1);
      this.inputs[next].focus();
    }

    setDigit(i, d) {
      if (this.state !== 'idle') return;
      const inp = this.inputs[i], box = this.boxes[i];
      inp.value = d;
      box.classList.toggle('filled', !!d);
      if (d) {
        box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
        this.clearError();
      }
      this.btn.disabled = this.value().length !== this.o.length;
      if (this.btn.disabled === false && this.o.autoSubmit) this.submit();
    }

    value() { return this.inputs.map(x => x.value).join(''); }

    /* ---------- alur ---------- */
    async submit() {
      if (this.state !== 'idle') return;
      const code = this.value();
      if (code.length !== this.o.length) return;

      this.setState('verifying');
      this.setLabel(`<span class="spinner"></span>${this.o.verifyingLabel}`);
      // isi tombol mengalir dari kiri ke ±88%
      this.fill.style.transition = 'none'; this.fill.style.transform = 'scaleX(0)'; void this.fill.offsetWidth;
      this.fill.style.transition = 'transform 2.4s cubic-bezier(.2,.7,.2,1)'; this.fill.style.transform = 'scaleX(.88)';

      const t0 = performance.now();
      let ok = false;
      try { ok = !!(await this.o.onVerify(code)); } catch (_) { ok = false; }
      await sleep(Math.max(0, 1000 - (performance.now() - t0)));   // minimal tampil agar animasi terbaca

      ok ? this.success() : this.fail();
    }

    async success() {
      this.fill.style.transition = 'transform .25s ease-out'; this.fill.style.transform = 'scaleX(1)';
      await sleep(260);
      this.setState('success');
      this.boxes.forEach(b => { b.classList.remove('filled'); b.classList.add('ok'); });
      this.typeTitle(this.o.successTitle);
      this.sub.textContent = this.o.successSubtitle;
      this.sub.classList.remove('swap'); void this.sub.offsetWidth; this.sub.classList.add('swap');
      this.btn.disabled = false;
      this.setLabel(`${this.o.continueLabel}${ICON.arrow}`);
      this.stopTimer();
      this.foot.classList.remove('fade'); void this.foot.offsetWidth;
      this.foot.innerHTML = '';
      setTimeout(() => this.btn.focus({ preventScroll: true }), 500);
    }

    async fail() {
      this.setState('error');
      this.boxes.forEach(b => b.classList.add('err'));
      this.boxWrap.classList.remove('shake'); void this.boxWrap.offsetWidth; this.boxWrap.classList.add('shake');
      this.card.classList.add('has-error');
      this.fill.style.transition = 'transform .3s ease'; this.fill.style.transform = 'scaleX(0)';
      this.setLabel(this.o.verifyLabel);
      this.btn.disabled = true;
      if (navigator.vibrate) navigator.vibrate([40, 30, 40]);

      await sleep(750);
      this.boxes.forEach(b => b.classList.remove('err', 'filled', 'pop'));
      this.inputs.forEach(x => (x.value = ''));
      this.setState('idle');
      this.inputs[0].focus();
    }

    clearError() { this.card.classList.remove('has-error'); }

    setState(s) {
      this.state = s;
      this.card.dataset.state = s;
      this.inputs.forEach(x => (x.disabled = s === 'verifying' || s === 'success' || s === 'error'));
    }

    /* ---------- kirim ulang ---------- */
    startTimer() {
      this.stopTimer();
      this.left = this.o.resendSeconds;
      this.renderFoot(true);
      this.timer = setInterval(() => {
        this.left--;
        if (this.left <= 0) { this.stopTimer(); this.renderFoot(true); }
        else this.renderFoot(false);
      }, 1000);
    }
    stopTimer() { clearInterval(this.timer); this.timer = null; }
    renderFoot(animate) {
      if (this.state === 'success') return;
      this.foot.innerHTML = this.left > 0
        ? `Didn’t get a code?<span class="clock">${ICON.clock}Resend in <b>0:${pad(this.left)}</b></span>`
        : `Didn’t get a code?<button class="otp-link" type="button">Resend code</button>`;
      if (animate) { this.foot.classList.remove('fade'); void this.foot.offsetWidth; this.foot.classList.add('fade'); }
    }
    async resend() {
      if (this.state !== 'idle') return;
      try { await this.o.onResend(); } catch (_) {}
      this.inputs.forEach((x, i) => this.setDigitSilent(i));
      this.clearError();
      this.startTimer();
      this.inputs[0].focus();
    }
    setDigitSilent(i) { this.inputs[i].value = ''; this.boxes[i].classList.remove('filled', 'pop'); this.btn.disabled = true; }

    /* ---------- masuk / reset ---------- */
    enter() {
      this.card.classList.remove('entering'); void this.card.offsetWidth; this.card.classList.add('entering');
      setTimeout(() => { if (this.state === 'idle') this.inputs[0].focus({ preventScroll: true }); }, 700);
    }

    async reset() {
      this.card.classList.add('leaving');
      await sleep(380);
      this.boxes.forEach(b => b.classList.remove('ok', 'err', 'filled', 'pop'));
      this.inputs.forEach(x => (x.value = ''));
      this.card.classList.remove('has-error');
      this.fill.style.transition = 'none'; this.fill.style.transform = 'scaleX(0)';
      this.setState('idle');
      this.btn.disabled = true;
      this.setIdleTexts();
      this.card.classList.remove('leaving');
      this.enter();
      this.startTimer();
    }
  }

  global.OtpVerification = OtpVerification;
})(window);
