(() => {
  const BOOK_PASSCODE = '5102026';
  const gate = document.getElementById('passwordGate');
  const app = document.getElementById('protectedApp');
  const form = document.getElementById('unlockForm');
  const input = document.getElementById('passcode');
  const message = document.getElementById('gateError');
  const submit = document.getElementById('unlockButton');
  let started = false;

  function addScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Could not load the notebook. Check your internet connection and try again.'));
      document.body.appendChild(script);
    });
  }

  async function openBook() {
    if (started) return;
    started = true;
    submit.disabled = true;
    message.textContent = '';
    try {
      await addScript('https://cdn.jsdelivr.net/npm/page-flip@2.0.7/dist/js/page-flip.browser.js');
      await addScript(new URL('app.js', document.baseURI).href);
      app.hidden = false;
      gate.hidden = true;
    } catch (error) {
      message.textContent = error.message;
      submit.disabled = false;
      started = false;
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (input.value !== BOOK_PASSCODE) {
      message.textContent = 'That passcode does not match. Try again.';
      input.select();
      return;
    }
    sessionStorage.setItem('our-memory-unlock', 'yes');
    openBook();
  });

  if (sessionStorage.getItem('our-memory-unlock') === 'yes') openBook();
  else input.focus();
})();
