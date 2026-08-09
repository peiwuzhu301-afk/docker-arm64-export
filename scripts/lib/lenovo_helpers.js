// ============================================================================
// Lenovo talent.lenovo.com.cn helpers — 浏览器侧 IIFE（原样内联进 inject.mjs）
// 由 scripts/plan.py 内联进 plans/lenovo/inject.mjs，执行后挂到 window.__lh。
// 计划代码只调 window.__lh.xxx，一次注入、多次复用。
// ============================================================================
(() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function setInput(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function resumeItem(containsText) {
    return Array.from(document.querySelectorAll('.resume_item'))
      .find((el) => el.textContent.includes(containsText)) || null;
  }

  function formItem(labelText) {
    const form = document.querySelector('.resume_item .el-form');
    if (!form) return null;
    for (const it of form.querySelectorAll('.el-form-item')) {
      const lab = it.querySelector('.el-form-item__label');
      if (lab && lab.textContent.replace(/\s+/g, '').includes(labelText.replace(/\s+/g, ''))) return it;
    }
    return null;
  }

  function openSelect(labelText) {
    const it = formItem(labelText);
    if (!it) throw new Error('form item not found: ' + labelText);
    const input = it.querySelector('input');
    const wrapper = (input && input.closest('.el-select')) || it;
    (wrapper.querySelector('.select-trigger') || wrapper).click();
    return sleep(300);
  }

  async function pickOption(text, exact = false) {
    await sleep(150);
    const items = Array.from(document.querySelectorAll('.el-select-dropdown__item'))
      .filter((i) => i.getClientRects().length > 0);
    const hit = items.find((i) => exact ? i.textContent.trim() === text : i.textContent.trim().includes(text));
    if (!hit) throw new Error('option not found: ' + text + ' (got: ' + items.map((i) => i.textContent.trim()).slice(0, 10).join('|') + ')');
    hit.click();
    await sleep(200);
  }

  function pickRadio(labelText, valueText) {
    const it = formItem(labelText);
    if (!it) throw new Error('radio group not found: ' + labelText);
    const lab = Array.from(it.querySelectorAll('label.el-radio')).find((l) => l.textContent.includes(valueText));
    if (!lab) throw new Error('radio option not found: ' + valueText + ' in ' + labelText);
    lab.click();
    return sleep(120);
  }

  function setText(labelText, value) {
    const it = formItem(labelText);
    if (!it) throw new Error('text item not found: ' + labelText);
    const el = it.querySelector('input, textarea');
    if (!el) throw new Error('no input in: ' + labelText);
    setInput(el, value);
    return sleep(60);
  }

  function setTextarea(labelText, value) {
    const it = formItem(labelText);
    if (!it) throw new Error('textarea item not found: ' + labelText);
    const ta = it.querySelector('textarea');
    if (!ta) throw new Error('no textarea in: ' + labelText);
    setInput(ta, value);
    return sleep(60);
  }

  async function setMonthDate(labelText, value) {
    const it = formItem(labelText);
    if (!it) throw new Error('date item not found: ' + labelText);
    const input = it.querySelector('input');
    if (!input) throw new Error('no date input in: ' + labelText);
    input.click();
    await sleep(180);
    setInput(input, value);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    await sleep(250);
    if (input.value.replace('/', '-').startsWith(value)) return;
    const [yy, mm] = value.split('-');
    const targetY = parseInt(yy, 10);
    const targetM = parseInt(mm, 10);
    for (let i = 0; i < 40; i++) {
      const panel = document.querySelector('.el-picker-panel');
      if (!panel) break;
      const yearBtn = Array.from(panel.querySelectorAll('button')).find((b) =>
        /^\d{4}\s*年$/.test((b.textContent || '').trim()));
      if (!yearBtn) break;
      const cur = parseInt((yearBtn.textContent.match(/\d{4}/) || [])[0], 10);
      if (cur === targetY) {
        const cell = Array.from(panel.querySelectorAll('[role="gridcell"]')).find((c) =>
          (c.getAttribute('aria-label') || c.textContent || '').trim().startsWith(mm + ' 月'));
        if (cell) { cell.click(); await sleep(200); }
        break;
      }
      const arrow = targetY > cur ? '后一年' : '前一年';
      const btn = Array.from(panel.querySelectorAll('button')).find((b) =>
        (b.getAttribute('aria-label') || '') === arrow);
      if (!btn) break;
      btn.click();
      await sleep(120);
    }
  }

  async function setSchool(labelText, schoolName) {
    const it = formItem(labelText);
    if (!it) throw new Error('school item not found: ' + labelText);
    const input = it.querySelector('input');
    const wrapper = (input && input.closest('.el-select')) || it;
    (wrapper.querySelector('.select-trigger') || wrapper).click();
    await sleep(300);
    const search = Array.from(it.querySelectorAll('input')).find((i) => !i.readOnly && !i.disabled);
    if (search) {
      setInput(search, schoolName);
      search.dispatchEvent(new InputEvent('input', { bubbles: true, data: schoolName, inputType: 'insertText' }));
      await sleep(700);
    }
    await pickOption(schoolName, true);
  }

  async function setLocationMulti(labelText, values, allowed = 3) {
    const it = formItem(labelText);
    if (!it) throw new Error('location item not found: ' + labelText);
    for (const tag of Array.from(it.querySelectorAll('.el-tag'))) {
      const close = tag.querySelector('.el-tag__close');
      if (close) close.click();
    }
    await sleep(250);
    const wrapper = it.querySelector('.el-select') || it;
    (wrapper.querySelector('.select-trigger') || wrapper).click();
    await sleep(300);
    for (const v of values.slice(0, allowed)) {
      const opts = Array.from(document.querySelectorAll('.el-select-dropdown__item')).filter((i) =>
        i.getClientRects().length > 0);
      const hit = opts.find((i) => i.textContent.trim() === v);
      if (hit) hit.click();
      await sleep(200);
    }
  }

  async function setCertNumber(value) {
    const inputs = Array.from(document.querySelectorAll('input')).filter((i) =>
      i.placeholder === '请输入证件号码' && !i.disabled);
    if (inputs.length) { setInput(inputs[inputs.length - 1], value); await sleep(150); }
    const confirm = Array.from(document.querySelectorAll('button, .button')).find((b) =>
      (b.textContent || '').trim() === '修改' && b.getClientRects().length > 0);
    if (confirm) { confirm.click(); await sleep(300); }
  }

  function clickPencil(title) {
    const headers = Array.from(document.querySelectorAll('.preview_header_title'));
    const target = headers.find((h) => h.textContent.includes(title));
    if (!target) throw new Error('section header not found: ' + title);
    const img = target.closest('.preview_header').querySelector('img');
    if (!img) throw new Error('pencil not found: ' + title);
    img.click();
    return true;
  }

  function clickText(text) {
    const el = Array.from(document.querySelectorAll('div, span, button')).find((b) =>
      (b.textContent || '').trim() === text && b.getClientRects().length > 0);
    if (!el) throw new Error('clickText not found: ' + text);
    el.click();
    return true;
  }

  function openEmptySelect(labelText) {
    const form = document.querySelector('.resume_item .el-form');
    const items = form ? Array.from(form.querySelectorAll('.el-form-item')).filter((it) => {
      const lab = it.querySelector('.el-form-item__label');
      const input = it.querySelector('input');
      return lab && lab.textContent.includes(labelText) && input && !input.value;
    }) : [];
    const it = items[items.length - 1];
    if (!it) throw new Error('no empty select: ' + labelText);
    const input = it.querySelector('input');
    const wrapper = (input && input.closest('.el-select')) || it;
    (wrapper.querySelector('.select-trigger') || wrapper).click();
    return sleep(300);
  }

  function setLastEmptyText(labelText, value) {
    const form = document.querySelector('.resume_item .el-form');
    const items = form ? Array.from(form.querySelectorAll('.el-form-item')).filter((it) => {
      const lab = it.querySelector('.el-form-item__label');
      const input = it.querySelector('input, textarea');
      return lab && lab.textContent.includes(labelText) && input && !input.value;
    }) : [];
    const it = items[items.length - 1];
    if (!it) throw new Error('no empty text: ' + labelText);
    const el = it.querySelector('input, textarea');
    setInput(el, value);
    return sleep(60);
  }

  function clickAdd(title) {
    const item = resumeItem(title);
    if (!item) throw new Error('section not found: ' + title);
    const btn = Array.from(item.querySelectorAll('div, span, button')).find((b) =>
      (b.textContent || '').trim() === '添加' && b.getClientRects().length > 0);
    if (!btn) throw new Error('添加 not found in: ' + title);
    btn.click();
    return true;
  }

  async function clickSave() {
    await sleep(200);
    const btn = Array.from(document.querySelectorAll('button')).find((b) =>
      (b.textContent || '').trim() === '保存' && b.getClientRects().length > 0);
    if (!btn) throw new Error('保存 button not found');
    btn.scrollIntoView({ block: 'center' });
    btn.click();
    await sleep(1800);
  }

  function verifyForm() {
    const form = document.querySelector('.resume_item .el-form');
    if (!form) return { open: false };
    const out = {};
    form.querySelectorAll('.el-form-item').forEach((it) => {
      const lab = it.querySelector('.el-form-item__label');
      if (!lab) return;
      const input = it.querySelector('input, textarea');
      if (!input) return;
      const tags = Array.from(it.querySelectorAll('.el-tag')).map((t) => t.textContent.trim());
      const radios = Array.from(it.querySelectorAll('input[type=radio]')).filter((r) => r.checked);
      if (radios.length) out[lab.textContent.trim()] = radios.map((r) => (r.closest('label') || {}).textContent.trim()).join(',');
      else if (tags.length) out[lab.textContent.trim()] = tags.join(',');
      else if (input.value) out[lab.textContent.trim()] = input.value;
    });
    return { open: true, fields: out };
  }

  function scanPage() {
    const out = {};
    document.querySelectorAll('.resume_item').forEach((item) => {
      const t = item.querySelector('.preview_header_title, .preview_item_text, h3');
      const key = ((t && t.textContent) || 'section').trim().split('\n')[0];
      out[key] = (item.textContent || '').replace(/\s+/g, ' ').slice(0, 400);
    });
    return out;
  }

  window.__lh = { openSelect, pickOption, pickRadio, setText, setTextarea, setMonthDate, setSchool, setLocationMulti, setCertNumber, clickPencil, clickText, openEmptySelect, setLastEmptyText, clickAdd, clickSave, verifyForm, scanPage };
})();
