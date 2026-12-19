# VerTech Pontaj

Aplicație de pontaj pentru echipă: fiecare om își face pontajul de pe telefon sau calculator, iar adminul vede pontajele tuturor, facturile, șantierele și finanțele.

- **Merge pe:** Android, iPhone (inclusiv șeful), PC — ca aplicație instalată sau în browser
- **Datele stau în:** un Google Sheet din Drive-ul tău
- **Serverul:** Google Apps Script (fișierul `apps-script/Code.gs`)
- **Aplicația web:** publicată gratuit pe GitHub Pages din acest repository

```
Telefon / PC / iPhone ──► aplicația (GitHub Pages) ──► Apps Script ──► Google Sheet
```

---

## Ghid de instalare, pas cu pas

### Pasul 1 — Google Sheet-ul nou (baza de date)
1. Intră în contul Google în care vrei să stea datele.
2. Deschide <https://sheets.new> — se creează un Sheet gol.
3. Dă-i un nume, de exemplu **VerTech Pontaj – Base de données**.

### Pasul 2 — Serverul (Apps Script)
1. În Sheet: **Extensii → Apps Script**.
2. Șterge tot ce e în `Code.gs` și lipește conținutul fișierului [`apps-script/Code.gs`](apps-script/Code.gs).
3. Sus, verifică linia `APP_URL` — trebuie să fie adresa aplicației (`https://luchianul.github.io/vertech-pontaj/`).
4. Salvează (iconița de dischetă).
5. Închide fila Apps Script și **reîncarcă Sheet-ul**. Apare meniul **VerTech** lângă „Ajutor”.

### Pasul 3 — Configurarea din meniul VerTech
1. **VerTech → 1. Créer les feuilles.** Prima dată Google cere permisiuni: *Continuă → alege contul → Avansat → Accesează (nesigur) → Permite*. Este normal pentru un script făcut de tine.
2. **VerTech → 2. Définir le PIN administrateur** — alege un PIN de minim 6 caractere. Doar cu el se intră în panoul de admin.
3. **VerTech → 3. Importer les anciennes données** — copiază din vechiul Sheet „Jesus 2027”: utilizatorii (cu linkuri noi), pontajele, săptămânile plătite, facturile, Suivi chantiers, Contrôle financier și linkurile externe. Vechiul Sheet nu se modifică.

### Pasul 4 — Publicarea serverului
1. În Apps Script: **Implementare (Deploy) → Implementare nouă**.
2. Tip: **Aplicație web (Web app)**.
3. *Executare ca:* **Eu (contul tău)**. *Cine are acces:* **Oricine (Anyone)**.
   > Datele nu devin publice: fiecare cerere are nevoie de linkul personal al unui utilizator sau de PIN-ul de admin.
4. **Implementare** → copiază **URL-ul aplicației web** (se termină cu `/exec`).

### Pasul 5 — Legarea aplicației de server
1. În acest repository, deschide fișierul [`config.js`](config.js) și pune URL-ul între ghilimele:
   ```js
   window.VERTECH_API = 'https://script.google.com/macros/s/……/exec';
   ```
2. Salvează (Commit). În 1–2 minute aplicația de pe GitHub Pages folosește datele reale.

### Pasul 6 — Prima intrare și linkurile
1. Deschide `https://luchianul.github.io/vertech-pontaj/?admin` și introdu PIN-ul.
2. **Utilisateurs** → la fiecare om: iconița 📋 copiază linkul personal. Trimite-l pe WhatsApp/SMS.
3. Omul deschide linkul → ajunge direct pe pagina lui → apasă **Installer** (pe iPhone: *Partajare → Pe ecranul principal*).
4. Linkurile tuturor se văd și în Sheet: **VerTech → Afficher les liens des utilisateurs**.

---

## Folosire zilnică

| Cine | Ce face |
|---|---|
| Utilizator | Își adaugă ziua (ore, adrese, km, parcare), vede săptămânile, își face facturile |
| Colaborator | Vede doar Suivi chantiers (materiale, probleme, de făcut) |
| Admin | Vede jurnalele tuturor, setează tarifele și taburile, linkuri externe, Suivi, finanțe, propriul pontaj |

- **Telefon pierdut / link trimis greșit:** Admin → Utilisateurs → 🔄 *Nouveau lien*. Linkul vechi nu mai merge.
- **Om plecat din echipă:** *Désactiver* (datele rămân) sau *Supprimer* (șterge tot).
- **Schimbare PIN:** în Sheet, **VerTech → 2. Définir le PIN administrateur** (deconectează toți adminii).

## Actualizarea serverului
Când primești o versiune nouă de `Code.gs`: lipește-o în Apps Script, salvează, apoi **Implementare → Gestionează implementările → ✏️ → Versiune: Versiune nouă → Implementare**. URL-ul rămâne același.

## Structura
```
index.html            aplicația (utilizator + admin)
config.js             adresa serverului Apps Script
manifest.webmanifest  instalarea ca aplicație
sw.js                 pornire rapidă / fără semnal
icons/                iconițele aplicației
apps-script/Code.gs   serverul (se lipește în Apps Script)
```

## Ce s-a reparat față de vechea versiune
- facturile păstrează jumătățile de oră (totalurile se calculează din valorile reale)
- fiecare rând are un ID unic
- plata e legată de an + săptămână și se sincronizează cu facturile
- săptămânile de la schimbarea anului sunt corecte (ISO)
- panoul admin e protejat cu PIN; linkurile utilizatorilor au cod secret și pot fi înlocuite

## Versiuni
Versiunea aplicației web e în `version.json` și în `index.html` (`APP_VER`). La fiecare modificare:
```
python3 tools/versiune.py "Ce s-a schimbat"
```
Aplicațiile deschise văd versiunea nouă, afișează „Mise à jour automatique” câteva secunde și se reîncarcă singure.
Versiunea se vede apăsând pe logo → **Paramètres**.
