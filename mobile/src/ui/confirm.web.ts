export const confirm = (title: string, message: string, yes: string, _destructive = false) =>
  new Promise<boolean>((resolve) => {
    const d = document.createElement('dialog');
    d.style.cssText = 'border:0;border-radius:12px;padding:20px;max-width:320px;font:16px/1.45 system-ui;color:#14261B';
    const add = (tag: string, text: string, css: string, parent: HTMLElement = d) => {
      const el = document.createElement(tag);
      el.textContent = text;
      el.style.cssText = css;
      parent.append(el);
      return el;
    };
    add('strong', title, 'font-size:18px');
    add('p', message, 'white-space:pre-line;margin:10px 0 18px');
    const bar = add('div', '', 'display:flex;gap:10px;justify-content:flex-end');
    const css = 'min-height:44px;padding:0 16px;border-radius:10px;font:600 16px system-ui;cursor:pointer;border:1.5px solid #0A743B;';
    const done = (v: boolean) => { d.remove(); resolve(v); };
    if (yes) add('button', 'Annuler', css + 'background:#fff;color:#0A743B', bar).onclick = () => done(false);
    add('button', yes || 'OK', css + 'background:#0A743B;color:#fff', bar).onclick = () => done(true);
    d.oncancel = () => done(false);
    document.body.append(d);
    d.showModal();
  });
export const inform = (title: string, message: string) => void confirm(title, message, '');
