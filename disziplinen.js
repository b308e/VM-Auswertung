/* =====================================================================
 * disziplinen.js – VM-Auswertung
 * ---------------------------------------------------------------------
 * Enthält ALLE 394 Disziplinen aus den vier Listen:
 *   DSB 114 · BDS-SP 242 · BDS-W 26 · BDS-SC 12
 * Die Daten sind bereinigt und fest eingebettet.
 * Ein Datei-Import ist NICHT mehr nötig, die vier Originaldateien
 * (dsb.js, bds-sp.js, bds-w.js, bds-sc.js) werden nicht mehr geladen.
 *
 * Zeilenformat: nr|nr2|titelIdx|waffeIdx|art|wbk|schuss|einheit|speed
 *   einheit  r = Ringe · t = Treffer · p = Punkte · z = Sekunden
 *   speed    1 = Wert wird aus Treffer minus Zeit berechnet
 * ===================================================================== */
'use strict';

const DSB_BLOCK = {
  '1':'Gewehr / Büchse', '2':'Pistole / Revolver', '3':'Flinte',
  '4':'Laufende Scheibe', '5':'Armbrust', '6':'Bogen',
  '7':'Vorderlader', '8':'Sommerbiathlon'
};

const BDS_BLOCK = {
  '11':'Präzision 25 m KW','12':'Mehrdistanz KW','13':'Fallscheiben GK-Pistole',
  '14':'Speed KW','15':'Fallscheiben KK-Pistole','20':'Präzision 25 m Büchse',
  '21':'Präzision 50 m','22':'Intervall 50 m','23':'Zeitserie 50 m','24':'Fertigkeit 50 m',
  '25':'Fallscheiben GK-Büchse','26':'Symbolscheibe 50 m','27':'Fallscheiben KK-Büchse',
  '28':'Präzision 25 m Büchse (alt)','31':'Präzision 100 m','32':'Intervall 100 m',
  '33':'Zeitserie 100 m','34':'Fertigkeit 100 m','38':'Mehrdistanz Büchse LW',
  '41':'Präzision 300 m','43':'Speed Flinte','44':'Fallscheiben Flinte',
  '45':'Mehrdistanz Flinte','46':'Speed Büchse','47':'Wurfscheibe',
  '48':'Mehrdistanz Büchse','49':'Long Range 500 m',
  '51':'Silhouetten Big Bore Pistol','52':'Silhouetten Small Bore Pistol',
  '53':'Silhouetten Field Pistol','54':'Silhouetten Big Bore Rifle',
  '55':'Silhouetten Small Bore Rifle','61':'Perkussion Kurzwaffe',
  '64':'Perkussion Gewehr','65':'Perkussion Gewehr (alt)','71':'Field Target',
  '81':'IPSC Kurzwaffe','82':'IPSC Flinte','83':'IPSC Büchse / Mini Rifle','84':'IPSC PCC',
  '91':'Western 1890er','92':'Western 1880er','93':'Western 1870er',
  '94':'Western 97-11 / 1900 / 1917','95':'Western Sidematch','100':'Steel Challenge'
};

const EINHEIT = {
  r: { key:'ringe',   label:'Ringe' },
  t: { key:'treffer', label:'Treffer' },
  p: { key:'punkte',  label:'Punkte' },
  z: { key:'zeit',    label:'Sekunden' }
};

const WBK_LABEL = {
  frei:'frei', gruen:'Grün', gelb:'Gelb', beide:'Grün/Gelb', offen:'offen'
};

/* ---------- Titel-Liste ---------- */
const TITEL = ["Luftgewehr 10 m","Luftgewehr Auflage 10 m","Luftgewehr 3-Stellung 10 m","Zimmerstutzen 15/10 m","Zimmerstutzen Auflage 15 m","KK Gewehr 100 m","KK Gewehr Auflage 100 m","GK 50 m Feuerstutzen","GK 100 m Feuerstutzen","KK-Sportgewehr 50 m 3x20","KK-Sportgewehr Auflage 50 m","KK Gewehr 50 m","KK Gewehr 50 m Zielfernrohr aufgelegt","KK Gewehr 100 m Zielfernrohr aufgelegt","KK-Sportgewehr 50 m Mehrlader","GK-Standardgewehr","GK Standardgewehr","GK Standardgewehr Mehrlader","Unterhebelrepetierer","Ordonnanzgewehr 100 m","GK Sportgewehr 300 m","GK-Freigewehr 50 m 120 Schuss","GK-Freigewehr 300 m 120 Schuss","GK-Freigewehr 100 m 120 Schuss","GK-Liegendkampf 50 m","GK-Liegendkampf Mehrlader 50 m","GK-Liegendkampf 300 m","GK-Liegendkampf 100 m","GK-Liegendkampf Mehrlader 300 m","GK Liegendkampf Mehrlader 50 m","GK Liegendkampf Mehrlader 100 m","10 m Luftpistole","10 m Luftpistole Auflage","10 m Mehrschüssig-Luftpistole","10 m Luftpistole Mehrkampf","10 m Luftpistole Standard","50 m Pistole","50 m Pistole Auflage","25 m Schnellfeuerpistole","25 m Schnellfeuerpistole Nachwuchs","25 m Pistole","25 m Pistole Nachwuchswettbewerb","25 m Sportpistole Auflage – Präzision","25 m Zentralfeuerpistole","Großkaliberpistole 30","Großkaliberpistole 32","25 m Pistole 9 mm","Großkaliberpistole .38","25 m Revolver .357 Magn.","Großkaliberpistole 10 mm","Großkaliberrevolver .41","25 m Revolver .44 Magn.","25 m Pistole .45","25 m Standardpistole","Flinte Trap","Flinte Doppeltrap","Flinte Skeet","Flinte Compak-Sporting","Flinte Parcours-Sporting","Flinte Universal-Trap","Laufende Scheibe 10 m","Laufende Scheibe 10 m MIX","Laufende Scheibe 50 m","Laufende Scheibe 50 m MIX","Armbrust 10 m","Armbrust 10 m Auflage","Armbrust international 30 m","Armbrust national Scheibe","Armbrust national Stern","Armbrust national – kombiniert","Armbrust national Adler","Feldarmbrust IAU 600 – 18 m","Feldarmbrust IAU 600 – 25 m","Feldarmbrust IAU 900","Bogen WA im Freien Recurve","Bogen WA im Freien Compound","Bogen WA im Freien Blankbogen","Bogen WA Halle Recurve","Bogen WA Halle Compound","Blankbogen Halle","Feldbogen Recurve","Feldbogen Blank","Feldbogen Compound","Bogen 3D Recurve","Bogen 3D Compound","Bogen 3D Blankbogen","Bogen 3D Langbogen","Bogen 3D Traditioneller Bogen","Perkussionsgewehr 50 m","Perkussionsgewehr 50 m – Auflage","Perkussionsfreigewehr 100 m","Perkussionsfreigewehr 300 m","Perkussionsdienstgewehr 100 m","Perkussionsdienstgewehr","Steinschlossgewehr","Steinschlossgewehr 100 m","Luntenschlossgewehr","Musket 50 m","25 m Perkussionsrevolver","25 m Perkussionspistole","25 m Perkussionspistole – Auflage","25 m Steinschlosspistole","Luntenschlosspistole","Perkussionsflinte","Steinschlossflinte","Sommerbiathlon 10 m","Sommerbiathlon 50 m","Präzision 25 m (Kurzwaffe)","Mehrdistanz (Kurzwaffe)","Fallscheiben 25 m (GK-Pistole)","Fallscheiben 25 m (KK-Pistole)","Speed 25 m (Kurzwaffe)","Präzision 25 m (Büchse)","Präzision 50 m","Intervall 50 m","Zeitserie 50 m","Fertigkeit 50 m","Fallscheiben 25 m (GK-Büchse)","Fallscheiben 25 m (KK-Büchse)","Symbolscheibe 50 m","Präzision 100 m","Intervall 100 m","Zeitserie 100 m","Fertigkeit 100 m","Mehrdistanz (Büchse LW-Kaliber)","Präzision 300 m","Speed 25 m (Flinte)","Fallscheiben 15 m (Flinte)","Mehrdistanz (Flinte)","Speed 25 m (Büchse)","Wurfscheibe","Mehrdistanz (Büchse)","Long Range 500 m","Silhouetten","Perkussion","Field Target","IPSC Kurzwaffe","IPSC Kurzwaffe KK","IPSC Flinte","IPSC Büchse","IPSC Mini Rifle","IPSC PCC","Western","Western Sidematch","Steel Challenge"];

/* ---------- Waffen-Liste ---------- */
const WAFFE = ["Einzellader, Mehrlader als Einzellader · 4,5 mm","Einzellader · 4,65 mm","Einzellader, Mehrlader als Einzellader · 5,6 mm / .22 lr / .22 lfb","Einzellader · 8,38 mm (8,15 x 46R)","Einzellader; Mehrlader als Einzellader · 5,6 mm / .22 lr / .22 lfb","Mehrlader; Einzellader zulässig · 5,6 mm / .22 lr / .22 lfb","Einzellader; Mehrlader als Einzellader · ≥ 8 mm","Einzellader, Mehrlader als Einzellader · ≤ 8 mm","Mehrlader, Einzellader zulässig · ≤ 8 mm","Mehrlader · 5,6 mm / .22 lfb","Mehrlader · ≤ 11,63 mm (.45)","Mehrlader · ≤ 8 mm","Mehrlader, Einzellader zulässig · 5,6 mm / .22 lr / .22 lfb","Mehrlader; Einzellader zulässig · ≤ 8 mm","Einzellader; Mehrlader als Einzellader · 4,5 mm","Mehrlader · 4,5 mm","Mehrlader · 5,6 mm / .22 lr / .22 lfb","Mehrlader · 7,62 – 9,65 mm","Mehrlader · 7,62 – 7,63 mm","Mehrlader · 7,65 mm","Mehrlader · 9 mm Luger (9x19)","Mehrlader · .38","Mehrlader · .357 Magn.","Mehrlader · 10 mm","Mehrlader · .41","Mehrlader · .44 Magn.","Mehrlader · .45","Kaliber 12/70; Schrote max. 2,6 mm; max. 24,5 g","Einzellader, Mehrlader als Einzellader · 5,6 mm / .22 LR / .22 HP","Einzellader; Mehrlader als Einzellader · 5,6 mm / .22 LR / .22 HP","Armbrust · Bolzen Ø 4,5 mm ±0,05 mm","Armbrust · Bolzen Ø 6,0 mm ±0,05 mm","Armbrust · Bolzen-Kopffläche 24,3x24,3 mm oder Ø 26,8 mm","Armbrust · Bolzen Ø 6,0 mm / Kopffläche 24,3x24,3 mm oder Ø 26,8","Armbrust · Pfeile","","Einzellader · beliebig","Einzellader · ≥ 13,5 mm","Einzellader · beliebig Rundkugel","Luntenschlossgewehre mit glattem Lauf · beliebig","Einzellader · ≥ 16,5 mm Rundkugel","Mehrlader · beliebig","Luntenschlosspistolen mit glattem Lauf · ≥ 8,6 mm","beliebig 2,6 mm, max. 35 g","Mehrlader; Einzellader zulässig · 4,5 mm","Pistole bis 9 mm","Pistole über 9 mm","Pistole Magnum bis .357","Pistole Magnum über .357","Revolver bis .38","Revolver über .38","Revolver Magnum bis .357","Revolver Magnum über .357","Freie Klasse Pistole/Revolver .22/5,6 mm offene Visierung","Freie Klasse Pistole/Revolver mindestens .30/7,62 mm","Freie Klasse Pistole/Revolver .22/5,6 mm mit Optik","Dienst-Sportpistole/-revolver","Freie Klasse Pistole/Revolver .32 S&W long","Revolver unter 4\"","Revolver bis. 38","Dienstpistole 2","Pistole","Revolver","Freie Klasse Pistole mindestens .30/7,62 mm","Freie Klasse Revolver mindestens .30/7,62 mm","Freie Klasse Pistole .22 lfb/5,6 mm offene Visierung","Freie Klasse Revolver .22 lfb/5,6 mm offene Visierung","Freie Klasse Pistole .22/5,6 mm mit Optik","Freie Klasse Revolver .22/5,6 mm mit Optik","Pistole Standardkaliber","Pistole Magnum (alle)","Revolver Standardkaliber","Revolver Magnum (alle)","Freie Klasse Pistole .22/5,6 mm offene Visierung","Single Action Revolver","Freie Klasse Revolver .22/5,6 mm offene Visierung","Sportgewehr Selbstlader für Kurzwaffenpatronen (SG SL KW off. Vis.) offene Visierung","Sportgewehr Selbstlader KK optische Visierung (SG SL KK opt. Vis.)","Repetierbüchse für Kurzwaffenpatrone offene Visierung (RB KW off.Vis.)","Repetierbüchse Kleinkaliber offene Visierung (RB KK off. Vis)","Sportgewehr Selbstlader für Kurzwaffenpatronen (SG SL KW opt. Vis.) opt. Visierung","Repetierbüchse für Kurzwaffenpatrone optische Visierung (RB KW opt.Vis.)","Sportgewehr Selbstlader KK offene Visierung (SG SL KK off. Vis.)","Repetierbüchse Kleinkaliber, optische Visierung (RB KK opt. Vis)","Dienstsportgewehr KK offene Kimme (DSG KK)","Dienstsportgewehr KK geschlossene Kimme + Diopter (DSG D KK)","Matchsportgewehr KK (MSG KK)","Präzisionssportgewehr KK (PSG KK)","Freie Klasse (FSG) nur .22 WinMag oder .17 HMR","Sportgewehr Selbstlader für Kurzwaffenpatronen mit optischer Visierung (SG SL KW opt.V.)","Zielfernrohrgewehr KK (ZG 50 KK)","Repetierbüchse Kleinkaliber optische Visierung (RB KK opt. Vis)","Zielfernrohrgewehr Kurzwaffenpatrone (ZG 50 KW.)","Präzisionsgewehr Kleinkaliber Light Varmint (PG KK LV)","Präzisionsgewehr Kleinkaliber Heavy Varmint (PG KK HV)","Sportgewehr Selbstlader für Kurzwaffenpatronen offene Visierung (SG SL KW off. Vis.)","Sportgewehr Selbstlader für Kurzwaffenpatronen mit optischer Visierung (SG SL KW opt.Vis.)","Sportgewehr Selbstlader f. Kurzwaffenpatronen – offene Visierung (SG SL KW off.Vis)","Sportgewehr Selbstlader Kleinkaliber – optische Visierung (SG SL KK opt.Vis)","Sportgewehr Selbstlader f. Kurzwaffenpatronen – optische Visierung (SG SL KW opt.Vis)","Sportgewehr Selbstlader Kleinkaliber – offene Visierung (SG SL KW off.Vis)","Repetierbüchse für Kurzwaffenpatrone optische Visierung RB KW opt.Vis.)","Matchsportgewehr (MSG)","Präzisionssportgewehr (PSG)","Jagdgewehr bis 6,4 mm (JG b. 6,4 mm)","Jagdgewehr über 6,4 mm (JG ü. 6,4 mm)","Unterhebelrepetierer (LA)","Dienstsportgewehr offene Kimme (DSG oK)","Dienstsportgewehr geschlossene Kimme und Diopter (DSG gK+D)","Präzisionsgewehr bis 7 mm (PG 100 b. 7 mm)","Dienstsportgewehr Selbstlader offene Kimme (DSG SL ok)","Dienstsportgewehr Selbstlader geschlossene Kimme und Diopter (DSG SL gk + D)","Dienstsportgewehr Zielfernrohr (DSG ZF)","Sportgewehr Selbstlader offene Visierung Hülsenlänge unter 47 mm (SG SL off. Vis. HL u.47mm)","Sportgewehr Selbstlader offene Visierung Hülsenlänge mind. 47 mm (SG SL off. Vis. HL mind. 47mm)","Sportgewehr Selbstlader optische Visierung Hülsenlänge unter 47 mm (SG SL opt.Vis. HL u.47mm)","Sportgewehr Selbstlader optische Visierung Hülsenlänge mind. 47 mm (SG SL opt.Vis. HL mind. 47mm)","Zielfernrohrgewehr über 7 mm (ZG 100 ü. 7 mm)","Zielfernrohrgewehr bis 7 mm (ZG 100 b. 7 mm)","Präzisionsgewehr über 7 mm (PG 100 ü. 7 mm)","Zielfernrohrgewehr Selbstlader (ZG SL 100)","Zielfernrohrgewehr Kleinkaliber 100 m (ZG KK 100)","Büchse Kleinkaliber 100 m offene / geschlossene Visierung","Sportgewehr Selbstlader optische Visierung","Dienstsportgewehr Selbstlader offene /geschlossene Visierung (DSG SL off/geschl.Vis.)","Zielfernrohrgewehr Selbstlader 100 m Hülsenlänge unter 47 mm (ZG SL 100 HL u.47mm)","Zielfernrohrgewehr Selbstlader 100 m Hülsenlänge mind. 47 mm (ZG SL 100 HL mind. 47mm)","Sportgewehr Selbstlader optische Visierung Hülsenlänge unter 47 mm (SG SL opt. Vis. HL u.47mm)","Sportgewehr Selbstlader optische Visierung Hülsenlänge mind. 47 mm (SG SL opt. Vis. HL mind. 47mm)","Hochleistungsgewehr (HG)","Zielfernrohrgewehr Selbstlader (ZG SL 300)","Zielfernrohrgewehr über 7 mm (ZG 300 ü. 7 mm)","Präzisionsgewehr bis 7 mm (PG 300 b. 7 mm)","Präzisionsgewehr über 7 mm (PG 300 ü. 7 mm)","Zielfernrohrgewehr bis 7 mm (ZG 300 b. 7 mm)","Selbstladeflinte offene Visierung","Selbstladeflinte optische Visierung","Repetierflinte offene Visierung","Repetierflinte optische Visierung","Doppelflinte mit Ejektor","Doppelflinte ohne Ejektor","Freie Klasse","Trap","Skeet","Skeet Vorderschaftrepetierflinte","Parcours","Parcours- Vorderschaftrepetierflinte","Repetierbüchse KK optische Visierung","Long Range F/TR (LR1)","Long Range Open (LR2)","Long Range Magnum (LR3)","Long Range Ultra Magnum (LR4)","Long Range Semi Auto (LR 5)","Long Range Semi Auto Open (LR 6)","Long Range Standard (LR7)","Long Range Standard Open (LR8)","Big Bore Pistol-Revolver","Big Bore Pistol-Production","Big Bore Pistol-Standing","Big Bore Pistol-Unlimited","Small Bore Pistol-Revolver","Small Bore Pistol-Production","Small Bore Pistol-Standing","Small Bore Pistol-Unlimited","Field Pistol-Production","Field Pistol-Production any sights","Big Bore Rifle-Silhouette","Big Bore Rifle-Hunting","Small Bore Rifle-Silhouette","Small Bore Rifle-Light","Standard Perkussionspistole","Freie Perkussionspistole","Standard Steinschlosspistole gezogener Lauf","Standard Steinschlosspistole glatter Lauf","Standard Perkussionsrevolver I","Standard Perkussionsrevolver II","Standard Perkussionsrevolver offener Rahmen","Freier Perkussionsrevolver","Standard Patronen Revolver","Standard Radschlosspistole","Standard Perkussionsgewehr I","Standard Perkussionsgewehr II","Freies Perkussionsgewehr","Standard Perkussionsdienstgewehr","Perkussions-Hinterlader","Standard Steinschlossgewehr gezogener Lauf I","Standard Steinschlossgewehr gezogener Lauf II","Muskete","Standard Einzelladergewehr","Standard Mehrladergewehr","Standard Radschlossgewehr","Klasse 1 Pressluftgewehren maximal 16,3 Joule","Klasse 2 Feder und Gasdruckkolbengewehre maximal 16,3 Joule","Open Division","Standard Division Pistole","Production Division","Standard Division Revolver","Classic Division","Production Optic Division","Standard Division Kleinkaliber-Pistole","Open Division Kleinkaliber-Pistole","Classic Division Kleinkaliber-Pistole","Modifizierte Division","Standard Division","Standard Division Repetierer","Open Division Selbstlader","Standard Division Selbstlader","Manuel Division Contemporary","Manuel Division Bolt","Mini Rifle Open Division Kleinkaliber","Mini Rifle Standard Division Kleinkaliber","PCC Optics","PCC Iron","Pistole mit Anschlagschaft, offene Visierung","Pistole mit Anschlagschaft, optische Visierung","Freie Klasse Pistole .22/5,6 mm mit Anschlagschaft, mit Optik","1890er Revolver bis 1899, starre Visierung (W.2.1.1 / W 6.1.1 / W 6.1.4)","1890er Revolver bis 1899, verstellbare Visierung (W.2.1.1 / W 6.1.1)","1890er Vorderschaftrepetierbüchse (W 2.1.2 / W 6.1.1 / W 6.1.4)","1890er Unterhebelrepetierbüchse (W 2.1.2 / W 6.1.1 / W 6.1.4)","1890er Vorderschaftrepetierflinte bis 1897 (zivil) (W 2.1.3 / W 6.1.1 W 6.1.4)","1890er Unterhebelrepetierflinte bis 1887 (W 2.1.3 / W 6.1.1 / W 6.1.4)","1890er Doppelflinte (W 2.1.3 / W 6.1.1 / W 6.1.4)","1880er Revolver bis 1890, starre Visierung (W 2.1.1 / W 6.1.2)","1880er Vorderschaftrepetierbüchse bis 1884 (W 2.1.2 / W 6.1.2)","1880er Unterhebelrepetierbüchse bis 1884 (W 2.1.2 / W 6.1.2)","1880er Unterhebelrepetierflinte bis 1887 (W 2.1.3 / W 6.1.2)","1880er Hahndoppelflinte (W 2.1.3 / W 6.1.2 / W 6.1.4)","1870er VL-Revolver bis 1870, starre Visierung (W 2.1.1 / W 6.1.3 / W 6.1.4)","1870er Unterhebelrepetierbüchse bis 1873 (W 2.1.2 / W 6.1.3 / W 6.1.4)","1870er Hahndoppelflinte (W 2.1.3 / W 6.1.3 / W 6.1.4)","97-11 halbautomatische Pistole Std. (W 10.1 / W 10.7.1 / W 10.7.2)","97-11 halbautomatische Pistole Mod. (W 10.1 / W 10.7.1 / W 10.7.3)","97-11 Vorderschaftrepetierbüchse (W 10.1 / W 10.7.5)","97-11 Unterhebelrepetierbüchse (W 10.1 / W 10.7.5)","97-11 Vorderschaftrepetierflinte Mod.1897 (auch mil.) (W 10.1 / W 10.7.7)","1900 (Double Action Only) Revolver (W 11.1)","1900 (Double Action Only) Unterhebel- & Vorderschaftsrepetierflinte (W 11.1)","1917 (Double Action Only) Revolver (W 12.1)","1917 (Double Action Only) Unterhebel- & Vorderschaftsrepetierflinte (W 12.1)","Unterhebelrepetierbüchse (W 7.4.4.1 / W 7.5.5.2)","Einzellader Büchse (W 7.4.4.1 / W 7.5.5.1)","Open Pistol","Open Revolver","Standard Pistol","Standard Revolver","Open Rimfire Pistol","Standard Rimfire Pistol","Open Semi Auto Rifle","Open Manual Rifle","Standard Semi Auto Rifle","Standard Manual Rifle","Open Rimfire Rifle","Standard Rimfire Rifle"];

/* ---------- Disziplinen-Rohdaten (394 Zeilen) ---------- */
const ROHDATEN = `1.10||0|0|LW|frei|60|r|0
1.11||1|0|LW|frei|30|r|0
1.20||2|0|LW|frei|60|r|0
1.30||3|1|LW|gelb|30|r|0
1.31||4|1|LW|gelb|30|r|0
1.35||5|2|LW|gelb|30|r|0
1.36||6|2|LW|gelb|30|r|0
1.37||7|3|LW|gelb||r|0
1.38||8|3|LW|gelb|15|r|0
1.40||9|4|LW|gelb|60|r|0
1.41||10|4|LW|gelb|30|r|0
1.42||11|4|LW|gelb|30|r|0
1.43||12|4|LW|gelb|30|r|0
1.44||13|4|LW|gelb|30|r|0
1.45||14|5|LW|gelb|30|r|0
1.50||15|6|LW|gelb|60|r|0
1.51||16|7|LW|gelb|60|r|0
1.52||16|7|LW|gelb|60|r|0
1.53||17|8|LW|gelb|60|r|0
1.54||17|8|LW|gelb|60|r|0
1.55||17|8|LW|gelb|60|r|0
1.56||18|9|LW|gelb|40|r|0
1.57||18|10|LW|gelb|40|r|0
1.58 O||19|11|LW|gelb|40|r|0
1.58 G||19|11|LW|gelb|40|r|0
1.59||20|7|LW|gelb|60|r|0
1.60||21|2|LW|gelb|120|r|0
1.70||22|7|LW|gelb|120|r|0
1.71||21|7|LW|gelb|120|r|0
1.72||23|7|LW|gelb|120|r|0
1.80||24|2|LW|gelb|60|r|0
1.85||25|12|LW|gelb|60|r|0
1.90||26|7|LW|gelb|60|r|0
1.91||24|7|LW|gelb|60|r|0
1.92||27|7|LW|gelb|60|r|0
1.95||28|13|LW|gelb|60|r|0
1.96||29|13|LW|gelb|60|r|0
1.97||30|13|LW|gelb|60|r|0
2.10||31|14|KW|frei|60|r|0
2.11||32|14|KW|frei|30|r|0
2.16||33|15|KW|frei|60|r|0
2.17||34|15|KW|frei|40|r|0
2.18||35|15|KW|frei|40|r|0
2.20||36|4|KW|gelb|60|r|0
2.21||37|2|KW|gelb|30|r|0
2.30||38|16|KW|gruen|60|r|0
2.31||39|16|KW|gruen|60|r|0
2.40||40|16|KW|gruen|60|r|0
2.41||41|16|KW|gruen|60|r|0
2.42||42|16|KW|gruen|30|r|0
2.45||43|17|KW|gruen|60|r|0
2.51||44|18|KW|gruen|40|r|0
2.52||45|19|KW|gruen|40|r|0
2.53||46|20|KW|gruen|40|r|0
2.54||47|21|KW|gruen|40|r|0
2.55||48|22|KW|gruen|40|r|0
2.56||49|23|KW|gruen|40|r|0
2.57||50|24|KW|gruen|40|r|0
2.58||51|25|KW|gruen|40|r|0
2.59||52|26|KW|gruen|40|r|0
2.60||53|16|KW|gruen|60|r|0
3.10||54|27|LW|gelb|75|t|0
3.15||55|27|LW|gelb|150|t|0
3.20||56|27|LW|gelb|75|t|0
3.30||57|27|LW|gelb|75|t|0
3.35||58|27|LW|gelb|75|t|0
3.40||59|27|LW|gelb|75|t|0
4.10||60|0|LW|frei|60|r|0
4.15||61|0|LW|frei|40|r|0
4.20||62|28|LW|gelb|60|r|0
4.25||63|29|LW|gelb|40|r|0
5.10||64|30|SG|frei|40|r|0
5.11||65|30|SG|frei|30|r|0
5.20||66|31|SG|frei|60|r|0
5.31||67|31|SG|frei|20|r|0
5.32||68|32|SG|frei|15|r|0
5.33||69|33|SG|frei|15|r|0
5.34||70|32|SG|frei|15|r|0
5.41||71|34|SG|frei|60|r|0
5.42||72|34|SG|frei|60|r|0
5.43||73|34|SG|frei|90|r|0
6.10||74|35|SG|frei|144|r|0
6.15||75|35|SG|frei|72|r|0
6.16||76|35|SG|frei|144|r|0
6.20||77|35|SG|frei|60|r|0
6.25||78|35|SG|frei|60|r|0
6.26||79|35|SG|frei|60|r|0
6.30||80|35|SG|frei|72|r|0
6.40||81|35|SG|frei|72|r|0
6.50||82|35|SG|frei|72|r|0
6.60||83|35|SG|frei|48|r|0
6.65||84|35|SG|frei|48|r|0
6.66||85|35|SG|frei|48|r|0
6.67||86|35|SG|frei|48|r|0
6.68||87|35|SG|frei|48|r|0
7.10||88|36|LW|offen|15|r|0
7.11||89|36|LW|offen|15|r|0
7.15||90|36|LW|offen|15|r|0
7.16||91|36|LW|offen|15|r|0
7.20||92|37|LW|offen|15|r|0
7.21||93|37|LW|offen|15|r|0
7.30||94|38|LW|offen|15|r|0
7.31||95|38|LW|offen|15|r|0
7.32||96|39|LW|offen|15|r|0
7.35||97|40|LW|offen|15|r|0
7.40||98|41|KW|offen|15|r|0
7.50||99|38|KW|offen|15|r|0
7.51||100|38|KW|offen|15|r|0
7.60||101|38|KW|offen|15|r|0
7.61||102|42|KW|offen|15|r|0
7.71||103|43|LW|offen|50|r|0
7.72||104|43|LW|offen|50|r|0
8.10|8.15|105|44|LW|frei||r|0
8.20|8.25|106|5|LW|gelb||r|0
1101|1001|107|45|KW|gruen||r|0
1102|1002|107|46|KW|gruen||r|0
1103|1003|107|47|KW|gruen||r|0
1104|1004|107|48|KW|gruen||r|0
1106|1006|107|49|KW|gruen||r|0
1107|1007|107|50|KW|gruen||r|0
1108|1008|107|51|KW|gruen||r|0
1109|1009|107|52|KW|gruen||r|0
1110|1010|107|53|KW|gruen||r|0
1111|1011|107|54|KW|gruen||r|0
1112|1012|107|55|KW|gruen||r|0
1114|1014|107|56|KW|gruen||r|0
1115|1015|107|57|KW|gruen||r|0
1201||108|45|KW|gruen||r|0
1202||108|46|KW|gruen||r|0
1205||108|58|KW|gruen||r|0
1206||108|59|KW|gruen||r|0
1207||108|50|KW|gruen||r|0
1208||108|51|KW|gruen||r|0
1209||108|52|KW|gruen||r|0
1210||108|53|KW|gruen||r|0
1211||108|54|KW|gruen||r|0
1212||108|55|KW|gruen||r|0
1214||108|56|KW|gruen||r|0
1224||108|60|KW|gruen||r|0
1301||109|61|KW|gruen||t|0
1306||109|62|KW|gruen||t|0
1316||109|63|KW|gruen||t|0
1317||109|64|KW|gruen||t|0
1324||109|60|KW|gruen||t|0
1510||110|65|KW|gruen||t|0
1518||110|66|KW|gruen||t|0
1519||110|67|KW|gruen||t|0
1520||110|68|KW|gruen||t|0
1401||111|69|KW|gruen||p|1
1403||111|70|KW|gruen||p|1
1406||111|71|KW|gruen||p|1
1408||111|72|KW|gruen||p|1
1410||111|73|KW|gruen||p|1
1413||111|74|KW|gruen||p|1
1416||111|63|KW|gruen||p|1
1417||111|64|KW|gruen||p|1
1418||111|75|KW|gruen||p|1
1419||111|67|KW|gruen||p|1
1420||111|68|KW|gruen||p|1
2001|2801|112|76|LW|gruen||r|0
2002|2802|112|77|LW|gruen||r|0
2003|2803|112|78|LW|gelb||r|0
2004|2804|112|79|LW|gelb||r|0
2010|2810|112|80|LW|gruen||r|0
2011||112|81|LW|gelb||r|0
2012|2812|112|82|LW|gruen||r|0
2014|2814|112|83|LW|gelb||r|0
2101||113|76|LW|gruen||r|0
2102||113|77|LW|gruen||r|0
2103||113|78|LW|gelb||r|0
2104||113|79|LW|gelb||r|0
2105||113|84|LW|gelb||r|0
2106||113|85|LW|gelb||r|0
2107||113|86|LW|gelb||r|0
2108||113|87|LW|gelb||r|0
2109||113|88|LW|beide||r|0
2110||113|89|LW|beide||r|0
2111||113|81|LW|gelb||r|0
2112||113|82|LW|gruen||r|0
2113||113|90|LW|gelb||r|0
2114||113|91|LW|gelb||r|0
2115||113|92|LW|beide||r|0
2116||113|93|LW|gelb||r|0
2117||113|94|LW|gelb||r|0
2201||114|95|LW|gruen||r|0
2210||114|96|LW|gruen||r|0
2301||115|95|LW|gruen||r|0
2302||115|77|LW|gruen||r|0
2310||115|96|LW|gruen||r|0
2312||115|82|LW|gruen||r|0
2401||116|97|LW|gruen||r|0
2402||116|98|LW|gruen||r|0
2410||116|99|LW|gruen||r|0
2412||116|100|LW|gruen||r|0
2501||117|95|LW|gruen||t|0
2503||117|78|LW|gelb||t|0
2510||117|89|LW|gruen||t|0
2511||117|101|LW|gelb||t|0
2702||118|77|LW|gruen||t|0
2704||118|79|LW|gelb||t|0
2712||118|82|LW|gruen||t|0
2714||118|91|LW|gelb||t|0
2602||119|77|LW|gruen||r|0
2610||119|89|LW|gruen||r|0
3101||120|102|LW|gelb||r|0
3102||120|103|LW|gelb||r|0
3103||120|104|LW|gelb||r|0
3104||120|105|LW|gelb||r|0
3105||120|106|LW|gelb||r|0
3106||120|107|LW|gelb||r|0
3107||120|108|LW|gelb||r|0
3108||120|109|LW|gelb||r|0
3109||120|110|LW|gruen||r|0
3110||120|111|LW|gruen||r|0
3111||120|112|LW|gelb||r|0
3112||120|113|LW|gruen||r|0
3113||120|114|LW|gruen||r|0
3114||120|115|LW|gruen||r|0
3115||120|116|LW|gruen||r|0
3117||120|117|LW|gelb||r|0
3118||120|118|LW|gelb||r|0
3119||120|119|LW|gelb||r|0
3123||120|120|LW|gruen||r|0
3124||120|121|LW|beide||r|0
3125||120|122|LW|beide||r|0
3212||121|113|LW|gruen||r|0
3213||121|114|LW|gruen||r|0
3226||121|123|LW|gruen||r|0
3311||122|124|LW|gruen||r|0
3312||122|113|LW|gruen||r|0
3313||122|114|LW|gruen||r|0
3314||122|115|LW|gruen||r|0
3315||122|116|LW|gruen||r|0
3412||123|113|LW|gruen||r|0
3413||123|114|LW|gruen||r|0
3416||123|125|LW|gruen||r|0
3420||123|126|LW|gruen||r|0
3812||124|113|LW|gruen||r|0
3813||124|114|LW|gruen||r|0
3814||124|127|LW|gruen||r|0
3815||124|128|LW|gruen||r|0
4101||125|102|LW|gelb||r|0
4102||125|107|LW|gelb||r|0
4103||125|108|LW|gelb||r|0
4105||125|129|LW|gelb||r|0
4106||125|130|LW|gruen||r|0
4107||125|131|LW|gelb||r|0
4108||125|132|LW|gelb||r|0
4109||125|133|LW|gelb||r|0
4110||125|134|LW|gelb||r|0
4301||126|135|LW|gruen||p|1
4302||126|136|LW|gruen||p|1
4303||126|137|LW|gruen||p|1
4304||126|138|LW|gruen||p|1
4401||127|135|LW|gruen||t|0
4402||127|136|LW|gruen||t|0
4403||127|137|LW|gruen||t|0
4404||127|138|LW|gruen||t|0
4405||127|139|LW|gelb||t|0
4406||127|140|LW|gelb||t|0
4501||128|135|LW|gruen||r|0
4503||128|137|LW|gruen||r|0
4505||128|141|LW|gelb||r|0
4601||129|95|LW|gruen||p|1
4602||129|77|LW|gruen||p|1
4603||129|78|LW|gelb||p|1
4604||129|79|LW|gelb||p|1
4610||129|89|LW|gruen||p|1
4611||129|81|LW|gelb||p|1
4612||129|82|LW|gruen||p|1
4614||129|91|LW|gelb||p|1
4700||130|142|LW|beide||t|0
4701||130|143|LW|beide||t|0
4702||130|144|LW|gruen||t|0
4703||130|145|LW|beide||t|0
4704||130|146|LW|gruen||t|0
4801||131|95|LW|gruen||r|0
4802||131|77|LW|gruen||r|0
4803||131|78|LW|gelb||r|0
4810||131|89|LW|gruen||r|0
4812||131|82|LW|gruen||r|0
4814||131|147|LW|gelb||r|0
4901||132|148|LW|gelb||r|0
4902||132|149|LW|gelb||r|0
4903||132|150|LW|gelb||r|0
4904||132|151|LW|gelb||r|0
4905||132|152|LW|gruen||r|0
4906||132|153|LW|gruen||r|0
4907||132|154|LW|gelb||r|0
4908||132|155|LW|gelb||r|0
5101||133|156|KW|gruen||t|0
5102||133|157|KW|gruen||t|0
5103||133|158|KW|gruen||t|0
5104||133|159|KW|gruen||t|0
5201||133|160|KW|gruen||t|0
5202||133|161|KW|gruen||t|0
5203||133|162|KW|gruen||t|0
5204||133|163|KW|gruen||t|0
5301||133|164|KW|gruen||t|0
5302||133|165|KW|gruen||t|0
5401||133|166|LW|gelb||t|0
5402||133|167|LW|gelb||t|0
5501||133|168|LW|gelb||t|0
5502||133|169|LW|gelb||t|0
6101||134|170|KW|gruen||r|0
6111||134|171|KW|gruen||r|0
6121||134|172|KW|gruen||r|0
6131||134|173|KW|gruen||r|0
6141||134|174|KW|gruen||r|0
6151||134|175|KW|gruen||r|0
6161||134|176|KW|gruen||r|0
6171||134|177|KW|gruen||r|0
6181||134|178|KW|gruen||r|0
6191||134|179|KW|gruen||r|0
6401||134|180|LW|gelb||r|0
6411||134|181|LW|gelb||r|0
6421||134|182|LW|gelb||r|0
6431||134|183|LW|gelb||r|0
6441||134|184|LW|gelb||r|0
6451||134|185|LW|gelb||r|0
6461||134|186|LW|gelb||r|0
6471||134|187|LW|gelb||r|0
6481||134|188|LW|gelb||r|0
6491||134|189|LW|gelb||r|0
6501||134|190|LW|gelb||r|0
7101||135|191|LW|gelb||t|0
7102||135|192|LW|gelb||t|0
8101||136|193|LW|gelb||p|0
8102||136|194|KW|gruen||p|0
8104||136|195|LW|gelb||p|0
8105||136|196|KW|gruen||p|0
8108||136|197|LW|gelb||p|0
8109||136|198|LW|gelb||p|0
8106||137|199|KW|gruen||p|0
8107||137|200|KW|gruen||p|0
8110||137|201|KW|gruen||p|0
8201||138|193|LW|gelb||p|0
8202||138|202|LW|gelb||p|0
8203||138|203|LW|gelb||p|0
8204||138|204|LW|gelb||p|0
8301||139|205|LW|gruen||p|0
8302||139|206|LW|gruen||p|0
8310||139|207|LW|gelb||p|0
8311||139|208|LW|gelb||p|0
8305||140|209|LW|gelb||p|0
8306||140|210|LW|gelb||p|0
8401||141|211|LW|gruen||p|0
8402||141|212|LW|gruen||p|0
1321||109|213|KW|gruen||t|0
1322||109|214|KW|gruen||t|0
1523||110|215|KW|gruen||t|0
1421||111|213|KW|gruen||p|1
1422||111|214|KW|gruen||p|1
2811||112|81|LW|gelb||r|0
4821||131|213|KW|gruen||r|0
4822||131|214|KW|gruen||r|0
9101||142|216|KW|gruen||p|0
9102||142|217|KW|gruen||p|0
9103||142|218|LW|gruen||p|0
9104||142|219|LW|gelb||p|0
9105||142|220|LW|gruen||p|0
9106||142|221|LW|gelb||p|0
9107||142|222|LW|gelb||p|0
9201||142|223|KW|gruen||p|0
9202||142|224|LW|gruen||p|0
9203||142|225|LW|gelb||p|0
9204||142|226|LW|gelb||p|0
9205||142|227|LW|gelb||p|0
9301||142|228|KW|gruen||p|0
9302||142|229|LW|gelb||p|0
9303||142|230|LW|gelb||p|0
9401||142|231|KW|gruen||p|0
9402||142|232|KW|gruen||p|0
9403||142|233|LW|gruen||p|0
9404||142|234|LW|gelb||p|0
9405||142|235|LW|gruen||p|0
9406||142|236|KW|gruen||p|0
9407||142|237|LW|gruen||p|0
9408||142|238|KW|gruen||p|0
9409||142|239|LW|gruen||p|0
9501||143|240|LW|gelb||p|0
9502||143|241|LW|gelb||p|0
10001||144|242|KW|gruen||z|0
10002||144|243|KW|gruen||z|0
10003||144|244|KW|gruen||z|0
10004||144|245|KW|gruen||z|0
10005||144|246|KW|gruen||z|0
10006||144|247|KW|gruen||z|0
10007||144|248|LW|gruen||z|0
10008||144|249|LW|gelb||z|0
10009||144|250|LW|gruen||z|0
10010||144|251|LW|gelb||z|0
10011||144|252|LW|gruen||z|0
10012||144|253|LW|gruen||z|0`;

/* ---------- Aufbau ---------- */
function blockId(nr, verband) {
  if (verband === 'DSB' || /^\d+\./.test(nr)) return 'DSB-' + nr.split('.')[0];
  const z = nr.replace(/\D/g, '');
  return 'BDS-' + (z.length >= 5 ? z.slice(0, 3) : z.slice(0, 2));
}

function blockLabel(id) {
  const [verband, p] = id.split('-');
  if (verband === 'DSB') return 'DSB ' + p + '.xx – ' + (DSB_BLOCK[p] || 'Sonstige');
  return p + 'xx – BDS ' + (BDS_BLOCK[p] || 'Sonstige');
}

const ALLE = ROHDATEN.split('\n').filter(Boolean).map(zeile => {
  const [nr, nr2, ti, wi, art, wbk, schuss, ek, sp] = zeile.split('|');
  const verband = /^\d+\./.test(nr) ? 'DSB' : 'BDS';
  const bid = blockId(nr, verband);
  const einheit = EINHEIT[ek] || EINHEIT.r;
  const titel = TITEL[Number(ti)] || '';
  const waffe = WAFFE[Number(wi)] || '';
  const id = (verband === 'DSB' ? 'dsb-' : 'bds-') + nr.replace(/\s/g, '');
  const pnum = Number(bid.split('-')[1]);

  let teilKey = 'BDS-SP';
  if (verband === 'DSB') teilKey = 'DSB';
  else if (bid === 'BDS-100') teilKey = 'BDS-SC';
  else if (pnum >= 91 && pnum <= 95) teilKey = 'BDS-W';

  return {
    id, nr, nr2, titel, waffe, art, wbk,
    wbkLabel: WBK_LABEL[wbk] || wbk,
    schuss: schuss === '' ? null : Number(schuss),
    einheit: einheit.key,
    einheitLabel: einheit.label,
    richtung: ek === 'z' ? 'runter' : 'hoch',
    speed: sp === '1',
    verband, teilKey,
    blockId: bid,
    blockLabel: blockLabel(bid),
    label: nr + ' · ' + titel + (waffe ? ' – ' + waffe : ''),
    suchtext: [nr, nr2, titel, waffe, art, verband].join(' ').toLowerCase()
  };
});

/* ---------- Öffentliche Funktionen ---------- */
function getAlleDisziplinen() {
  return ALLE.slice().sort((a, b) => a.nr.localeCompare(b.nr, 'de', { numeric: true }));
}

function getDisziplin(id) {
  return ALLE.find(d => d.id === id) || null;
}

function getBloecke(liste) {
  const src = liste || ALLE;
  const map = new Map();
  for (const d of src) {
    if (!map.has(d.blockId)) {
      map.set(d.blockId, { id: d.blockId, label: d.blockLabel, verband: d.verband, teilKey: d.teilKey, count: 0 });
    }
    map.get(d.blockId).count++;
  }
  return [...map.values()].sort((a, b) => {
    if (a.verband !== b.verband) return a.verband === 'DSB' ? -1 : 1;
    return (parseInt(a.id.split('-')[1], 10) || 0) - (parseInt(b.id.split('-')[1], 10) || 0);
  });
}

function getBloeckeNachVerband(liste) {
  const map = new Map();
  for (const b of getBloecke(liste)) {
    const k = b.verband === 'DSB' ? 'DSB' : 'BDS';
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(b);
  }
  return map;
}

/* ---------- Kompatibilität zu app.js ---------- */
async function ladeOriginalDateien() {
  const gruppen = {};
  for (const d of ALLE) gruppen[d.teilKey] = (gruppen[d.teilKey] || 0) + 1;
  return Object.entries(gruppen).map(([key, count]) => ({
    file: key + ' (eingebettet)', ok: true, anzahl: count
  }));
}

const SB = {
  teile: [],
  diagnose() {
    const gruppen = {};
    for (const d of ALLE) gruppen[d.teilKey] = (gruppen[d.teilKey] || 0) + 1;
    return {
      anzahlTeile: Object.keys(gruppen).length,
      anzahlDisziplinen: ALLE.length,
      jeTeil: Object.entries(gruppen).map(([key, count]) => ({ key, name: key, count })),
      fehlend: []
    };
  }
};

window.SB = SB;
window.ladeOriginalDateien = ladeOriginalDateien;
window.getAlleDisziplinen = getAlleDisziplinen;
window.getDisziplin = getDisziplin;
window.getBloecke = getBloecke;
window.getBloeckeNachVerband = getBloeckeNachVerband;