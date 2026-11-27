// Clock format: shows the time in the watch's 12/24-hour format, read with
// Ollee.clockFormat(), the way the clock face does: PM lights for afternoon
// hours in 12-hour mode, and 24H lights in 24-hour mode.
// A toggles this face between 12-hour and 24-hour time. The toggle only
// lasts while the face is on screen: entering the face always starts from
// the system format again.
// To test the system format: in the emulator, change the Clock panel's Clock
// format, then leave and re-enter the face (M). On the watch, switch formats
// on the clock face and come back to this face.
const subscribe = E_CLOCK_MINUTE + E_A_SHORT;

var format = 24; // 12 or 24, set from Ollee.clockFormat() in enter()

function pad(n) { return ('0' + n).slice(-2); }

function draw() {
  var d = new Date();
  var h = d.getHours();
  var ampm = format === 12;
  Ollee.drawHR(!ampm);
  Ollee.drawPM(ampm && h >= 12);
  if (ampm) h = h % 12 || 12; // 0 -> 12 AM, 12 -> 12 PM, 13 -> 1 PM
  Ollee.drawMain(String(h).padStart(2, ' ') + pad(d.getMinutes()) + '  ');
  Ollee.drawColon(true);
}

function enter() {
  Ollee.clear();
  format = Ollee.clockFormat();
  log('clockFormat() = ' + format);
  draw();
}

function clock_minute() {
  draw();
}

function a_short() {
  format = format === 12 ? 24 : 12;
  log('toggled to ' + format + 'H');
  draw();
}
