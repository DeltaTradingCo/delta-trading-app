/**
 * Delta Trading Co. — تنبيه انتهاء العقود بالبريد
 * يعمل يومياً على حساب deltatradingco.eg@gmail.com (Google Apps Script)
 * يرسل إيميل عندما يتبقى 60 يوم على "موعد القرار" ثم تذكير عند 30 و 7 أيام.
 * موعد القرار = آخر موعد للإخطار (نهاية الفترة الحالية − مدة الإخطار) أو تاريخ الانتهاء لو مفيش إخطار.
 * العقود ذات التجديد التلقائي تُحسب على نهاية فترتها الحالية.
 * طريقة التركيب في README (قسم: تنبيه انتهاء العقود بالبريد).
 */
const PROJECT_ID = 'delta-trading-5294f';
const NOTIFY_TO  = 'deltatradingco.eg@gmail.com';   // يمكن إضافة أكثر من بريد مفصولة بفاصلة
const APP_URL    = 'https://deltatradingco.github.io/delta-trading-app/';
const STAGES     = [60, 30, 7];                     // أيام قبل الانتهاء

function checkContracts() {
  const contracts = readCollection_('contracts');
  const clients = {};
  readCollection_('clients').forEach(c => clients[c.id] = c);
  const props = PropertiesService.getScriptProperties();
  const today = new Date(Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd') + 'T00:00:00');
  const due = [];

  const todayStr = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd');
  contracts.forEach(k => {
    if (!k.end || k.status === 'ملغي' || k.status === 'معلق') return;
    const auto = k.autoRenew === 'yes' && k.status !== 'لن يُجدد';
    let endStr = k.end;
    if (auto) { const m = Number(k.renewMonths) || 12; let g = 0; while (endStr < todayStr && g++ < 60) endStr = addDays_(addMonths_(addDays_(endStr, 1), m), -1); }
    const end = new Date(endStr + 'T00:00:00');
    const left = Math.round((end - today) / 864e5);
    if (left < 0) return;                                         // منتهي بالفعل
    const nd = noticeDays_(k);
    const decision = left - nd;                                   // أيام حتى آخر موعد للإخطار
    if (decision < -nd) return;
    const stage = STAGES.filter(s => decision <= s).pop();        // أصغر مرحلة وصل لها
    if (stage === undefined) return;
    const key = k.id + '_' + endStr + '_' + stage;
    if (props.getProperty(key)) return;                           // تم الإرسال لهذه المرحلة
    due.push({ k, c: clients[k.clientId] || {}, left, decision, endStr, nd, auto, key });
  });

  if (!due.length) return;
  due.sort((a, b) => a.decision - b.decision);
  const rows = due.map(d =>
    `<tr><td style="padding:6px 10px;border:1px solid #ddd"><b>${esc_(d.c.name)}</b><br><span style="color:#777">${esc_(d.c.ref)}</span></td>` +
    `<td style="padding:6px 10px;border:1px solid #ddd;direction:ltr">${esc_(d.k.no)}</td>` +
    `<td style="padding:6px 10px;border:1px solid #ddd">${esc_(d.k.title)}</td>` +
    `<td style="padding:6px 10px;border:1px solid #ddd">${fmt_(d.endStr)}${d.auto ? '<br><span style="color:#578d18">🔄 تجديد تلقائي' + (d.k.renewPricing ? ' — ' + esc_(d.k.renewPricing) + (d.k.renewIncrease ? ' ' + d.k.renewIncrease + '%' : '') : '') + '</span>' : ''}</td>` +
    `<td style="padding:6px 10px;border:1px solid #ddd">${d.nd ? fmt_(addDays_(d.endStr, -d.nd)) + '<br><span style="color:#777">' + esc_(d.k.noticeValue + ' ' + (d.k.noticeUnit || 'شهر')) + (d.k.noticeMethod ? ' — ' + esc_(d.k.noticeMethod) : '') + '</span>' : '—'}</td>` +
    `<td style="padding:6px 10px;border:1px solid #ddd;color:${d.decision <= 30 ? '#d64545' : '#c98a06'}"><b>${d.decision < 0 ? 'فات موعد الإخطار' : d.decision + ' يوم'}</b></td>` +
    `<td style="padding:6px 10px;border:1px solid #ddd">${d.k.value ? Number(d.k.value).toLocaleString('en-US') + ' ج.م' : '—'}</td></tr>`).join('');
  const html =
    `<div dir="rtl" style="font-family:Tahoma,Arial;font-size:14px;color:#1d2235">` +
    `<h2 style="color:#161A3C;border-bottom:3px solid #6BAB20;padding-bottom:6px">⏰ عقود تقترب من الانتهاء</h2>` +
    `<p>العقود التالية تحتاج قرار (تجديد / إخطار بعدم التجديد / تفاوض على قيمة جديدة) خلال ${STAGES[0]} يوم أو أقل:</p>` +
    `<table style="border-collapse:collapse;font-size:13px"><tr style="background:#f4f6f9">` +
    `<th style="padding:6px 10px;border:1px solid #ddd">العميل</th><th style="padding:6px 10px;border:1px solid #ddd">رقم العقد</th>` +
    `<th style="padding:6px 10px;border:1px solid #ddd">الموضوع</th><th style="padding:6px 10px;border:1px solid #ddd">تاريخ الانتهاء</th>` +
    `<th style="padding:6px 10px;border:1px solid #ddd">آخر موعد للإخطار</th><th style="padding:6px 10px;border:1px solid #ddd">المتبقي على القرار</th><th style="padding:6px 10px;border:1px solid #ddd">القيمة</th></tr>${rows}</table>` +
    `<p><a href="${APP_URL}#/contracts" style="background:#6BAB20;color:#fff;padding:8px 16px;border-radius:6px;text-decoration:none">فتح العقود في البرنامج</a></p>` +
    `<p style="color:#888;font-size:12px">Delta Trading Co. — تنبيه تلقائي</p></div>`;
  MailApp.sendEmail({
    to: NOTIFY_TO,
    subject: `⏰ ${due.length} عقد يحتاج قرار تجديد/إخطار — أقربها ${due[0].c.name || ''} (باقي ${Math.max(0, due[0].decision)} يوم)`,
    htmlBody: html,
    name: 'Delta Trading Co.'
  });
  due.forEach(d => props.setProperty(d.key, new Date().toISOString()));
}

/** تشغيل مرة واحدة: ينشئ التشغيل اليومي (العقود 9 ص — المهام 8 ص) */
function setupDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkContracts').timeBased().everyDays(1).atHour(9).inTimezone('Africa/Cairo').create();
  ScriptApp.newTrigger('dailyTasks').timeBased().everyDays(1).atHour(8).inTimezone('Africa/Cairo').create();
  checkContracts();
}

/* ===================== ✅ إيميل المهام اليومي ===================== */
// كل موظف ليه إيميل: مهامه المتأخرة + المطلوبة النهارده وبكرة + الجديدة اللي لسه ما شافهاش
// المدير: ملخص المتأخر لكل الموظفين + طلبات الإجازة + مستندات هتنتهي
function dailyTasks() {
  const todayStr = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd');
  const dow = new Date(todayStr + 'T00:00:00Z').getUTCDay();
  if (dow === 5) return;                                          // الجمعة إجازة
  const tomorrow = addDays_(todayStr, dow === 4 ? 2 : 1);          // الخميس → السبت
  const tasks = readCollection_('tasks').filter(t => t.status !== 'خلصت');
  const techs = {}; readCollection_('techs').forEach(t => techs[t.id] = t);
  const name = id => id ? ((techs[id] || {}).name || '—') : 'المدير';
  const row = t => `<tr><td style="padding:6px 10px;border:1px solid #ddd"><b>${esc_(t.title)}</b>${t.linkLabel ? '<br><span style="color:#777">🔗 ' + esc_(t.linkLabel) + '</span>' : ''}</td>` +
    `<td style="padding:6px 10px;border:1px solid #ddd">${esc_(name(t.assignee))}</td>` +
    `<td style="padding:6px 10px;border:1px solid #ddd;${t.due && t.due < todayStr ? 'color:#d64545;font-weight:bold' : ''}">${t.due ? fmt_(t.due) : '—'}</td>` +
    `<td style="padding:6px 10px;border:1px solid #ddd">${esc_(t.status)}${t.priority === 'high' ? ' 🔴' : ''}</td></tr>`;
  const tbl = (title, arr) => arr.length ? `<h3 style="color:#161A3C;margin:16px 0 6px">${title} (${arr.length})</h3><table style="border-collapse:collapse;font-size:13px">` +
    `<tr style="background:#f4f6f9"><th style="padding:6px 10px;border:1px solid #ddd">المهمة</th><th style="padding:6px 10px;border:1px solid #ddd">المسؤول</th><th style="padding:6px 10px;border:1px solid #ddd">الموعد</th><th style="padding:6px 10px;border:1px solid #ddd">الحالة</th></tr>` +
    arr.map(row).join('') + '</table>' : '';
  const wrap = (hello, inner) => `<div dir="rtl" style="font-family:Tahoma,Arial;font-size:14px;color:#1d2235"><h2 style="color:#161A3C;border-bottom:3px solid #6BAB20;padding-bottom:6px">✅ ${hello}</h2>${inner}` +
    `<p><a href="${APP_URL}#/tasks" style="background:#6BAB20;color:#fff;padding:8px 16px;border-radius:6px;text-decoration:none">فتح المهام في البرنامج</a></p><p style="color:#888;font-size:12px">Delta Trading Co. — تنبيه تلقائي</p></div>`;
  // لكل موظف
  Object.values(techs).forEach(e => {
    if (!e.email || e.status === 'غير نشط') return;
    const mine = tasks.filter(t => t.assignee === e.id);
    const late = mine.filter(t => t.due && t.due < todayStr), due = mine.filter(t => t.due && t.due >= todayStr && t.due <= tomorrow),
          fresh = mine.filter(t => !t.seen && late.indexOf(t) < 0 && due.indexOf(t) < 0);
    if (!late.length && !due.length && !fresh.length) return;
    MailApp.sendEmail({ to: e.email, name: 'Delta Trading Co.',
      subject: `✅ مهامك النهارده — ${late.length ? late.length + ' متأخرة · ' : ''}${due.length} مطلوبة${fresh.length ? ' · ' + fresh.length + ' جديدة' : ''}`,
      htmlBody: wrap('صباح الخير ' + esc_((e.name || '').split(' ')[0]), tbl('⏰ متأخرة', late) + tbl('📅 مطلوبة النهارده / بكرة', due) + tbl('📌 مهام جديدة اتسندتلك', fresh)) });
  });
  // ملخص المدير
  const late = tasks.filter(t => t.due && t.due < todayStr), mineMgr = tasks.filter(t => !t.assignee && t.due && t.due <= tomorrow && t.due >= todayStr);
  const leaves = readCollection_('leaves').filter(l => l.status === 'مطلوبة');
  const in30 = addDays_(todayStr, 30), docs = [];
  readCollection_('hr').forEach(h => { (h.docs || []).forEach(d => { if (d.expiry && d.expiry <= in30) docs.push({ n: name(h.id), d }) });
    if (h.contractEnd && h.contractEnd <= in30) docs.push({ n: name(h.id), d: { type: 'نهاية عقد العمل', expiry: h.contractEnd } }) });
  if (!late.length && !mineMgr.length && !leaves.length && !docs.length) return;
  const lv = leaves.length ? `<h3 style="color:#161A3C;margin:16px 0 6px">🌴 طلبات إجازة مستنية موافقتك (${leaves.length})</h3><ul>${leaves.map(l => `<li>${esc_(name(l.techId))} — ${esc_(l.type)}: ${fmt_(l.from)} → ${fmt_(l.to || l.from)}</li>`).join('')}</ul>` : '';
  const dc = docs.length ? `<h3 style="color:#161A3C;margin:16px 0 6px">📁 مستندات موظفين هتنتهي خلال 30 يوم (${docs.length})</h3><ul>${docs.map(x => `<li>${esc_(x.n)} — ${esc_(DOCS_AR[x.d.type] || x.d.type)}: ${fmt_(x.d.expiry)}${x.d.expiry < todayStr ? ' <b style="color:#d64545">(منتهي)</b>' : ''}</li>`).join('')}</ul>` : '';
  MailApp.sendEmail({ to: NOTIFY_TO, name: 'Delta Trading Co.',
    subject: `✅ متابعة الموظفين — ${late.length} مهمة متأخرة${leaves.length ? ' · ' + leaves.length + ' طلب إجازة' : ''}${docs.length ? ' · ' + docs.length + ' مستند هينتهي' : ''}`,
    htmlBody: wrap('ملخص المهام والموظفين — ' + fmt_(todayStr), tbl('⏰ مهام متأخرة', late) + tbl('📅 مهامك أنت النهارده / بكرة', mineMgr) + lv + dc) });
}
const DOCS_AR = { form111: 'نموذج 111 - شهادة طبية', work_stub: 'كعب العمل', insurance_print: 'برنت التأمينات', id_front: 'البطاقة — وش', id_back: 'البطاقة — ضهر', photo: 'صورة شخصية', criminal: 'فيش وتشبيه', military: 'موقف التجنيد', qualification: 'المؤهل',
  birth: 'شهادة الميلاد', contract: 'عقد العمل', insurance: 'استمارة التأمينات', health: 'الشهادة الصحية', license: 'رخصة القيادة', other: 'مستند' };

/* ---------- helpers ---------- */
function noticeDays_(k) { const v = Number(k.noticeValue) || 0; return k.noticeUnit === 'يوم' ? v : Math.round(v * 30); }
function addDays_(s, n) { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function addMonths_(s, n) { const d = new Date(s + 'T00:00:00Z'), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.toISOString().slice(0, 10); }
function readCollection_(name) {
  const out = []; let page = '';
  do {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${name}?pageSize=300` + (page ? '&pageToken=' + page : '');
    const res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error(name + ': ' + res.getContentText());
    const json = JSON.parse(res.getContentText());
    (json.documents || []).forEach(d => out.push(fields_(d.fields || {})));
    page = json.nextPageToken || '';
  } while (page);
  return out;
}
function fields_(f) {
  const o = {};
  Object.keys(f).forEach(k => {
    const v = f[k];
    o[k] = 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue :
           'booleanValue' in v ? v.booleanValue : 'nullValue' in v ? null : 'mapValue' in v ? fields_(v.mapValue.fields || {}) :
           'arrayValue' in v ? (v.arrayValue.values || []).map(x => fields_({ x: x }).x) : '';
  });
  return o;
}
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function fmt_(d) { return d ? d.split('-').reverse().join('/') : ''; }
