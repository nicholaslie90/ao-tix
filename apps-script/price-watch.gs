/**
 * Price watch: LIPPO VILLAGE MAXX BOX → BLOK M, 19-01-2027 06:00 (EXTERNAL).
 * Emails the script owner when price drops to ≤ 30.000 or seats fall below 16.
 * Run setupPriceWatch() once from the editor to authorize + install the 3-hourly trigger.
 */
var PW_DATE = '19-01-2027';
var PW_URL = 'https://web.aotransportbus.com/book/tiket?layanan=9&jmlpenumpang=2' +
  '&tglberangkat=' + PW_DATE + '&ispp=false&asal=99&tujuan=13';
// State is keyed per date, so changing PW_DATE + clasp push starts a fresh baseline — no manual setup run.
var PW_KEY = 'PW_STATE_' + PW_DATE;
var PW_TIME = '06:00';
var PW_TARGET_PRICE = 30000;
var PW_BASE_SEATS = 16;
var PW_END = new Date('2027-01-19T06:00:00+07:00');
var PW_TO = 'nicholaslie90@gmail.com';

function setupPriceWatch() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'checkPriceWatch') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('checkPriceWatch').timeBased().everyHours(3).create();
  PropertiesService.getScriptProperties().deleteProperty(PW_KEY);
  checkPriceWatch();
}

function checkPriceWatch() {
  if (new Date() > PW_END) {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'checkPriceWatch') ScriptApp.deleteTrigger(t);
    });
    return;
  }
  var slot;
  try {
    var res = UrlFetchApp.fetch(PW_URL, { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('HTTP ' + res.getResponseCode());
    slot = parsePriceWatchSlot_(res.getContentText());
  } catch (e) {
    slot = { error: String(e.message || e) };
  }

  var state = slot.error ? 'ERROR' :
    (slot.price <= PW_TARGET_PRICE ? 'PRICE_DROP' : '') +
    (slot.seats < PW_BASE_SEATS ? 'SEATS_TAKEN' : '') || 'UNCHANGED';
  var key = state + '|' + (slot.price || '') + '|' + (slot.seats || '');
  var props = PropertiesService.getScriptProperties();
  var first = props.getProperty(PW_KEY) === null;
  if (props.getProperty(PW_KEY) === key) return; // email only on change
  props.setProperty(PW_KEY, key);
  if (state === 'UNCHANGED' && !first) return; // back to baseline isn't news

  var subj = {
    ERROR: '⚠️ AO price watch: check failed',
    UNCHANGED: 'AO price watch active (Rp ' + slot.price + ', ' + slot.seats + ' kursi)',
  }[state] || ('🔔 AO ' + PW_DATE + ' ' + PW_TIME + ': ' +
    (state.indexOf('PRICE_DROP') >= 0 ? 'Rp ' + slot.price + ' ' : '') +
    (state.indexOf('SEATS_TAKEN') >= 0 ? slot.seats + '/' + PW_BASE_SEATS + ' kursi' : ''));
  MailApp.sendEmail(PW_TO, subj,
    'Maxx Box → Blok M, ' + PW_DATE + ' ' + PW_TIME + '\n' +
    (slot.error ? 'Error: ' + slot.error : 'Harga: Rp ' + slot.price + '\nKursi tersedia: ' + slot.seats) +
    '\n\n' + PW_URL);
}

// Finds the <li class="card"> whose jam is PW_TIME; returns {price, seats} or {error}.
function parsePriceWatchSlot_(html) {
  var cards = html.split('<li class="card');
  for (var i = 1; i < cards.length; i++) {
    var c = cards[i];
    if (c.indexOf('class="jam">' + PW_TIME + '<') < 0) continue;
    var seats = c.match(/class="[^"]*kursi">\s*(\d+)/);
    var price = c.match(/sendJadwal\('\d+','(\d+)','/);
    if (!seats || !price) return { error: 'slot ' + PW_TIME + ' found but unparseable' };
    return { price: Number(price[1]), seats: Number(seats[1]) };
  }
  return { error: 'slot ' + PW_TIME + ' not listed (sold out / removed / page changed)' };
}
