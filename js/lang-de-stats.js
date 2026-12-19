'use strict';
/* German texts, part 3: statistics. */
I18n.register('de', {
  'Everything is computed from your own logs': 'Alles wird aus deinen eigenen Einträgen berechnet',
  '30 d': '30 T', '90 d': '90 T', '1 y': '1 J', 'All': 'Alle',
  'no clear link': 'kein klarer Zusammenhang', 'weak positive link': 'schwacher positiver Zusammenhang', 'moderate positive link': 'mittlerer positiver Zusammenhang',
  'strong positive link': 'starker positiver Zusammenhang', 'weak negative link': 'schwacher negativer Zusammenhang', 'moderate negative link': 'mittlerer negativer Zusammenhang',
  'strong negative link': 'starker negativer Zusammenhang',

  // ---- scores
  'Matches won': 'Gewonnene Matches', 'Average margin': 'Mittlerer Vorsprung', 'points against the opponent': 'Ringe gegenüber dem Gegner',
  '{n} match': '{n} Match', '{n} matches': '{n} Matches', 'average arrow in team matches': 'Pfeilschnitt in Mannschaftsmatches',
  'No {s} rounds in this period': 'Keine Runden {s} in diesem Zeitraum',
  'Score a full round and the trend, distribution and fatigue analysis appear here.': 'Schieße eine volle Runde, dann erscheinen hier Verlauf, Verteilung und Ermüdungsanalyse.',
  'competition': 'Wettkampf', 'Last 5 rounds': 'Letzte 5 Runden', '{n} vs the 5 before': '{n} ggü. den 5 davor',
  'To {n}': 'Bis {n}', 'Reached': 'Erreicht', 'from your last-5 average': 'von deinem Schnitt der letzten 5',
  'Chance of {n}': 'Chance auf {n}', 'per round, from recent spread': 'pro Runde, aus der jüngsten Streuung',
  '10s per round': '10er pro Runde', 'of arrows': 'der Pfeile', '{n}% of arrows': '{n} % der Pfeile', 'X per round': 'X pro Runde', '9s per round': '9er pro Runde', '{n} below 9': '{n} unter 9',
  'Round scores': 'Rundenergebnisse', 'Round score': 'Rundenergebnis', '5-round average': 'Schnitt über 5 Runden', '5-avg': '5er-Schnitt',
  '10s': '10er', '9s': '9er', 'Share of 10s': 'Anteil der 10er', 'Per round, percent of arrows': 'Pro Runde, Prozent der Pfeile', 'Share': 'Anteil',
  'Average arrow by end': 'Pfeilschnitt pro Passe', 'Across all rounds — shows warm-up effects and fatigue': 'Über alle Runden — zeigt Einschieß-Effekte und Ermüdung',
  'Overall {n}': 'Gesamt {n}', 'First vs second half': 'Erste gegen zweite Hälfte',
  'End-to-end consistency': 'Gleichmäßigkeit von Passe zu Passe', 'σ {n} pts': 'σ {n} Ringe', 'average spread of end scores': 'mittlere Streuung der Passenergebnisse',
  'Best end ever': 'Beste Passe überhaupt', 'Score distribution': 'Ergebnisverteilung', 'Rounds per {n}-point band': 'Runden je {n}-Ringe-Bereich', 'Band': 'Bereich',
  '{n} vs training': '{n} ggü. Training', 'Wind: {s}': 'Wind: {s}', 'Average score by situation': 'Durchschnittsergebnis nach Situation',
  'Arrows in the 7 days before': 'Pfeile in den 7 Tagen davor', 'What goes with a good score': 'Was mit guten Ergebnissen einhergeht',
  'Correlation with the round score. A link is a hint, not proof.': 'Korrelation mit dem Rundenergebnis. Ein Zusammenhang ist ein Hinweis, kein Beweis.',

  // ---- groups
  'This round has several distances': 'Diese Runde hat mehrere Distanzen',
  'Groups in centimetres cannot be pooled across {s} m. Open a {s} session to see the group at each distance, or pick a single-distance round above.':
    'Gruppen in Zentimetern lassen sich nicht über {s} m zusammenfassen. Öffne eine Einheit {s}, um die Gruppe je Distanz zu sehen, oder wähle oben eine Runde mit nur einer Distanz.',
  'No plotted arrows in this period': 'Keine gesetzten Pfeile in diesem Zeitraum',
  'Plot your arrows on the target while scoring. Group size, centre, shape and the precision you need for your goal appear here.':
    'Setze deine Pfeile beim Werten auf der Scheibe. Hier erscheinen dann Größe, Zentrum und Form der Gruppe sowie die Präzision, die du für dein Ziel brauchst.',
  'Taller than wide': 'Höher als breit',
  'Vertical errors dominate. Usual suspects: changing anchor or peep alignment, uneven pressure into the wall, a dropping bow arm, and at 50 m differences in arrow speed.':
    'Höhenfehler überwiegen. Übliche Verdächtige: wechselnder Anker oder Peep-Ausrichtung, ungleichmäßiger Druck in die Wand, ein absinkender Bogenarm und auf 50 m Unterschiede in der Pfeilgeschwindigkeit.',
  'Wider than tall': 'Breiter als hoch',
  'Horizontal errors dominate. Usual suspects: bow-hand torque, the bubble not level, pulling sideways through the release, and outdoors the wind.':
    'Seitenfehler überwiegen. Übliche Verdächtige: Verdrehen der Bogenhand, die Wasserwaage nicht im Lot, seitliches Ziehen beim Lösen und im Freien der Wind.',
  'Round group': 'Runde Gruppe',
  'Horizontal and vertical errors are balanced, so precision is limited by how steady the whole shot is rather than by one specific fault.':
    'Seiten- und Höhenfehler sind ausgeglichen; die Präzision hängt also von der Ruhe des gesamten Schusses ab und nicht von einem einzelnen Fehler.',
  'Where your arrows land': 'Wo deine Pfeile landen',
  'Last {n} plotted session': 'Letzte {n} gesetzte Einheit', 'Last {n} plotted sessions': 'Letzte {n} gesetzte Einheiten', 'cross = centre, ellipse = 2σ': 'Kreuz = Zentrum, Ellipse = 2σ',
  'Centre of all arrows': 'Zentrum aller Pfeile',
  'towards {n} o’clock — {n} cm right, {n} cm high': 'Richtung {n} Uhr — {n} cm rechts, {n} cm hoch',
  'towards {n} o’clock — {n} cm right, {n} cm low': 'Richtung {n} Uhr — {n} cm rechts, {n} cm tief',
  'towards {n} o’clock — {n} cm left, {n} cm high': 'Richtung {n} Uhr — {n} cm links, {n} cm hoch',
  'towards {n} o’clock — {n} cm left, {n} cm low': 'Richtung {n} Uhr — {n} cm links, {n} cm tief',
  'Points lost to off-centre groups': 'Ringverlust durch dezentrierte Gruppen', '{n} per round': '{n} pro Runde',
  'what the same groups would have scored if centred': 'was dieselben Gruppen zentriert gebracht hätten', 'not enough plotted arrows': 'nicht genug gesetzte Pfeile',
  'on your centre': 'auf deinem Zentrum', '{n} cm high': '{n} cm hoch', '{n} cm low': '{n} cm tief', '{n} cm right': '{n} cm rechts', '{n} cm left': '{n} cm links',
  'position relative to the centre of each session': 'Lage relativ zum Zentrum der jeweiligen Einheit',
  'The {s} spot is your weakest: {n} points per arrow below your best spot, about {n} points over a {s} round.':
    'Der {s1} Spot ist dein schwächster: {n} Ringe pro Pfeil unter deinem besten Spot, etwa {n} Ringe auf eine Runde {s2}.',
  'All three spots score alike — no spot is costing you points.': 'Alle drei Spots sind gleich stark — kein Spot kostet dich Ringe.',
  'Horizontal cm': 'Horizontal cm', 'Vertical cm': 'Vertikal cm', 'σ cm': 'σ cm',
  'needs 12+ plotted arrows in a session': 'braucht 12+ gesetzte Pfeile in einer Einheit', 'Needed for {n}': 'Nötig für {n}', 'σ {n} cm, centred': 'σ {n} cm, zentriert',
  'Model score': 'Modellergebnis', 'your precision, perfectly centred': 'deine Präzision, perfekt zentriert', 'Same precision on {s}': 'Gleiche Präzision auf {s}',
  'in calm conditions': 'bei Windstille', 'model estimate': 'Modellschätzung', 'σ horizontal × vertical': 'σ horizontal × vertikal',
  '95% within {n} cm of the centre': '95 % innerhalb {n} cm vom Zentrum', 'Group shape: {s}': 'Gruppenform: {s}', 'Height is {n}% of width': 'Höhe beträgt {n} % der Breite',
  'Precision per session': 'Präzision pro Einheit', 'Milliradians — lower is better': 'Milliradiant — kleiner ist besser', 'Needed for {n}: {n}': 'Nötig für {n}: {n}',
  'Drift during a round': 'Wanderung während einer Runde', 'Group centre per end, relative to the session centre (cm)': 'Gruppenzentrum pro Passe, relativ zum Zentrum der Einheit (cm)',
  'Left (−) / right (+)': 'Links (−) / rechts (+)', 'Low (−) / high (+)': 'Tief (−) / hoch (+)', 'Session centre': 'Zentrum der Einheit',
  'What precision is worth': 'Was Präzision wert ist', 'Expected {s} score for a centred group': 'Erwartetes Ergebnis {s} bei zentrierter Gruppe',
  'Precision in mrad (σ of the group ÷ distance). 0.50 mrad is σ {n} cm at {n} m.': 'Präzision in mrad (σ der Gruppe ÷ Distanz). 0,50 mrad entspricht σ {n} cm auf {n} m.',
  'σ cm at {n} m': 'σ cm auf {n} m', 'Expected score': 'Erwartetes Ergebnis',

  // ---- load
  'No training logged yet': 'Noch kein Training eingetragen', 'Arrow volume, weekly load and your training calendar appear here.': 'Hier erscheinen Pfeilumfang, Wochenbelastung und dein Trainingskalender.',
  'needs 4 weeks of logs': 'braucht 4 Wochen Einträge', 'below your usual load': 'unter deiner üblichen Belastung', 'steady — the sweet spot': 'stabil — der ideale Bereich',
  'sharp increase': 'deutlicher Anstieg', 'spike — consider easing off': 'Spitze — lieber etwas rausnehmen',
  'Arrows this week': 'Pfeile diese Woche', 'plan: {n}': 'Plan: {n}', '4-week average': '4-Wochen-Schnitt', 'arrows per week': 'Pfeile pro Woche',
  'Arrows in period': 'Pfeile im Zeitraum', '{n} shooting sessions': '{n} Schießeinheiten', 'peak draw weight × every arrow': 'Zuggewicht (Spitze) × jeder Pfeil',
  'Load ratio (7 d : 28 d)': 'Belastungsverhältnis (7 T : 28 T)', 'Week streak': 'Wochenserie', '{n} wk': '{n} Wo.', 'best {n}': 'Bestwert {n}', '3+ training days': '3+ Trainingstage',
  'Training days': 'Trainingstage', '{n} this week': '{n} diese Woche', 'Arrows per week': 'Pfeile pro Woche',
  'Last 16 weeks, scored and unscored': 'Letzte 16 Wochen, mit und ohne Wertung', 'running week lighter': 'laufende Woche heller', 'Week of {s}': 'Woche ab {s}', 'Week of': 'Woche ab',
  'Tonnes': 'Tonnen', 'Weekly training load': 'Wöchentliche Trainingsbelastung', 'Effort (RPE) × minutes, shooting and strength': 'Anstrengung (RPE) × Minuten, Schießen und Kraft',
  'Load (AU)': 'Belastung (AU)', 'Training calendar': 'Trainingskalender', 'Arrows per day, last 26 weeks': 'Pfeile pro Tag, letzte 26 Wochen',
  'Scoring rounds': 'Wertungsrunden', 'Training mix': 'Trainingsmix', 'Arrows by session type': 'Pfeile nach Art der Einheit',
  'Shot feel and focus': 'Schussgefühl und Fokus', 'Weekly average of your 1–5 rating': 'Wochenschnitt deiner Bewertung von 1–5',

  // ---- strength and log
  'No strength sessions in this period': 'Keine Krafteinheiten in diesem Zeitraum',
  'Log workouts from the plan and your volume and progression per exercise appear here.': 'Trage Krafttrainings aus dem Plan ein, dann erscheinen hier Umfang und Entwicklung pro Übung.',
  'Start a workout': 'Krafttraining starten', '{n} per week': '{n} pro Woche', 'weight × reps': 'Gewicht × Wdh.', 'Sets done': 'Erledigte Sätze',
  'Isometric hold time': 'Isometrische Haltezeit', 'planks and bow-specific holds': 'Stütze und bogenspezifisches Halten',
  'Volume lifted per week': 'Bewegtes Gewicht pro Woche', 'Kilograms × repetitions, last 16 weeks': 'Kilogramm × Wiederholungen, letzte 16 Wochen', 'kg lifted': 'kg bewegt',
  'Progression': 'Entwicklung', 'Heaviest set per session': 'Schwerster Satz pro Einheit', 'Top set (kg)': 'Schwerster Satz (kg)',
  'Workout split': 'Aufteilung der Krafttrainings', 'Sessions per workout': 'Einheiten pro Krafttraining',
  'Nothing logged in this period': 'Nichts eingetragen in diesem Zeitraum', 'Every scoring session, practice and workout is listed here.': 'Hier steht jede Wertungseinheit, jedes Training und jedes Krafttraining.',
  'Showing the latest {n} of {n} entries.': 'Die neuesten {n} von {n} Einträgen.',

  // ---- Vegas rounds in the WA statistics
  'Count Vegas rounds in the WA statistics': 'Vegas-Runden in der WA-Statistik mitzählen',
  'A Vegas round is also scored the WA way — X = 10, 10 = 9 — and joins the WA rounds: Vegas 600 counts as WA 18 m, Vegas 300 as a half round.':
    'Eine Vegas-Runde wird zusätzlich nach WA gewertet — X = 10, 10 = 9 — und zählt bei den WA-Runden mit: Vegas 600 als WA 18 m, Vegas 300 als halbe Runde.',
  'WA score': 'WA-Ergebnis', 'counts as {s}': 'zählt als {s}',
  'Includes {n} Vegas round, scored the WA way: X = 10, 10 = 9.': 'Enthält {n} Vegas-Runde, nach WA gewertet: X = 10, 10 = 9.',
  'Includes {n} Vegas rounds, scored the WA way: X = 10, 10 = 9.': 'Enthält {n} Vegas-Runden, nach WA gewertet: X = 10, 10 = 9.',

  // ---- small pieces
  '{n} cm high, {n} cm left': '{n} cm hoch, {n} cm links', '{n} cm high, {n} cm right': '{n} cm hoch, {n} cm rechts',
  '{n} cm low, {n} cm left': '{n} cm tief, {n} cm links', '{n} cm low, {n} cm right': '{n} cm tief, {n} cm rechts',
  'centre {n} cm towards {n} o’clock': 'Zentrum {n} cm Richtung {n} Uhr',
  'Important.': 'Wichtig.', 'Main goal.': 'Hauptziel.', 'Training competition.': 'Trainingswettkampf.',
  '{n} × {n} per side': '{n} × {n} pro Seite', '{n} × {n} s per side': '{n} × {n} s pro Seite', 'per side': 'pro Seite',
  'Important:': 'Wichtig:', 'Main goal:': 'Hauptziel:', 'Training competition:': 'Trainingswettkampf:',
  'Maximal strength:': 'Maximalkraft:', 'Strength endurance:': 'Kraftausdauer:', 'Maintenance:': 'Erhaltung:', 'Activation:': 'Aktivierung:',
  'Indoor bow': 'Hallenbogen', 'Outdoor bow': 'Freiluftbogen', 'Plan': 'Plan',
  'Vertical triple: Top, Middle, Bottom': 'Dreifach vertikal: Oben, Mitte, Unten',
  'Triangle (Vegas): Bottom left, Top, Bottom right': 'Dreieck (Vegas): Unten links, Oben, Unten rechts',
  'Zoom in': 'Vergrößern', 'Zoom out': 'Verkleinern', 'Show the whole picture': 'Ganzes Bild zeigen',
  // ---- scorecard, signatures and PDF
  'Sign & export': 'Unterschrift & PDF', 'Created with ArrowLab': 'Erstellt mit ArrowLab', 'Page': 'Seite',
  'Club': 'Verein', 'Class': 'Klasse', 'Distance': 'Distanz', 'as listed': 'wie unten', 'Sum': 'Summe', 'Subtotal': 'Zwischensumme',
  'Archer': 'Schütze/Schützin', 'Scorer': 'Schreiber/in', 'Signature': 'Unterschrift', 'Signatures': 'Unterschriften',
  'Sign inside the box with your finger.': 'Unterschreibe mit dem Finger im Feld.', 'Clear': 'Leeren', 'Use this signature': 'Unterschrift übernehmen',
  'Scorecard saved as a PDF in your downloads.': 'Schusszettel als PDF in den Downloads gespeichert.',
  'Pinch or double-tap to zoom. The PDF looks exactly like this.': 'Zum Vergrößern aufziehen oder doppelt tippen. Das PDF sieht genau so aus.',
  'On the scorecard': 'Auf dem Schusszettel', 'First and last name': 'Vor- und Nachname', 'e.g. Compound': 'z. B. Compound Herren', 'Who kept the score': 'Wer geschrieben hat',
  'Archer and scorer sign on the screen. The signatures are stored with this session on this device.':
    'Schütze/Schützin und Schreiber/in unterschreiben auf dem Bildschirm. Die Unterschriften werden mit dieser Einheit auf diesem Gerät gespeichert.',
  'Signed': 'Unterschrieben', 'Not signed': 'Nicht unterschrieben', 'Sign again': 'Neu unterschreiben', 'Sign': 'Unterschreiben', 'Remove': 'Entfernen',
  'Share PDF': 'PDF teilen', 'Save PDF': 'PDF speichern',
  'The PDF is made on this device. Nothing is uploaded.': 'Das PDF entsteht auf diesem Gerät. Es wird nichts hochgeladen.',
  'The PDF is made on this device and saved to your downloads. Sharing straight from the app works once it runs from its https address.':
    'Das PDF entsteht auf diesem Gerät und landet in den Downloads. Direktes Teilen aus der App funktioniert, sobald sie über ihre https-Adresse läuft.',
  'Your name': 'Dein Name', 'Name, club and class are printed on your scorecards.': 'Name, Verein und Klasse stehen auf deinen Schusszetteln.',
  // archive
  'Archive': 'Archiv', 'Every round, practice and workout': 'Alle Runden, Trainings und Krafteinheiten',
  'All rounds': 'Alle Runden', 'All time': 'Alle Zeiträume', 'Last {n} days': 'Letzte {n} Tage', 'Last {n} months': 'Letzte {n} Monate', 'Custom range': 'Eigener Zeitraum',
  'Period': 'Zeitraum', 'Search': 'Suche', 'Search notes, titles, scores': 'Notizen, Titel, Ergebnisse', 'Filter and sort': 'Filtern und sortieren',
  '{n} entries': '{n} Einträge', '{n} entry': '{n} Eintrag', 'best {n}': 'Bestwert {n}', 'average {n}': 'Schnitt {n}', 'Reset filters': 'Filter zurücksetzen',
  'Nothing matches these filters': 'Kein Eintrag passt zu diesen Filtern', 'Widen the period, pick another round or clear the search.': 'Erweitere den Zeitraum, wähle eine andere Runde oder leere die Suche.',
  'Nothing logged yet': 'Noch nichts eingetragen',
  'Every scored round, practice and workout is kept here, with its scorecard and group picture.': 'Hier liegen alle gewerteten Runden, Trainings und Krafteinheiten – mit Schusszettel und Trefferbild.',
  '{n} of {n} entries shown': '{n} von {n} Einträgen angezeigt', 'Show more': 'Mehr anzeigen',
  'No arrow positions were recorded for this round, so there is no group picture.': 'Für diese Runde wurden keine Pfeilpositionen gesetzt, deshalb gibt es kein Trefferbild.',
  'Full analysis': 'Ganze Auswertung', 'Sort by': 'Sortieren nach', 'Newest': 'Neueste', 'Oldest': 'Älteste', 'Best score': 'Bestes Ergebnis',
  'Best score lists scored rounds only. Across different rounds the arrow average decides.': 'Bestes Ergebnis zeigt nur gewertete Runden. Bei verschiedenen Runden entscheidet der Pfeilschnitt.',
  'Occasion': 'Anlass', 'Training rounds': 'Trainingsrunden', 'Complete rounds only': 'Nur vollständige Runden', 'Only rounds with a group picture': 'Nur Runden mit Trefferbild',
  'Only entries with notes': 'Nur Einträge mit Notizen', 'Reset': 'Zurücksetzen', 'Done|sheet': 'Fertig', 'Nothing of this kind yet.': 'Noch nichts dieser Art.',
});

/* Ends on two faces, and shoot-offs noted on their own */
I18n.register('de', {
  'Faces per end': 'Auflagen pro Passe', 'One face': 'Eine Auflage', 'Two faces': 'Zwei Auflagen',
  '{n} arrows per end, {n} on each face. The statistics compare the two faces and every arrow of the end.':
    '{n} Pfeile pro Passe, {n} auf jede Auflage. Die Statistik vergleicht die beiden Auflagen und jeden Pfeil der Passe.',
  'Choose two faces when half of each end is shot on a second face, for example six arrows on two triple faces.':
    'Wähle zwei Auflagen, wenn die Hälfte jeder Passe auf eine zweite Auflage geschossen wird, zum Beispiel sechs Pfeile auf zwei Dreifachauflagen.',
  'Two vertical triples': 'Zweimal Dreifach vertikal', 'Two triangles': 'Zwei Dreiecke', 'Face {n}': 'Auflage {n}',
  'Face by face': 'Auflage für Auflage', '{n} arrows on each per end': 'je {n} Pfeile pro Passe',
  'Arrow by arrow': 'Pfeil für Pfeil', '{n} arrows per end on two faces': '{n} Pfeile pro Passe auf zwei Auflagen',
  'Face {n}: arrows {n}–{n}': 'Auflage {n}: Pfeile {n}–{n}', '{n}% tens': '{n} % Zehner',
  'Second face against the first': 'Zweite Auflage gegenüber der ersten', '{n} per arrow': '{n} pro Pfeil',
  '{n} points over 30 arrows': '{n} Ringe auf 30 Pfeile', 'Best and weakest arrow': 'Bester und schwächster Pfeil',
  '{n} and {n}': '{n} und {n}', 'avg {n} and {n}': 'Ø {n} und {n}', 'Overall {n}': 'Gesamt {n}', 'Arrow {n}': 'Pfeil {n}',
  'Arrow 1 is the first spot of the first face; the spots are numbered in shooting order.':
    'Pfeil 1 ist der erste Spot der ersten Auflage; die Spots sind in Schussreihenfolge nummeriert.',
  'The first half of each end is face 1. Within a face the arrows count in the order they were entered.':
    'Die erste Hälfte jeder Passe ist Auflage 1. Innerhalb einer Auflage zählen die Pfeile in der Reihenfolge der Eingabe.',
  '1 session on two faces at {n} m': '1 Einheit auf zwei Auflagen auf {n} m', '{n} sessions on two faces at {n} m': '{n} Einheiten auf zwei Auflagen auf {n} m',
  'Arrow': 'Pfeil', 'Vertical cm': 'Vertikal cm',

  'Shoot-off {n} m': 'Stechen {n} m', 'single arrows': 'einzelne Pfeile', 'Shoot-off {n}': 'Stechen {n}', 'Next shoot-off': 'Nächstes Stechen',
  'No.': 'Nr.', 'From the centre': 'Abstand zur Mitte', 'From the centre (cm)': 'Abstand zur Mitte (cm)', '{n} cm from the centre': '{n} cm von der Mitte',
  'This shoot-off': 'Dieses Stechen',
  'Optional. The higher arrow wins; if both score the same, the one closer to the centre.': 'Freiwillig. Der höhere Pfeil gewinnt; bei gleichem Wert der, der näher an der Mitte steckt.',
  'closest {n} cm': 'nächster {n} cm', 'Shoot-offs won': 'Gewonnene Stechen', 'Shoot-offs': 'Stechen',
  'No shoot-offs in this period': 'Keine Stechen in diesem Zeitraum',
  'Every shoot-off arrow is kept with its value, how far it was from the centre and, if you like, whether it won.':
    'Jeder Stechpfeil wird mit seinem Wert gespeichert, mit dem Abstand zur Mitte und, wenn du magst, ob er gewonnen hat.',
  'Note shoot-offs': 'Stechen notieren', '{n} vs your other arrows at {n} m': '{n} ggü. deinen anderen Pfeilen auf {n} m',
  'otherwise {n}%': 'sonst {n} %', 'otherwise {n} cm': 'sonst {n} cm', '9 or better': '9 oder besser', '{n} plotted': '{n} gesetzt',
  'Closest arrow': 'Nächster Pfeil', 'half of them within {n} cm': 'die Hälfte innerhalb von {n} cm',
  'In competition': 'Im Wettkampf', 'training {n}': 'Training {n}',
  'Where shoot-off arrows land': 'Wo Stechpfeile landen', '{n} plotted arrows': '{n} gesetzte Pfeile', 'Centre of all arrows': 'Zentrum aller Pfeile',
  'Session by session': 'Einheit für Einheit', 'Average shoot-off arrow': 'Durchschnittlicher Stechpfeil', 'Other arrows {n}': 'Andere Pfeile {n}',
  'What an arrow was worth': 'Was ein Pfeil wert war', 'Shoot-offs with a result, by the value of your arrow': 'Stechen mit Ergebnis, nach dem Wert deines Pfeils',
  'won {n} of {n}': '{n} von {n} gewonnen', 'Shoot-offs in matches': 'Stechen in Matches',
  'Tied matches at {n} m that went to a shoot-off': 'Unentschiedene Matches auf {n} m, die ins Stechen gingen',
  'Place {n} of {n}': 'Platz {n} von {n}',
  'Spread': 'Streuung',
  'Full screen': 'Vollbild', 'Group picture, full screen': 'Trefferbild, Vollbild',
});
