// Cache Dash: Accessible UI primitives (escapeHtml, toasts with Undo, GPS pill, custom modal)

let modalCloseHandler = null;

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showToast(message, type = 'info', durationMs = 3400, action = null) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

  const msgSpan = document.createElement('span');
  msgSpan.textContent = message;
  toast.appendChild(msgSpan);

  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    setTimeout(() => toast.remove(), 220);
  };

  if (action && typeof action.onClick === 'function') {
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'toast-action-btn';
    actionBtn.textContent = action.label || 'Undo';
    actionBtn.addEventListener('click', async () => {
      dismiss();
      await action.onClick();
    });
    toast.appendChild(actionBtn);
  }

  container.appendChild(toast);
  while (container.children.length > 3) {
    container.firstElementChild.remove();
  }

  setTimeout(dismiss, durationMs);
}

export function showGpsPill(text = 'Acquiring GPS signal…') {
  const pill = document.getElementById('gps-status-pill');
  const txt = document.getElementById('gps-status-text');
  if (txt) txt.textContent = text;
  if (pill) pill.hidden = false;
}

export function hideGpsPill() {
  const pill = document.getElementById('gps-status-pill');
  if (pill) pill.hidden = true;
}

export function showCustomModal(title, message, options = {}) {
  return new Promise((resolve) => {
    const backdrop = document.getElementById('custom-modal-backdrop');
    const modal = document.getElementById('custom-modal');
    const titleEl = document.getElementById('modal-title');
    const msgEl = document.getElementById('modal-message');
    const inputContainer = document.getElementById('modal-input-container');
    const inputLabel = document.getElementById('modal-input-label');
    const inputEl = document.getElementById('modal-input');
    const storyContainer = document.getElementById('modal-story-container');
    const storyEl = document.getElementById('modal-story-textarea');
    const timeContainer = document.getElementById('modal-time-container');
    const timeInput = document.getElementById('modal-time-input');
    const htmlContainer = document.getElementById('modal-html-container');
    const footer = document.getElementById('modal-footer');
    const btnCancel = document.getElementById('modal-btn-cancel');
    const btnConfirm = document.getElementById('modal-btn-confirm');
    const btnX = document.getElementById('modal-btn-x');

    const prevFocus = document.activeElement;

    titleEl.textContent = title;
    msgEl.innerHTML = message || '';

    if (options.htmlContent) {
      htmlContainer.hidden = false;
      htmlContainer.innerHTML = options.htmlContent;
    } else {
      htmlContainer.hidden = true;
      htmlContainer.innerHTML = '';
    }

    if (options.showInput) {
      inputContainer.hidden = false;
      inputLabel.textContent = options.inputLabel || 'Mission Goal Title';
      inputEl.value = options.inputValue ?? '';
      inputEl.placeholder = options.inputPlaceholder || 'Enter value…';
    } else {
      inputContainer.hidden = true;
    }

    if (options.showStory) {
      storyContainer.hidden = false;
      storyEl.value = options.storyValue ?? '';
    } else {
      storyContainer.hidden = true;
    }

    if (options.showTimeInfo) {
      timeContainer.hidden = false;
      timeInput.value = options.timeValue ?? 0;
    } else {
      timeContainer.hidden = true;
    }

    btnConfirm.textContent = options.confirmText || 'Confirm';
    btnCancel.textContent = options.cancelText || 'Cancel';
    btnConfirm.className = options.confirmClass || 'btn-primary';

    if (options.hideDefaultButtons) {
      footer.hidden = true;
    } else {
      footer.hidden = false;
      btnCancel.hidden = !!options.hideCancel;
    }

    btnX.hidden = !!options.lockDismiss;

    backdrop.classList.add('active');
    backdrop.setAttribute('aria-hidden', 'false');
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');

    const finish = (val) => {
      backdrop.classList.remove('active');
      backdrop.setAttribute('aria-hidden', 'true');
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      btnConfirm.onclick = null;
      btnCancel.onclick = null;
      btnX.onclick = null;
      backdrop.onclick = null;
      modalCloseHandler = null;
      if (prevFocus && typeof prevFocus.focus === 'function') {
        setTimeout(() => prevFocus.focus(), 40);
      }
      resolve(val);
    };

    modalCloseHandler = () => {
      if (!options.lockDismiss) finish(null);
    };

    btnConfirm.onclick = () => {
      if (options.htmlContent) {
        finish(htmlContainer);
      } else if (options.showInput || options.showStory || options.showTimeInfo) {
        finish({
          text: inputEl.value,
          story: storyEl.value,
          timeMinutes: Math.max(0, parseInt(timeInput.value, 10) || 0)
        });
      } else {
        finish(true);
      }
    };

    btnCancel.onclick = () => finish(null);
    btnX.onclick = () => finish(null);
    backdrop.onclick = () => {
      if (!options.lockDismiss) finish(null);
    };

    setTimeout(() => {
      if (options.showInput) {
        inputEl.focus();
        inputEl.select();
      } else {
        const focusTarget = modal.querySelector('input, button:not([hidden])');
        if (focusTarget) focusTarget.focus();
      }
    }, 80);
  });
}

export function dismissActiveModal() {
  if (modalCloseHandler) modalCloseHandler();
}
