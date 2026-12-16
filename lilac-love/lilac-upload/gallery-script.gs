/* Lilac Love gallery: shared storage for the 6 visitor paintings.
   Setup: new Google Sheet > Extensions > Apps Script > paste this > Save > Deploy > New deployment > Web app,
   Execute as: Me, Who has access: Anyone > Deploy > allow access. Paste the web-app URL into GALLERY_URL in gallery.html.

   How it works
   - Every painting gets the next number; its slot on the wall is number % 6, so a new painting always takes the
     place of the oldest one.
   - Paintings go up straight away. Anyone can Report one: it is hidden at once (that slot shows the previous
     painting that hung there) and you get an email.
   - To put a reported painting back, set its "hidden" cell to FALSE in the "paintings" tab. To remove one for good,
     delete its row. */
var OWNER_EMAIL = "";          /* leave empty to email the Google account that owns this script */
var MAX_CHARS = 400000;        /* biggest image accepted (a 640x480 JPEG is usually 60k to 150k) */
var CHUNK = 45000;             /* Sheets cells hold 50,000 characters, so images are split across cells */
var BLOCK = ["nigger","nigga","faggot","fag","kike","chink","spick","wetback","tranny","rape","cock","dick","pussy","cunt","whore","slut","nazi","hitler"];

function clean_(t) { var s = String(t || "").toLowerCase().replace(/0/g,"o").replace(/[1!|]/g,"i").replace(/3/g,"e").replace(/[@4]/g,"a").replace(/[$5]/g,"s").replace(/[^a-z]/g,""); for (var i = 0; i < BLOCK.length; i++) if (s.indexOf(BLOCK[i]) >= 0) return false; return true; }
function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName("paintings");
  if (!sh) { sh = ss.insertSheet("paintings"); sh.appendRow(["id", "n", "slot", "name", "title", "at", "uid", "hidden", "reports", "img…"]); sh.setFrozenRows(1); }
  return sh;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function img_(row) { var s = ""; for (var c = 9; c < row.length; c++) s += String(row[c] || ""); return s; }

function doGet() {
  var rows = sheet_().getDataRange().getValues().slice(1), slots = [null, null, null, null, null, null];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i]; if (r[7] === true || String(r[7]).toUpperCase() === "TRUE") continue;
    var s = Number(r[2]), cur = slots[s];
    if (s >= 0 && s < 6 && (!cur || Number(r[1]) > cur.n)) slots[s] = { id: String(r[0]), n: Number(r[1]), name: String(r[3] || ""), title: String(r[4] || ""), at: Number(r[5]) || 0, img: img_(r) };
  }
  return out_({ slots: slots });
}

function doPost(e) {
  var d = {}; try { d = JSON.parse(e.postData.contents || "{}"); } catch (x) { return out_({ ok: false, why: "Bad request." }); }
  var uid = String(d.uid || "").slice(0, 40), cache = CacheService.getScriptCache();
  if (!uid) return out_({ ok: false, why: "Bad request." });
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var sh = sheet_();
    if (d.action === "add") {
      if (cache.get("add_" + uid)) return out_({ ok: false, why: "One painting a minute, please. Try again shortly." });
      var img = String(d.img || "");
      if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(img) || img.length > MAX_CHARS) return out_({ ok: false, why: "That painting couldn't be saved." });
      var name = String(d.name || "").toUpperCase().replace(/[^A-Z0-9 ._-]/g, "").trim().slice(0, 16);
      if (!clean_(name)) name = "";
      var title = String(d.title || "").replace(/[^A-Za-z0-9 .,!?'&-]/g, "").replace(/\s+/g, " ").trim().slice(0, 28);
      if (!clean_(title)) title = "";
      var last = sh.getLastRow(), n = last > 1 ? Number(sh.getRange(last, 2).getValue()) + 1 : 0;
      var row = ["p" + n + "_" + Date.now().toString(36), n, n % 6, name, title, Date.now(), uid, false, 0];
      for (var i = 0; i < img.length; i += CHUNK) row.push(img.slice(i, i + CHUNK));
      sh.appendRow(row);
      cache.put("add_" + uid, "1", 60);
      return out_({ ok: true });
    }
    if (d.action === "report") {
      var id = String(d.id || ""), key = "rep_" + uid + "_" + id;
      if (cache.get(key)) return out_({ ok: true });
      var vals = sh.getRange(1, 1, sh.getLastRow(), 9).getValues();
      for (var r = 1; r < vals.length; r++) if (String(vals[r][0]) === id) {
        sh.getRange(r + 1, 8, 1, 2).setValues([[true, Number(vals[r][8] || 0) + 1]]);
        cache.put(key, "1", 21600);
        try {
          var to = OWNER_EMAIL || Session.getEffectiveUser().getEmail();
          MailApp.sendEmail(to, "Lilac gallery: a painting was reported",
            "A visitor reported painting " + id + " (\"" + (vals[r][4] || "untitled") + "\", signed: " + (vals[r][3] || "anonymous") + "). It's hidden now.\n\n" +
            "To put it back, set its 'hidden' cell to FALSE in the paintings tab:\n" + SpreadsheetApp.getActiveSpreadsheet().getUrl());
        } catch (x) {}
        return out_({ ok: true });
      }
      return out_({ ok: true });
    }
    return out_({ ok: false, why: "Bad request." });
  } finally { lock.releaseLock(); }
}
