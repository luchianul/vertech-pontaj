# Idee (nefăcută încă): angajat cu salariu + ore extra cash

Discutat pe 21.12.2026. De făcut doar după ce șeful confirmă.

## Problema
Unii angajați (ex. Loic) au salariu pentru un număr fix de ore. Orele peste acest număr sunt plătite cash, separat de salariu.

## Soluția propusă
În Tarifs, fiecare angajat are un mod:
- **À l'heure** (ca acum): toate orele × tarif.
- **Salarié + extra**:
  - ore plătite prin salariu pe săptămână (implicit 38 h);
  - tarif pentru orele extra (ex. 15 €/h), pus de șef;
  - „coût horaire du salaire”, facultativ, folosit doar în Présences.

## Reguli de calcul
- Se lucrează de luni până vineri. O zi = ore/săpt. ÷ 5 (38 → 7,6 h).
- Congé / maladie = zi plătită: contează ca 7,6 h pentru minim.
- Extra pe săptămână = max(0, lucrate + congé/maladie − 38).
- Bani cash = ore extra × tarif extra. Bifa PAYÉ e pe săptămână.
- Présences, pentru salariați: absență fără motiv = 7,6 h × coût horaire (dacă e completat); altfel doar zilele, fără bani.

## Ce se vede
- **Angajat (Stats):** pe săptămână lucrate / acoperit de salariu / extra / de primit cash. Pe lună: extra, de primit, plătit, rest.
- **Șef:** jurnalul angajatului și un tabel pe lună cu lucrat, salariu, extra, espèces, payé, reste.

## Alternativa simplă
Dacă își fac socoteala singuri la sfârșit de lună: tarif 0 la acel angajat. Orele se văd normal, banii apar 0.
Atenție: cu tarif 0, absențele apar cu 0 € pierdere în Présences.
