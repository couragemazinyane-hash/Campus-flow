/* ═══════════════════════════════════════════════
   CampusFlow — resend.js
   Email via Resend API (through DB._resend in pocketbase.js)
   ═══════════════════════════════════════════════ */

window.CF_EMAIL = {

  sendBookingConfirmation: function(booking) {
    if (window.DB && DB._sendBookingEmail) {
      DB._sendBookingEmail(booking, booking.reference || '');
    }
  },

  sendProviderNotification: function(booking) {
    if (window.DB && DB._resend) {
      var wa = booking.providerWa || booking.provider_wa || '';
      DB._resend('couragemazinyane@gmail.com',
        'New Booking — ' + (booking.service || 'Service'),
        '<p>New booking from ' + (booking.client_name || '') +
        '. Provider: ' + (booking.provider || '') +
        '. Ref: ' + (booking.reference || '') + '</p>'
      );
    }
  },

  sendLowRatingAlert: function(rating) {
    if (window.DB && DB._sendLowRatingAlert) {
      DB._sendLowRatingAlert(rating);
    }
  },

  showReceipt: function(booking) {
    var ref = booking.reference || ('CF-' + Date.now().toString().slice(-6));
    var date = new Date().toLocaleDateString('en-GB', {day:'2-digit',month:'short',year:'numeric'});
    var time = new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
    var win = window.open('', '_blank', 'width=600,height=700');
    if (!win) return;
    win.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Receipt ' + ref + '</title>' +
      '<style>body{font-family:sans-serif;max-width:520px;margin:40px auto;padding:0 20px;color:#111}' +
      '.header{background:#0c4a6e;color:#fff;padding:24px;border-radius:10px 10px 0 0;text-align:center}' +
      '.body{border:1.5px solid #dde3ec;border-top:none;border-radius:0 0 10px 10px;padding:24px}' +
      '.row{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid #f0f4f8;font-size:13px}' +
      '.print-btn{display:block;width:100%;padding:12px;background:#0ea5e9;color:#fff;border:none;border-radius:8px;font-size:15px;cursor:pointer;margin:16px 0 0}' +
      '</style></head><body>' +
      '<div class="header"><div style="font-size:22px;font-weight:800">CampusFlow</div>' +
      '<div style="font-size:13px;opacity:.8">Booking Receipt &bull; ' + ref + '</div></div>' +
      '<div class="body">' +
      '<div style="background:rgba(22,163,74,.1);border:1px solid rgba(22,163,74,.3);border-radius:8px;padding:10px;color:#15803d;font-weight:700;text-align:center;margin-bottom:18px">&#10003; Booking Confirmed</div>' +
      '<div class="row"><span>Reference</span><strong>' + ref + '</strong></div>' +
      '<div class="row"><span>Date</span><strong>' + date + ' ' + time + '</strong></div>' +
      '<div class="row"><span>Service</span><strong>' + (booking.service||'—') + '</strong></div>' +
      '<div class="row"><span>Provider</span><strong>' + (booking.provider||'—') + '</strong></div>' +
      '<div class="row"><span>Client</span><strong>' + (booking.client_name||booking.firstName||'—') + '</strong></div>' +
      '<div class="row"><span>Phone</span><strong>' + (booking.client_phone||booking.phone||'—') + '</strong></div>' +
      '<div class="row"><span>Payment</span><strong>' + (booking.pay_method||booking.payMethod||'—') + '</strong></div>' +
      '</div>' +
      '<div style="text-align:center;font-size:11px;color:#888;margin-top:20px">' +
      'CampusFlow &bull; campus-flow.online<br/>+263 776 528 585 &bull; +260 773 207 954</div>' +
      '<button class="print-btn" onclick="window.print()">&#128424; Print / Save PDF</button>' +
      '</body></html>');
    win.document.close();
  }
};
