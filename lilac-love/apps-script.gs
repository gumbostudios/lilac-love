/* Lilac Love store: shared high scores and plate messages.
   Paste this into Extensions > Apps Script of a new Google Sheet, then Deploy > New deployment >
   Web app, Execute as: Me, Who has access: Anyone. Copy the web app URL into SHEET_URL in index.html. */
var BLOCK_WORDS = ["dyke", "dike", "kyke", "kike", "anal", "jew", "cock", "chink", "dick", "fag", "faggot", "gook", "masturbate", "molest", "nude", "nood", "nigger", "niger", "nigher", "nigha", "nigga", "nigglet", "rape", "wetback", "zhid", "jerk", "leak", "spick", "zipperhead", "tranny", "transgender"];
var BLOCK_ANYWHERE = ["nigger", "nigga", "nigglet", "nigher", "faggot", "kike", "kyke", "wetback", "zipperhead", "tranny", "chink", "spick"];
var ENDINGS = ["", "s", "es", "ed", "d", "ing", "er", "ers"];

function deLeet_(t) {
  return String(t || "").toLowerCase().replace(/0/g, "o").replace(/[1!|]/g, "i").replace(/3/g, "e")
    .replace(/[@4]/g, "a").replace(/[$5]/g, "s").replace(/7/g, "t");
}
function bad_(t) {
  var vs = [deLeet_(t), deLeet_(t).replace(/l/g, "i")];
  for (var v = 0; v < vs.length; v++) {
    var words = vs[v].split(/[^a-z]+/), squash = vs[v].replace(/[^a-z]/g, "");
    for (var i = 0; i < BLOCK_WORDS.length; i++) {
      var forms = [BLOCK_WORDS[i], BLOCK_WORDS[i].replace(/l/g, "i")];
      for (var f = 0; f < forms.length; f++) for (var e = 0; e < ENDINGS.length; e++) {
        var w = forms[f] + ENDINGS[e], w2 = forms[f].replace(/e$/, "") + ENDINGS[e];
        if (words.indexOf(w) >= 0 || words.indexOf(w2) >= 0) return true;
      }
    }
    for (var j = 0; j < BLOCK_ANYWHERE.length; j++) if (squash.indexOf(BLOCK_ANYWHERE[j]) >= 0) return true;
  }
  return false;
}
function sheet_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("scores");
  if (!sh) { sh = SpreadsheetApp.getActiveSpreadsheet().insertSheet("scores"); sh.appendRow(["uid", "name", "score", "char", "msg", "at"]); }
  return sh;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet() {
  var rows = sheet_().getDataRange().getValues().slice(1).map(function (r) {
    return { name: String(r[1]), score: Number(r[2]) || 0, char: String(r[3]), msg: String(r[4]), at: Number(r[5]) || 0 };
  }).filter(function (r) { return !bad_(r.name) && !bad_(r.msg); });
  rows.sort(function (a, b) { return b.score - a.score; });
  return out_({ scores: rows.slice(0, 10) });
}

function doPost(e) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var d = JSON.parse(e.postData.contents || "{}");
    var uid = String(d.uid || "").slice(0, 40), name = String(d.name || "").toUpperCase().replace(/[^A-Z0-9 ._-]/g, "").trim().slice(0, 12);
    var score = Math.min(100000, Math.max(0, Math.floor(Number(d.score) || 0)));
    var msg = String(d.msg || "").replace(/https?:\/\/\S+|www\.\S+/gi, "").replace(/\s+/g, " ").trim().slice(0, 60);
    var ch = String(d.char || "").slice(0, 20);
    if (!uid || !name || bad_(name)) return out_({ ok: false });
    if (bad_(msg)) msg = "";
    var sh = sheet_(), vals = sh.getDataRange().getValues();
    for (var i = 1; i < vals.length; i++) if (String(vals[i][0]) === uid) {
      sh.getRange(i + 1, 2, 1, 5).setValues([[name, Math.max(score, Number(vals[i][2]) || 0), ch, msg, Date.now()]]);
      return out_({ ok: true });
    }
    sh.appendRow([uid, name, score, ch, msg, Date.now()]);
    return out_({ ok: true });
  } finally { lock.releaseLock(); }
}
