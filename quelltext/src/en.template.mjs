// Englische Seite (notenbruecke.de/en/): Ersetzungen im Seiten-Gerüst (index.template.html), angewendet beim Bauen.
// Jede Ersetzung muss genau einmal passen, sonst bricht der Bau ab (damit nach Änderungen am Gerüst nichts unübersetzt bleibt).
export const EN_HEAD_REPLACE = [
  ['<html lang="de">', '<html lang="en">'],
  ['<title>Die Notenbrücke – Noten lesen lernen als Spiel für Klavier und Gitarre</title>', '<title>Notenbrücke – Learn to Read Sheet Music: a Game for Piano and Guitar</title>'],
  ['<meta name="description" content="Noten lesen lernen mit einem Spiel: Lies die Note, spiel sie am Klavier oder auf der Gitarre, und die Brücke wächst. Im Browser, ohne Installation, die ersten Level kostenlos.">',
    '<meta name="description" content="Learn to read sheet music with a game: read the note, play it on your piano or guitar, and the bridge grows. Treble clef, bass clef, sharps and flats. In the browser, no install, first levels free.">'],
  ['<link rel="canonical" href="https://notenbruecke.de/">', '<link rel="canonical" href="https://notenbruecke.de/en/">'],
  ['<meta property="og:site_name" content="Die Notenbrücke">', '<meta property="og:site_name" content="Notenbrücke">'],
  ['<meta property="og:locale" content="de_DE">', '<meta property="og:locale" content="en_US">\n<meta property="og:locale:alternate" content="de_DE">'],
  ['<meta property="og:url" content="https://notenbruecke.de/">', '<meta property="og:url" content="https://notenbruecke.de/en/">'],
  ['<meta property="og:title" content="Die Notenbrücke – Noten lesen lernen als Spiel">', '<meta property="og:title" content="Notenbrücke – Learn to Read Sheet Music as a Game">'],
  ['<meta property="og:description" content="Lies die Note, spiel sie am Klavier oder auf der Gitarre, und die Brücke wächst. Die ersten Level sind kostenlos.">', '<meta property="og:description" content="Read the note, play it on your piano or guitar, and the bridge grows. The first levels are free.">'],
  ['<meta property="og:image" content="https://notenbruecke.de/og.png">', '<meta property="og:image" content="https://notenbruecke.de/og-en.png">'],
  ['<meta property="og:image:alt" content="Startbild der Notenbrücke: Pixel-Brücke über einer Notenlinie">', '<meta property="og:image:alt" content="Notenbrücke title screen: a pixel bridge over a music staff">'],
  ['<meta name="apple-mobile-web-app-title" content="Notenbrücke">', '<meta name="apple-mobile-web-app-title" content="Notenbrücke">'],
];
/** Strukturierte Daten (JSON-LD) der englischen Seite. Preise wie auf der deutschen Seite (Euro). */
export const EN_JSONLD = { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Notenbrücke', alternateName: 'Die Notenbrücke', url: 'https://notenbruecke.de/en/', inLanguage: 'en', applicationCategory: 'EducationalApplication', applicationSubCategory: 'Music', operatingSystem: 'Browser (Windows, macOS, Android, iOS)',
  description: 'A game for learning to read sheet music on the piano and guitar: learn the treble clef, bass clef, sharps and flats with play, with recognition of the notes you play through the microphone.', image: 'https://notenbruecke.de/og-en.png', educationalUse: 'Learning to read music', audience: { '@type': 'EducationalAudience', educationalRole: 'student' },
  offers: [{ '@type': 'Offer', name: 'Trial levels', price: '0', priceCurrency: 'EUR' }, { '@type': 'Offer', name: 'Monthly subscription', price: '4.99', priceCurrency: 'EUR' }, { '@type': 'Offer', name: 'Yearly subscription', price: '29.99', priceCurrency: 'EUR' }] };
export const EN_BODY_REPLACE = [
  ['aria-label="Spielwelt"', 'aria-label="Game world"'],
  ['<button class="pause snd" id="sndHud" aria-label="Ton ausschalten">', '<button class="pause snd" id="sndHud" aria-label="Turn sound off">'],
  ['<button class="pause snd float" id="sndBtn" aria-label="Ton ausschalten">', '<button class="pause snd float" id="sndBtn" aria-label="Turn sound off">'],
];
/** Text für Suchmaschinen (versteckter Artikel unter dem Spiel), englisch. */
export const EN_ARTICLE = `<article id="ueber" hidden><h1>Notenbrücke: learn to read sheet music as a game</h1>
<p>Notenbrücke (“note bridge”) is a music reading game for piano and guitar. A note appears on the screen, you play it on your instrument, and the bridge grows a little further. The microphone listens and recognizes the note directly on the device. Without an instrument, you tap on-screen piano keys or an on-screen fretboard.</p>
<h2>What you learn</h2>
<ul><li>Reading notes in the treble clef and bass clef quickly and confidently</li><li>Ledger lines, sharps and flats, and where the notes are on the piano keys or guitar strings</li><li>Sight-reading small melodies, from folk songs to Beethoven</li></ul>
<h2>Who it's for</h2>
<p>For kids, teens and adults who are starting piano or guitar lessons or still feel unsure about reading music. A fun music theory game for beginners: note names C D E F G A B, the grand staff and note reading practice. Teachers can follow their students' progress.</p>
<h2>How it works</h2>
<p>Notenbrücke runs in the browser on computer, tablet and phone, with no installation. The first levels are free. After that you continue with a subscription: €4.99 a month or €29.99 a year, cancel at any time.</p>
<h2>Practice without the game</h2>
<p><a href="/en/note-test/">60-second note test</a> · <a href="/en/how-to-read-sheet-music/">How to read sheet music</a> · <a href="/en/note-worksheets/">Printable worksheets</a></p></article>`;
