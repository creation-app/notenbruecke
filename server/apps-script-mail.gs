// Verschickt E-Mails für den Notenbrücke-Server über das Gmail-Konto, in dem dieses Skript liegt.
// Einrichtung: script.google.com → Neues Projekt → diesen Text einfügen → Projekteinstellungen → Skripteigenschaften → KEY = ein langes Zufallswort
// → Bereitstellen → Neue Bereitstellung → Web-App → Ausführen als: Ich, Zugriff: Jeder → URL kopieren.
// Die URL und das Zufallswort kommen als MAIL_SCRIPT_URL und MAIL_SCRIPT_KEY in die GitHub-Secrets.
function doPost(e) {
  var out = function (ok) { return ContentService.createTextOutput(JSON.stringify({ ok: ok })).setMimeType(ContentService.MimeType.JSON); };
  try {
    var d = JSON.parse(e.postData.contents), key = PropertiesService.getScriptProperties().getProperty('KEY');
    if (!key || d.key !== key || !d.to || !d.subject || !d.text) return out(false);
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(d.to)) return out(false);
    MailApp.sendEmail({ to: d.to, subject: String(d.subject).slice(0, 200), body: String(d.text).slice(0, 5000), name: 'Die Notenbrücke' });
    return out(true);
  } catch (x) { return out(false); }
}
